import { randomBytes, randomUUID } from 'node:crypto';
import { mergeWorkspace } from '../public/workspace-data.js';
import { partScopeKey } from '../public/quote-data.js';
import { thaiRequirementLabel, thaiRequirementUnit, thaiRequirementValue } from '../public/specification.js';

const messageLimit = 16000;
function fail(status, message) {
  throw Object.assign(new Error(message), {status});
}
function checkedSelection(project, partId, supplierId) {
  const part = project.report.parts.find(row => row.id === partId);
  const comparison = project.review?.parts.find(row => row.partId === partId);
  const candidate = comparison && [...comparison.candidates, ...comparison.others].find(row => row.supplierId === supplierId);
  if (!part || !candidate) fail(404, 'Choose a supplier from an approved part comparison.');
  return {part,candidate};
}
function ownerThread(project, partId, supplierId) {
  const {part,candidate} = checkedSelection(project, partId, supplierId);
  project.conversations ??= new Map();
  const key = JSON.stringify([partId,supplierId]);
  let thread = project.conversations.get(key);
  if (!thread) {
    thread = {partId,supplierId,partName:part.name,supplierName:candidate.name,messages:[],token:null,revision:0};
    project.conversations.set(key,thread);
  }
  return thread;
}
function invitedThread(req, projects, getProject) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization || '')?.[1];
  if (token) {
    for (const project of projects.values()) {
      const thread = project.conversationInvites?.get(token);
      if (thread) return {project:getProject(project.id),thread};
    }
  }
  fail(404, 'This supplier link is unavailable. Ask the buyer for a current link.');
}
function publicThread(thread, buyer, project) {
  const {partId,supplierId,partName,supplierName,messages,revision} = thread;
  const result = {partId,supplierId,partName,supplierName,revision,live:Boolean(process.env.OPENAI_API_KEY?.trim()),
    messages:messages.map(({requestId,...message}) => message)};
  if (buyer) {
    result.invitePath = thread.token ? '/supplier.html#' + thread.token : null;
    const part = project.report.parts.find(row=>row.id===partId);
    result.scopeChanged = Boolean(thread.scopeKey && partScopeKey(part) !== thread.scopeKey);
  }
  return result;
}
function selected(items, allowed, label) {
  if (items == null) return [];
  if (!Array.isArray(items) || items.length > allowed.length || items.some(item => typeof item !== 'string' || !allowed.includes(item))) {
    fail(422, 'Choose ' + label + ' from this project.');
  }
  return [...new Set(items)];
}
function sharedContent(project, thread, input) {
  const {part} = checkedSelection(project,thread.partId,thread.supplierId);
  const ids = selected(input.requirements,part.requirements.map(row=>row.id),'requirements for this part');
  const translations = project.review.approvedTranslations || [];
  const requirements = part.requirements.filter(row=>ids.includes(row.id)).map(row=>{
    const approved = translations.find(item=>item.partId===part.id && item.requirementId===row.id);
    return {label:row.label,value:row.value,unit:row.unit||'',labelTh:thaiRequirementLabel(row),
      valueTh:thaiRequirementValue(row,approved?.valueTh),unitTh:thaiRequirementUnit(row.unit)};
  });
  const files = selected(input.files,project.files.map(row=>row.name),'files');
  return {requirements,files};
}
function validText(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > messageLimit) fail(422,'Enter a message of up to 16,000 characters.');
  return input.trim();
}
async function parseInput(req, readBody) {
  let value;
  const raw = await readBody(req,96 * 1024);
  try { value = JSON.parse(raw); } catch { fail(400,'Send a valid message.'); }
  if (!value || Array.isArray(value) || typeof value !== 'object') fail(400,'Send a valid message.');
  return value;
}
function addMessage(project, thread, input, role, action) {
  if (typeof input.requestId !== 'string' || !/^[a-z0-9-]{12,80}$/i.test(input.requestId)) fail(422,'Reload the conversation and retry.');
  if (thread.messages.some(m => m.requestId === input.requestId && m.role === role)) return;
  if (role==='buyer' && input.version!=null && input.version!==project.version) {
    fail(409,'The approved report has changed. Reload the project and preview the current requirements before sending.');
  }
  if (thread.messages.length >= 500) fail(409,'This conversation has reached its 500-message limit.');
  const message = {id:randomUUID(),requestId:input.requestId,role,at:new Date().toISOString(),text:'',files:[],requirements:[]};
  if (action === 'quote' || action === 'capacity') {
    const kind = action === 'quote' ? 'quotations' : 'capacity';
    if (!input.record || typeof input.record !== 'object' || Array.isArray(input.record)) fail(422,'Enter a supplier update.');
    const record = {...input.record,partId:thread.partId,supplierId:thread.supplierId,source:'Supplier portal'};
    let next;
    try { next = mergeWorkspace(project.workspace,{[kind]:[record]},project.report,project.review,thread.scopeKey); }
    catch (err) { fail(422,err.message); }
    const normalized = next[kind].find(row=>row.partId===thread.partId && row.supplierId===thread.supplierId);
    const fields = kind==='capacity' ? ['units','period','leadDays','reportedOn','validUntil'] :
      ['quantity','unitPrice','currency','tooling','freight','otherCosts','deliveryTerms','leadDays','quotedOn','validUntil'];
    message.commercial = {kind,record:Object.fromEntries(fields.map(key=>[key,normalized[key]]))};
    message.text = action === 'quote' ? 'Submitted a quotation.' : 'Reported production capacity.';
    project.workspace = next;
  } else {
    message.text = validText(input.text);
    if (role === 'buyer') {
      Object.assign(message,sharedContent(project,thread,input));
      const {part} = checkedSelection(project,thread.partId,thread.supplierId);
      if (!thread.scopeKey || input.useCurrentScope === true) {
        if (thread.scopeKey && message.requirements.length !== part.requirements.length) {
          fail(422,'Share all current requirements to update the quotation basis for this thread.');
        }
        thread.scopeKey = partScopeKey(part);
        message.scopeVersion = project.version;
      }
    }
  }
  thread.messages.push(message);
  thread.revision++;
}
export async function handleConversationRequest(req,res,{pathname,projects,getProject,json,readBody,sendFile}) {
  const buyerPath = /^\/api\/projects\/([^/]+)\/conversations(?:\/([^/]+)\/([^/]+)(?:\/(send|invite|revoke|translate))?)?$/.exec(pathname);
  const supplierPath = /^\/api\/supplier-conversation(?:\/(reply|quote|capacity|translate|files)(?:\/([^/]+))?)?$/.exec(pathname);
  if (!buyerPath && !supplierPath) return false;
  const buyer = Boolean(buyerPath);
  const action = buyer ? buyerPath[4] : supplierPath[1];
  if (supplierPath && Boolean(supplierPath[2]) !== (action==='files')) fail(404,'Conversation resource not found.');
  const method = action && action !== 'files' ? 'POST' : 'GET';
  if (req.method !== method) fail(405,'Unsupported conversation action.');
  const input = method==='POST' ? await parseInput(req,readBody) : {};
  let project, thread;
  if (buyer) {
    project = getProject(decodeURIComponent(buyerPath[1]));
    if (!buyerPath[2]) {
      const threads = [...(project.conversations?.values() || [])].filter(row=>row.messages.length)
        .map(({partId,supplierId,partName,supplierName,messages})=>({partId,supplierId,partName,supplierName,
          lastRole:messages.at(-1).role,updatedAt:messages.at(-1).at}));
      json(res,200,{threads:threads.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))});
      return true;
    }
    thread = ownerThread(project,decodeURIComponent(buyerPath[2]),decodeURIComponent(buyerPath[3]));
  } else {
    ({project,thread} = invitedThread(req,projects,getProject));
  }
  if (action === 'files') {
    const name = decodeURIComponent(supplierPath[2] || '');
    const file = thread.messages.some(message=>message.files.includes(name)) && project.files.find(item=>item.name===name);
    if (!file) fail(404,'This file was not shared in this conversation.');
    sendFile(res,file.name,file.bytes,file.type);
  } else if (action === 'translate') {
    const message = thread.messages.find(row=>row.id === input.messageId);
    if (!message) fail(404,'Choose a message from this conversation.');
    const {translateMessage} = await import('./message-language.mjs');
    json(res,200,await translateMessage({text:message.text,targetLanguage:input.targetLanguage}));
  } else {
    if (action === 'invite') {
      if (!thread.messages.length) fail(422,'Send a message before creating a supplier link.');
      if (!thread.token) {
        project.conversationInvites ??= new Map();
        thread.token = randomBytes(32).toString('hex');
        project.conversationInvites.set(thread.token,thread);
        thread.revision++;
      }
    } else if (action === 'revoke') {
      project.conversationInvites?.delete(thread.token);
      thread.token = null;
      thread.revision++;
    } else if (action) {
      addMessage(project,thread,input,buyer?'buyer':'supplier',action);
    }
    json(res,200,publicThread(thread,buyer,project));
  }
  return true;
}
