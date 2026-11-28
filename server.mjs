import {registerManufacturer} from './src/registration.mjs';
import http from 'node:http';
import {manufacturerPicture, manufacturerCapabilities, loadCapabilities} from './src/manufacturer-picture.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { analyseLive, resolveSource, reviewLive } from './src/model.mjs';
import { fixtures, briefLimit, buyerBriefName, customBriefHint, customFilesHint, sampleWithBrief } from './src/fixtures.mjs';
import { reviewLocal } from './src/matching.mjs';
import { quantityError } from './public/quantity.js';
import { mergeWorkspace } from './public/workspace-data.js';
import { answerBuyer } from './src/assistant.mjs';
import { handleConversationRequest } from './src/conversations.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile(path.join(root, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const publicRoot = path.join(root, 'public');
const dataRoot = path.join(root, 'outputs', 'thai-sourcing');
const suppliers = JSON.parse(await readFile(path.join(dataRoot, 'suppliers.json'), 'utf8'));
await Promise.all(suppliers.map(async supplier=>{
  const profile=await loadCapabilities(supplier.supplier_id);
  if(profile.revision) supplier.workshopProfile=profile;
}));
const fileTypes = {
  '.pdf': 'application/pdf', '.txt': 'text/plain', '.csv': 'text/csv',
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon'
};
const samples = new Map();
for (const fixture of Object.values(fixtures)) {
  for (const file of fixture.files) {
    samples.set(file.name, {...file, bytes:await readFile(path.join(dataRoot, fixture.folder, file.name))});
  }
}
const projects = new Map();
const maxBytes = 25 * 1024 * 1024;
const projectTtl = 4 * 60 * 60 * 1000;
const liveEnabled = () => Boolean(process.env.OPENAI_API_KEY?.trim());

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function reject(status, message) { throw new HttpError(status, message); }
function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}
async function readBody(req, limit) {
  if (Number(req.headers['content-length']) > limit) reject(413, 'The upload exceeds the size limit.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) reject(413, 'The upload exceeds the size limit.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function getProject(id) {
  const project = projects.get(id);
  if (!project || Date.now() - project.lastUsed > projectTtl) {
    projects.delete(id);
    reject(404, 'This project has expired. Reopen the example or upload your files again.');
  }
  project.lastUsed = Date.now();
  return project;
}
const prune = setInterval(() => {
  for (const [id, project] of projects) if (Date.now() - project.lastUsed > projectTtl) projects.delete(id);
}, 60000);
prune.unref();
function fileInfo({name,type,bytes}) {
  const info = {name,type,size:bytes.length};
  const sample = samples.get(name);
  if (sample?.previewPages && bytes.equals(sample.bytes)) info.previewPages = sample.previewPages;
  return info;
}
function projectInfo(project) {
  return {projectId:project.id, mode:project.mode, version:project.version,
    files:project.files.map(fileInfo), report:project.report, review:project.review,
    workspace: project.workspace || {quotations:[],capacity:[]}};
}
async function analyse(req, res) {
  const contentType = req.headers['content-type'] ?? '';
  if (!contentType.startsWith('multipart/form-data;')) reject(415, 'Upload files as multipart form data.');
  const body = await readBody(req, maxBytes + 256 * 1024);
  let form;
  try { form = await new Response(body, {headers:{'Content-Type':contentType}}).formData(); }
  catch { reject(400, 'The file upload could not be read. Select the files again.'); }
  const mode = form.get('mode') ?? (liveEnabled() ? 'live' : 'sample');
  if (!['sample','live'].includes(mode)) reject(400, 'Choose sample or live analysis.');
  const briefs = form.getAll('brief');
  if (briefs.length > 1 || (briefs.length && typeof briefs[0] !== 'string')) reject(400, 'Enter the job brief in a single text field.');
  // FormData uses CRLF on the wire for textarea line breaks. Keep the same
  // logical lines and character count the buyer saw before submitting.
  const brief = (briefs[0] || '').replace(/\r\n?/g, '\n');
  if (brief.length > briefLimit) reject(400, 'Keep the job brief to 8,000 characters or fewer.');
  const hasBrief = Boolean(brief.trim());
  const entries = form.getAll('files');
  if (!hasBrief && !entries.length) reject(400, 'Describe your job or attach a PDF, CSV or TXT file.');
  if (entries.length > 12) reject(400, 'Attach up to 12 PDF, CSV or TXT files.');
  if (mode === 'live' && !liveEnabled()) reject(503, 'Live analysis needs OPENAI_API_KEY on the server. The bundled example works in sample mode.');
  const files = [];
  const names = new Set();
  for (const entry of entries) {
    if (typeof entry === 'string') reject(400, 'Choose a file for each attachment.');
    const name = entry.name;
    if (!name || name.length > 180 || /[\\/\x00-\x1f]/.test(name)) reject(400, 'Use simple, distinct filenames.');
    if (names.has(name.toLowerCase())) reject(400, 'Each uploaded file needs a distinct name.');
    names.add(name.toLowerCase());
    const ext = path.extname(name).toLowerCase();
    if (!['.pdf','.csv','.txt'].includes(ext)) reject(415, 'Supported file types are PDF drawings, CSV bills of materials and TXT enquiries.');
    const bytes = Buffer.from(await entry.arrayBuffer());
    if (!bytes.length) reject(400, name + ' is empty.');
    if (ext === '.pdf' && !bytes.subarray(0, 1024).includes('%PDF-')) reject(400, name + ' does not contain a PDF header.');
    if (ext !== '.pdf') {
      try { new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
      catch { reject(400, name + ' must be UTF-8 text.'); }
    }
    const file = {name, type:fileTypes[ext], bytes};
    if (ext === '.pdf') file.pageCount = fileInfo(file).previewPages?.length;
    files.push(file);
  }
  const exactSample = mode === 'sample' && Object.values(fixtures).find(fixture =>
    files.length === fixture.files.length && fixture.files.every(({name}) => files.find(f => f.name === name)?.bytes.equals(samples.get(name).bytes))
  );
  const briefName = hasBrief ? buyerBriefName(names) : '';
  if (hasBrief) files.push({name:briefName, type:'text/plain', bytes:Buffer.from(brief,'utf8')});
  if (files.reduce((n, f) => n + f.bytes.length, 0) > maxBytes) reject(413, 'Keep the attachments and job brief within 25 MiB combined.');
  if (mode === 'sample' && !exactSample) {
    if (!liveEnabled()) reject(422, entries.length ? customFilesHint : customBriefHint);
    if (!entries.length) reject(422, 'For a custom brief, choose live analysis or load a bundled example.');
    reject(422, 'Sample mode recognises the three original kiosk files. Use live analysis for changed files or your own drawing.');
  }
  const progress = projectResponse(req, res);
  progress.stage(1);
  const report = mode === 'sample' ? sampleWithBrief(exactSample,briefName) : await provider(() => analyseLive(files));
  const project = {id:randomUUID(), mode, files, original:structuredClone(report), report, review:null, version:0, lastUsed:Date.now()};
  projects.set(project.id, project);
  progress.finish(projectInfo(project));
}
function string(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) reject(422, 'A report value is missing or too long.');
  return value.trim();
}
function notes(values) {
  if (!Array.isArray(values) || values.length > 100) reject(422, 'Review the techniques and buyer questions.');
  return values.map(v => string(v, 4000));
}
function approveReport(original, draft) {
  if (!draft || !Array.isArray(draft.parts) || draft.parts.length !== original.parts.length) reject(422, 'The parts do not match this upload.');
  const parts = original.parts.map((part, i) => {
    const edit = draft.parts[i];
    if (edit?.id !== part.id || !Array.isArray(edit.requirements)) reject(422, 'The requirements do not match the source report.');
    const changes = new Map(edit.requirements.map(req => [req?.id, req]));
    if (changes.size !== edit.requirements.length || [...changes.keys()].some(id => !part.requirements.some(req => req.id === id))) reject(422, 'A requirement reference is invalid.');
    const requirements = [];
    for (const req of part.requirements) {
      const change = changes.get(req.id);
      if (!change) {
        if (req.source) reject(422, 'The requirements do not match the source report.');
        continue; // The buyer can move an unconfirmed extraction to their questions.
      }
      const source = req.source || resolveSource(change.source, original.sources);
      if (!source) reject(422, part.id + ' — Link a source for ' + req.label + ' or move it to buyer questions.');
      const value = string(change.value, 4000);
      requirements.push(value === req.value ? {...req, source} : {...req, source, value, originalValue:req.value});
    }
    if (part.requirements.length && !requirements.length) reject(422, part.id + ' needs at least one sourced requirement before comparison.');
    const batchError = quantityError({requirements});
    if (batchError) reject(422, part.id + ' · ' + batchError);
    return {...part, requirements, techniques:notes(edit.techniques), questions:notes(edit.questions)};
  });
  return {...original, parts};
}
async function provider(operation) {
  try { return await operation(); }
  catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (/^(No identifiable parts|A quoted field|The extracted part identifiers)/.test(message)) reject(422, message);
    if (/^(The (?:reader|reviewer|model) returned|The model declined|A supplier review is missing)/.test(message)) reject(502, message);
    const hint = /401|invalid_api_key|incorrect api key/i.test(message) ? 'Check the server API key.'
      : /429|quota|rate.limit/i.test(message) ? 'Check the API quota and retry.'
      : /model.*(not found|does not exist|access)/i.test(message) ? 'Check OPENAI_MODEL and model access.'
      : 'Check the model connection and retry.';
    console.error('thaiparts live call failed:', err?.name ?? 'Error', hint);
    reject(502, 'Live analysis could not complete. ' + hint + ' You can also open the labelled sample.');
  }
}
function projectResponse(req, res) {
  const streaming = req.headers.accept === 'application/x-ndjson';
  if (streaming) res.writeHead(200, {'Content-Type':'application/x-ndjson', 'Cache-Control':'no-store'});
  return {
    stage(stage) { if (streaming) res.write(JSON.stringify({stage}) + '\n'); },
    finish(project) { if (streaming) res.end(JSON.stringify({project}) + '\n'); else json(res,200,project); }
  };
}
async function match(req, res) {
  const body = await readBody(req, 1024 * 1024);
  let input;
  try { input = JSON.parse(body); } catch { reject(400, 'Send a valid report.'); }
  const project = getProject(input?.projectId);
  if (input.version != null && input.version !== project.version) reject(409, 'A newer revision exists. Reload the project and review it.');
  if (project.busy) reject(409, 'This project is already being reviewed.');
  const report = approveReport(project.original, input.report);
  if (project.review && JSON.stringify(report) === JSON.stringify(project.report)) return json(res, 200, projectInfo(project));
  project.busy = true;
  try {
    const progress = projectResponse(req,res);
    progress.stage(2);
    const checked = reviewLocal(report, suppliers, progress.stage);
    progress.stage(4);
    const review = project.mode === 'live' ? await provider(() => reviewLive(report, suppliers, checked)) : checked;
    for(const part of review.parts) {
      for(const candidate of [...part.candidates,...part.others]) {
        const profile=suppliers.find(s=>s.supplier_id===candidate.supplierId)?.workshopProfile;
        if(profile?.records.length) candidate.workshopProfile=profile;
      }
    }
    Object.assign(project, {report,review,version:project.version + 1,lastUsed:Date.now()});
    progress.finish(projectInfo(project));
  } finally { project.busy = false; }
}
async function readJson(req, limit=128*1024) {
  const body=await readBody(req,limit);
  try {return JSON.parse(body.toString('utf8'));} catch {reject(400,'Send a valid JSON document.');}
}
function sendFile(res, name, bytes, type) {
  res.writeHead(200, {'Content-Type':type, 'Content-Length':bytes.length, 'Cache-Control':'private, no-store',
    'Content-Disposition':"inline; filename*=UTF-8''" + encodeURIComponent(name)});
  res.end(bytes);
}
export const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    if (req.method === 'POST') {
      if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) reject(403, 'Open this project in its own workspace.');
      if (pathname === '/api/manufacturer-applications') return json(res,201,await registerManufacturer(await readJson(req,21*1024*1024)));
      if (pathname === '/analyse') return await analyse(req,res);
      if (pathname === '/match') return await match(req,res);
      if (pathname === '/api/assistant') {
        const input=await readJson(req,32*1024);
        const project=input?.projectId ? getProject(input.projectId) : null;
        return json(res,200,await answerBuyer(input,suppliers,project,liveEnabled()));
      }
      const workspacePath=pathname.match(/^\/api\/projects\/([\w-]+)\/workspace$/);
      if (workspacePath) {
        const project=getProject(workspacePath[1]);
        const patch=await readJson(req);
        try {project.workspace=mergeWorkspace(project.workspace,patch,project.report,project.review);}
        catch(error){reject(422,error.message);}
        return json(res,200,project.workspace);
      }
    }
    const profilePath = /^\/api\/manufacturers\/(TH-\d{2})\/capabilities$/.exec(pathname);
    if(profilePath) return await manufacturerCapabilities(req,res,{id:profilePath[1],suppliers,json,readBody});
    const profilePicture = /^\/api\/manufacturers\/(TH-\d{2})\/picture$/.exec(pathname);
    if (profilePicture) return await manufacturerPicture(req,res,{id:profilePicture[1],suppliers,json,readBody});
    if (await handleConversationRequest(req,res,{pathname,projects,getProject,json,readBody,sendFile})) return;
    if (req.method !== 'GET') reject(405, 'Unsupported method.');
    if (pathname === '/api/manufacturers') return json(res,200,{suppliers});
    if (pathname === '/api/config') return json(res, 200, {live:liveEnabled(),messaging:true,suppliers:suppliers.length,model:process.env.OPENAI_MODEL || 'gpt-4.1'});
    if (pathname === '/api/sample') {
      const key = searchParams.get('project') ?? 'kiosk';
      if (!Object.hasOwn(fixtures,key)) reject(404, 'Sample project not found.');
      return json(res,200,{files:fixtures[key].files.map(({name}) => ({name,url:'/api/sample/' + encodeURIComponent(name),type:fileTypes[path.extname(name)]}))});
    }
    const samplePath = pathname.match(/^\/api\/sample\/([^/]+)$/);
    if (samplePath) {
      const name = decodeURIComponent(samplePath[1]);
      const sample = samples.get(name);
      if (!sample) reject(404, 'Sample file not found.');
      return sendFile(res, name, sample.bytes, fileTypes[path.extname(name)]);
    }
    const projectPath = pathname.match(/^\/api\/projects\/([\w-]+)(?:\/files\/([^/]+))?$/);
    if (projectPath) {
      const project = getProject(projectPath[1]);
      if (!projectPath[2]) return json(res, 200, projectInfo(project));
      const file = project.files.find(f => f.name === decodeURIComponent(projectPath[2]));
      if (!file) reject(404, 'This file does not belong to the project.');
      return sendFile(res,file.name,file.bytes,file.type);
    }
    const target = path.resolve(publicRoot, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    if (!target.startsWith(publicRoot + path.sep)) reject(404, 'Page not found.');
    let bytes;
    try { bytes = await readFile(target); } catch { reject(404, 'Page not found.'); }
    const type = fileTypes[path.extname(target)] ?? 'application/octet-stream';
    res.writeHead(200, {'Content-Type':type, 'Cache-Control':'no-cache'});
    res.end(bytes);
  } catch (err) {
    if (!err.status) console.error('Request failed:', err.name, err.message);
    if (!res.headersSent) json(res, err.status ?? 500, {error:err.status ? err.message : 'The request could not be completed.'});
    else res.end(JSON.stringify({error:err.status ? err.message : 'The request could not be completed.'}) + '\n');
  }
});
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '127.0.0.1';
  const openBrowser = process.platform === 'win32' && process.argv.includes('--open-browser');
  server.once('error', error => {
    if (openBrowser && error.code === 'EADDRINUSE') {
      // A previous window may already occupy the normal port. Keep both projects available.
      server.listen(0, host);
      return;
    }
    console.error('thaiparts could not start:', error.message);
    process.exitCode = 1;
  });
  server.once('listening', () => {
    const displayHost=host==='0.0.0.0'?'127.0.0.1':host==='::'?'[::1]':host.includes(':')?'['+host+']':host;
    const url = 'http://'+displayHost+':' + server.address().port + '/';
    console.log('thaiparts is running at ' + url + ' (' + (liveEnabled() ? 'live and sample modes' : 'sample mode') + ').');
    console.log('Keep this window open while using thaiparts. Press Ctrl+C to stop.');
    if (openBrowser) {
      const opener = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Start-Process -FilePath '" + url + "'"], {windowsHide:true, stdio:'ignore'});
      opener.on('error', () => console.log('Open the address above in Chrome or Edge.'));
    }
  });
  server.listen(port, host);
}
