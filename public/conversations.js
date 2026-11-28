import { attachTranslation } from './chat-translation.js';
import { quoteFields, capacityFields, inputFor } from './quotations.js';
import { thaiRequirementLabel, thaiRequirementUnit, thaiRequirementValue } from './specification.js';

function chatEl(tag, text, css) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (css) element.className = css;
  return element;
}
function chatButton(text, click, css='chat-button') {
  const button = chatEl('button',text,css);
  button.type='button';
  button.onclick=click;
  return button;
}
function chatLabel(text, control) {
  const label=chatEl('label',null,'chat-label');
  label.append(chatEl('span',text),control);
  return label;
}
function chatChecks(rows, chosen=[]) {
  const list = chatEl('div',null,'chat-checks');
  for (const [value,name] of rows) {
    const box=chatEl('input'); box.type='checkbox'; box.value=value; box.checked=chosen.includes(value);
    const label=chatEl('label');
    label.append(box,document.createTextNode(name)); list.append(label);
  }
  return list;
}
function chatValues(list) { return [...list.querySelectorAll('input:checked')].map(box=>box.value); }
function chatOption(value,text) { const option=chatEl('option',text); option.value=value; return option; }
function chatDisclosure(title) {
  const details=chatEl('details',null,'chat-disclosure');
  details.append(chatEl('summary',title)); return details;
}
function chatApi(base, token) {
  return async function(action='', data, blob=false) {
    const headers = {};
    if (token) headers.Authorization='Bearer '+token;
    const options={headers,cache:'no-store',credentials:'omit'};
    if (data !== undefined) {
      options.method='POST'; headers['Content-Type']='application/json'; options.body=JSON.stringify(data);
    }
    let response;
    try { response=await fetch(base+(action?'/'+action:''),options); }
    catch { throw new Error('Cannot reach the conversation server. Check the connection and retry.'); }
    if (!response.ok) {
      const detail=await response.json().catch(()=>({}));
      throw Object.assign(new Error(detail.error || 'Could not open this conversation.'),{status:response.status});
    }
    return blob ? response.blob() : response.json();
  };
}
function chatRequirementRows(requirements) {
  const list=chatEl('dl',null,'chat-data');
  for (const req of requirements) {
    const label=chatEl('dt',req.label), value=chatEl('dd',[req.value,req.unit].filter(Boolean).join(' '));
    if (req.labelTh && req.labelTh!==req.label) {
      const thai=chatEl('span',req.labelTh,'chat-thai'); thai.lang='th'; label.append(thai);
    }
    if (req.valueTh && (req.valueTh!==req.value || req.unitTh!==req.unit)) {
      const thai=chatEl('span',[req.valueTh,req.unitTh].filter(Boolean).join(' '),'chat-thai'); thai.lang='th'; value.append(thai);
    }
    list.append(label,value);
  }
  return list;
}
function chatMessageNode(message, data, isBuyer, api, error, buyerFileUrl) {
  const article=chatEl('article',null,'chat-message '+(message.role=== (isBuyer?'buyer':'supplier')?'chat-mine':''));
  const sender=message.role==='buyer'?'Buyer':data.supplierName;
  const time=chatEl('time',new Date(message.at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}));
  time.dateTime=message.at;
  const meta=chatEl('div',null,'chat-meta'); meta.append(chatEl('strong',sender),time);
  article.append(meta,chatEl('p',message.text,'chat-text'));
  if (message.requirements.length) {
    const details=chatDisclosure('Shared requirements ('+message.requirements.length+')');
    details.append(chatRequirementRows(message.requirements)); article.append(details);
  }
  if (message.commercial) {
    const fields=message.commercial.kind==='quotations'?quoteFields:capacityFields;
    const list=chatEl('dl',null,'chat-data');
    for (const [key,label] of fields) {
      const value=message.commercial.record[key];
      if (value!=='' && value!=null) list.append(chatEl('dt',label),chatEl('dd',String(value)));
    }
    article.append(list);
  }
  for (const file of message.files) {
    if (isBuyer) {
      const link=chatEl('a',file,'chat-file'); link.href=buyerFileUrl(file); link.download=file;
      article.append(link);
    } else {
      const button=chatButton(file,async()=>{
        try {
          const bytes=await api('files/'+encodeURIComponent(file),undefined,true);
          const url=URL.createObjectURL(bytes), anchor=chatEl('a');
          anchor.href=url; anchor.download=file; document.body.append(anchor); anchor.click(); anchor.remove();
          setTimeout(()=>URL.revokeObjectURL(url),30000);
        } catch (err) { error(err); }
      },'chat-file'); article.append(button);
    }
  }
  attachTranslation(article,{id:message.id,live:data.live,translate:(messageId,targetLanguage)=>api('translate',{messageId,targetLanguage})});
  return article;
}

function mountChatRoom(root,{api,buyer,part,candidate,project,initialFiles=[],initialMessage='',onSent,onWorkspaceChange,preview=false}) {
  let lastRevision=-1, stopped=false, busy=false, requestKey=null, requestBody='', firstLoad=true;
  const drawn=new Set();
  const title=chatEl('h2',buyer?candidate.name:'Supplier conversation');
  const subtitle=chatEl('p',buyer?part.name+' · '+part.id:'', 'chat-subtitle');
  const header=chatEl('header',null,'chat-room-header');
  const errorBox=chatEl('p',null,'chat-error'); errorBox.setAttribute('role','alert'); errorBox.hidden=true;
  const error=err=>{errorBox.textContent=err.message;errorBox.hidden=false;};
  const timeline=chatEl('div',null,'chat-timeline');
  timeline.setAttribute('role','log'); timeline.setAttribute('aria-label','Conversation messages');
  const empty=chatEl('p','No messages yet.','chat-muted');
  const invite=chatEl('div',null,'chat-invite');
  const composer=chatEl('form',null,'chat-compose');
  const textarea=chatEl('textarea'); textarea.required=true; textarea.maxLength=16000; textarea.rows=4; textarea.name='message';
  textarea.placeholder=buyer?'Ask about this part in English or Thai.':'Reply to the buyer in English or Thai.';
  const controls=chatEl('div',null,'chat-row');
  let filePicks, requirementPicks, updateScope;
  if (buyer) {
    const insert=chatButton('Use bilingual enquiry',()=>{
      const draft=[candidate.enquiryEn,candidate.enquiryTh].filter(Boolean).join('\n\n');
      textarea.value=textarea.value.trim()?textarea.value.trim()+'\n\n'+draft:draft;
      textarea.dispatchEvent(new Event('input')); textarea.focus();
    });
    controls.append(insert);
  }
  const send=chatEl('button',buyer?'Send message':preview?'Preview reply':'Send reply','chat-button chat-primary'); send.type='submit'; send.disabled=true;
  controls.append(send);
  composer.append(chatLabel('Message',textarea));
  if (buyer) {
    const share=chatDisclosure('Share requirements and files');
    requirementPicks=chatChecks(part.requirements.map(r=>[r.id,r.label+' · '+[r.value,r.unit].filter(Boolean).join(' ')]));
    filePicks=chatChecks(project.files.map(f=>[f.name,f.name]));
    share.append(chatEl('p','Selected requirements and whole files are visible to this supplier. A file can contain other parts.','chat-muted'),
      chatEl('h3','Approved requirements'),requirementPicks,chatEl('h3','Original files'),filePicks);
    const summary=chatEl('p','Sharing 0 requirements and 0 files.','chat-muted');
    const shareSummary=()=>{summary.textContent='Sharing '+chatValues(requirementPicks).length+' requirements and '+chatValues(filePicks).length+' files.';};
    share.addEventListener('change',shareSummary);
    updateScope=chatEl('label',null,'chat-scope'); updateScope.hidden=true;
    const scopeBox=chatEl('input'); scopeBox.type='checkbox'; scopeBox.name='useCurrentScope';
    scopeBox.onchange=()=>{
      if (scopeBox.checked) requirementPicks.querySelectorAll('input').forEach(box=>box.checked=true);
      shareSummary();
    };
    updateScope.append(scopeBox,' Share all current requirements and use this revision for new quotes.');
    const preview=chatDisclosure('Preview supplier message'), previewBody=chatEl('div',null,'chat-draft');
    function drawPreview() {
      if (!preview.open) return;
      const chosen=chatValues(requirementPicks), files=chatValues(filePicks);
      previewBody.replaceChildren(chatEl('strong',candidate.name+' · '+part.name),chatEl('p',textarea.value.trim() || 'No message entered.','chat-text'));
      if (chosen.length) {
        const rows=part.requirements.filter(row=>chosen.includes(row.id)).map(row=>{
          const translated=project.review.approvedTranslations?.find(item=>item.partId===part.id && item.requirementId===row.id);
          return {...row,labelTh:thaiRequirementLabel(row),valueTh:thaiRequirementValue(row,translated?.valueTh),unitTh:thaiRequirementUnit(row.unit)};
        });
        previewBody.append(chatRequirementRows(rows));
      }
      previewBody.append(chatEl('small',files.length?'Whole files: '+files.join(', '):'No files attached.'));
    }
    preview.append(previewBody);preview.ontoggle=drawPreview;
    composer.addEventListener('input',drawPreview);composer.addEventListener('change',drawPreview);
    composer.append(share,summary,updateScope,preview);
  }
  composer.append(controls);
  function updateInvite(data) {
    invite.replaceChildren();
    invite.append(chatEl('h3','Supplier access'));
    const isLocal=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
    invite.append(chatEl('p',isLocal?'This link works on this device while the server is running. Copy it to try a separate supplier session.':
      'Copy the link and share it privately with your supplier contact.','chat-muted'));
    if (data.invitePath) {
      const field=chatEl('input'); field.type='text'; field.readOnly=true; field.value=new URL(data.invitePath,location.origin).href;
      const copy=chatButton('Copy link',async()=>{
        try { await navigator.clipboard.writeText(field.value); copy.textContent='Copied'; }
        catch { field.focus();field.select();copy.textContent='Link selected'; }
      });
      const open=chatEl('a','Open supplier view','chat-button'); open.href=field.value; open.target='_blank';open.rel='noopener noreferrer';
      const revoke=chatButton('Revoke link',()=>run('revoke',{},revoke));
      const actions=chatEl('div',null,'chat-row'); actions.append(copy,open,revoke);
      invite.append(chatLabel('Supplier link',field),actions);
    } else {
      const create=chatButton('Create supplier link',()=>run('invite',{},create));
      create.disabled=!data.messages.length; invite.append(create);
    }
    invite.append(chatEl('small','Anyone with this link can read the shared material and reply for this workshop. Email delivery is not connected.','chat-muted'));
  }
  function render(data) {
    if (stopped || data.revision<=lastRevision) return;
    lastRevision=data.revision;
    if (!buyer) { title.textContent=data.supplierName; subtitle.textContent=data.partName+' · '+data.partId; }
    if (buyer && firstLoad && !data.messages.length) {
      textarea.value=initialMessage;
      for (const box of filePicks.querySelectorAll('input')) box.checked=initialFiles.includes(box.value);
      filePicks.dispatchEvent(new Event('change',{bubbles:true}));
    }
    if (buyer) { updateInvite(data); updateScope.hidden=!data.scopeChanged; }
    const readingLatest=firstLoad || timeline.scrollHeight-timeline.scrollTop-timeline.clientHeight<36;
    empty.hidden=Boolean(data.messages.length);
    let commercialUpdate=false;
    for (const message of data.messages) {
      if (drawn.has(message.id)) continue;
      drawn.add(message.id);
      timeline.append(chatMessageNode(message,data,buyer,api,error,file=>'/api/projects/'+encodeURIComponent(project.projectId)+'/files/'+encodeURIComponent(file)));
      if (message.commercial) commercialUpdate=true;
    }
    if (readingLatest && (buyer || !firstLoad)) timeline.scrollTop=timeline.scrollHeight;
    if (!firstLoad && commercialUpdate) onWorkspaceChange?.();
    firstLoad=false;
    composer.hidden=false;
    if (!buyer) offers.hidden=false;
    send.disabled=busy;
  }
  async function refresh() {
    try { render(await api()); }
    catch (err) {
      if (!stopped) error(err);
      if (!buyer && err.status===404) { composer.hidden=true; offers.hidden=true; timeline.replaceChildren(); clearInterval(timer); }
    }
  }
  async function run(action,payload,button) {
    if (busy) return false;
    busy=true;
    if (button) button.disabled=true;
    send.disabled=true; errorBox.hidden=true;
    try { render(await api(action,payload)); return true; }
    catch (err) { error(err); return false; }
    finally { busy=false;send.disabled=false;if (button) button.disabled=false; }
  }
  composer.onsubmit=async event=>{
    event.preventDefault();
    const payload={text:textarea.value};
    if (buyer) Object.assign(payload,{version:project.version,files:chatValues(filePicks),requirements:chatValues(requirementPicks),useCurrentScope:!updateScope.hidden && composer.elements.useCurrentScope.checked});
    const fingerprint=JSON.stringify(payload);
    if (requestBody!==fingerprint || !requestKey) {requestKey=crypto.randomUUID(); requestBody=fingerprint;}
    if (!await run(buyer?'send':'reply',{...payload,requestId:requestKey},send)) return;
    requestKey=null; textarea.value='';
    if (buyer) {
      composer.querySelectorAll('input[type=checkbox]').forEach(box=>box.checked=false);
      filePicks.dispatchEvent(new Event('change',{bubbles:true}));
    }
    onSent?.();
  };
  const refreshButton=chatButton('Refresh conversation',refresh);
  header.append(title,subtitle);
  if (!preview) header.append(refreshButton);
  const offers=chatEl('div',null,'chat-offers');
  if (!buyer) {
    offers.append(chatEl('h3','Quotation and capacity'));
    for (const [action,label,fields] of [['quote','Share quotation',quoteFields],['capacity','Share capacity',capacityFields]]) {
      const details=chatDisclosure(label);
      const form=chatEl('form',null,'chat-commercial');
      form.append(chatEl('p',action==='quote'?'Enter prices in one currency. Leave unquoted charges blank. Enter zero for included charges.':
        'Report available output for this part and the period it covers.','chat-muted'));
      const inputs=chatEl('div',null,'chat-grid');
      for (const [key,name,type] of fields.filter(([key])=>key!=='source')) {
        const isDate=['reportedOn','quotedOn'].includes(key);
        const field=inputFor(key,type,isDate?new Date().toISOString().slice(0,10):'');
        field.name=key; field.required=isDate; inputs.append(chatLabel(name,field));
      }
      const submit=chatEl('button',preview?(action==='quote'?'Preview quote':'Preview capacity'):(action==='quote'?'Send quote':'Send capacity'),'chat-button chat-primary');
      submit.type='submit'; form.append(inputs,submit); details.append(form); offers.append(details);
      let commercialKey='',commercialBody='';
      form.onsubmit=async event=>{
        event.preventDefault();
        const record=Object.fromEntries(new FormData(form));
        const serialized=JSON.stringify(record);
        if (!commercialKey || serialized!==commercialBody) {commercialKey=crypto.randomUUID();commercialBody=serialized;}
        if (await run(action,{requestId:commercialKey,record},submit)) {commercialKey='';details.open=false;}
      };
    }
  }
  composer.hidden=true; offers.hidden=true;
  timeline.append(empty); root.replaceChildren(header,errorBox,timeline,composer,buyer?invite:offers);
  const timer=preview ? null : setInterval(()=>{ if (!document.hidden && !stopped) refresh(); },4000);
  refresh();
  return ()=>{stopped=true;clearInterval(timer);};
}

export function mountConversations(container,{project,partId,supplierId,initialFiles=[],initialMessage='',offline,onWorkspaceChange,onBack}) {
  const shell=chatEl('section',null,'chat-page');
  shell.append(chatEl('p','Buyer workspace','u-eyebrow'),chatEl('h1','Supplier conversations'));
  if (onBack) shell.append(chatButton('Back to comparison',onBack,'chat-back'));
  container.replaceChildren(shell);
  if (offline || location.protocol==='file:') {
    shell.append(chatEl('p','Start the local server to exchange messages with a supplier. Run npm start in the project folder, then open the address shown in the terminal.','chat-note'));
    return ()=>{};
  }
  const layout=chatEl('div',null,'chat-layout'),aside=chatEl('aside',null,'chat-filters'), room=chatEl('section',null,'chat-room');
  const parts=chatEl('select'),workshops=chatEl('select'),recent=chatEl('div',null,'chat-recents');
  let stopRoom=()=>{}, disposed=false;
  parts.append(...project.report.parts.map(p=>chatOption(p.id,p.name+' · '+p.id)));
  parts.value=project.report.parts.some(p=>p.id===partId)?partId:project.report.parts[0].id;
  const base='/api/projects/'+encodeURIComponent(project.projectId)+'/conversations';
  function options() {
    const checked=project.review.parts.find(p=>p.partId===parts.value);
    return [...checked.candidates,...checked.others];
  }
  function loadSuppliers(preferred) {
    const rows=options();
    workshops.replaceChildren(...rows.map(row=>chatOption(row.supplierId,row.name)));
    if (rows.some(row=>row.supplierId===preferred)) workshops.value=preferred;
  }
  async function recentList() {
    try {
      const {threads}=await chatApi(base)();
      if (disposed) return;
      recent.replaceChildren();
      if (threads.length) recent.append(chatEl('h3','Recent conversations'));
      for (const thread of threads) {
        const item=chatButton(thread.supplierName+' · '+thread.partName,()=>{
          parts.value=thread.partId;loadSuppliers(thread.supplierId);openRoom();
        },'chat-recent'); recent.append(item);
      }
    } catch { /* The active room shows the actionable connection error. */ }
  }
  function openRoom(usePrefill=false) {
    stopRoom();
    const part=project.report.parts.find(p=>p.id===parts.value);
    const candidate=options().find(row=>row.supplierId===workshops.value);
    const path=base+'/'+encodeURIComponent(part.id)+'/'+encodeURIComponent(candidate.supplierId);
    stopRoom=mountChatRoom(room,{api:chatApi(path),buyer:true,project,part,candidate,
      initialFiles:usePrefill?initialFiles:[],initialMessage:usePrefill?initialMessage:'',onSent:recentList,onWorkspaceChange});
  }
  parts.onchange=()=>{loadSuppliers();openRoom();};workshops.onchange=()=>openRoom();
  aside.append(chatLabel('Part',parts),chatLabel('Workshop',workshops),recent);
  layout.append(aside,room);shell.append(layout);loadSuppliers(supplierId);openRoom(true);recentList();
  return ()=>{disposed=true;stopRoom();};
}
export function mountManufacturerPreview(container, selection) {
  const shell=chatEl('section',null,'chat-page chat-portal');
  shell.append(chatEl('p','Manufacturer workspace','u-eyebrow'),chatEl('h1','Buyer enquiry'));
  const note=chatEl('p','Preview only. Replies, quotes and capacity updates stay on this page.','chat-note');
  const room=chatEl('section',null,'chat-room');
  shell.append(note,room);
  container.replaceChildren(shell);
  const enquiry=selection ?? {
    supplierName:'Example workshop',partName:'Bearing housing',partId:'HSG-01',files:[],
    text:'ขอใบเสนอราคาสำหรับตัวเรือนแบริ่งอะลูมิเนียม 100 ชิ้น กรุณาระบุราคาต่อชิ้น ระยะเวลาผลิต และวิธีตรวจสอบขนาดรู\n\nPlease quote for 100 aluminium bearing housings. Include the unit price, lead time and how you would inspect the bore.'
  };
  const messages=[];
  function append(role,text,files=[],commercial) {
    messages.push({id:String(messages.length+1),role,text,files,commercial,requirements:[],at:new Date().toISOString()});
  }
  append('buyer',enquiry.text,enquiry.files.map(f=>f.name));
  async function previewApi(action='',payload) {
    if (action.startsWith('files/')) {
      const name=decodeURIComponent(action.slice(6));
      const file=enquiry.files.find(f=>f.name===name);
      if (!file) throw new Error('File unavailable.');
      const response=await fetch(file.url);
      if (!response.ok) throw new Error('File unavailable.');
      return response.blob();
    }
    if (action==='reply') append('supplier',payload.text.trim());
    if (action==='quote' || action==='capacity') {
      const kind=action==='quote'?'quotations':'capacity';
      append('supplier','',[],{kind,record:payload.record});
    }
    return {supplierName:enquiry.supplierName,partName:enquiry.partName,partId:enquiry.partId,
      live:false,revision:messages.length,messages};
  }
  return mountChatRoom(room,{api:previewApi,buyer:false,preview:true});
}

export function mountSupplierPortal(container) {
  const token=location.hash.slice(1);
  const shell=chatEl('section',null,'chat-page chat-portal');
  shell.append(chatEl('p','Supplier workspace','u-eyebrow'),chatEl('h1','Buyer enquiry'));
  container.replaceChildren(shell);
  if (!/^[a-f0-9]{64}$/.test(token)) {
    shell.append(chatEl('p','Open the private supplier link provided by the buyer.','chat-note'));return;
  }
  const room=chatEl('section',null,'chat-room');shell.append(room);
  const stop=mountChatRoom(room,{api:chatApi('/api/supplier-conversation',token),buyer:false});
  window.addEventListener('pagehide',stop,{once:true});
}
