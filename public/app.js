import {showReportProgress, readMatchResponse} from './report-progress.js';
import {installLanguagePicker} from './language.js';
import {manufacturerStart} from './capabilities.js';
import { mountConversations, mountManufacturerPreview } from './conversations.js';
import { mountProcesses } from './processes.js';
import { openAssistant } from './assistant.js';
import {closeDrawer} from './drawer.js';
import { mountQuotations } from './quotations.js';
import { openThaiSpecification } from './specification.js';
import { mountLanding } from './landing.js';
import { mountReport } from './report.js';
import { mountComparison } from './comparison.js';

installLanguagePicker();

const app = document.getElementById('app');
const nav = document.getElementById('nav');
const feedback = document.getElementById('feedback');
const state = {config:{live:false}, project:null, draft:null, files:[], brief:'', homeDraft:{files:[],brief:''}, mode:'sample', screen:'home', pending:null};
const sessionKey = 'thaiparts.project.v1';
let conversationCleanup, contactSelection, selectedQuotePart;
let enquiryPreview;
let assistantThread={messages:[]};
const draftKey = 'thaiparts.draft.v1';

function showError(error) {
  feedback.replaceChildren(document.createTextNode(error?.message || 'The request could not be completed.'));
  const close = document.createElement('button');
  close.setAttribute('aria-label', 'Dismiss message');
  close.textContent = '×';
  close.onclick = () => { feedback.hidden = true; };
  feedback.append(close);
  feedback.hidden = false;
}
async function request(url, options) {
  let response;
  try { response = await fetch(url, options); }
  catch { throw new Error('thaiparts could not reach the local server. Check that it is running and retry.'); }
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.error || 'The request could not be completed.');
  }
  return response;
}
function navLink(label, hash, css = '') {
  const a = document.createElement('a');
  a.textContent = label;
  a.href = '#' + hash;
  a.className = css;
  return a;
}
function header() {
  nav.replaceChildren();
  document.querySelector('.topbar').classList.toggle('workspace-header', state.screen !== 'home');
  if (state.screen === 'home' || state.screen === 'processes') {
    nav.append(navLink('How it works','how-it-works','wide-nav'));
    const processesLink=navLink('Processes','processes');
    if (state.screen==='processes') processesLink.setAttribute('aria-current','page');
    nav.append(processesLink,navLink('Register your Thai factory','manufacturers'));
    if (state.project) nav.append(navLink('Your project ↗',state.project.review ? 'compare' : 'report','nav-action'));
  } else if (state.screen==='manufacturer-enquiry' || state.screen==='manufacturers') {
    nav.append(navLink('Overview','home'),navLink('Register your Thai factory','manufacturers'),navLink('Sample buyer enquiry','manufacturer-enquiry'));
    if (state.screen==='manufacturer-enquiry' && state.project?.review) nav.append(navLink('Back to comparison','compare'));
    return;
  } else {
    const label = document.createElement('span');
    label.className = 'nav-label';
    label.textContent = 'Buyer workspace';
    nav.append(label, navLink('Overview','home','wide-nav'));
    if (state.project?.review && state.screen!=='conversations') nav.append(navLink('Messages','conversations'));
    if (state.screen !== 'upload') nav.append(navLink('New project ↗','new','nav-action'));
    else if (state.project) nav.append(navLink('Return to report','report','nav-action'));
  }
  const ask=document.createElement('button');
  ask.type='button'; ask.className='ask-link'; ask.dataset.openAssistant='';
  ask.textContent='Ask thaiparts'; ask.onclick=()=>assistantView();
  nav.append(ask);
}
function assistantView(supplier,host) {
  if (supplier && supplier.supplierId!==assistantThread.supplierId) assistantThread={messages:[],supplierId:supplier.supplierId};
  openAssistant({live:state.config.live,thread:assistantThread,supplier,host,
    ask:async data=>(await request('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...data,screen:state.screen,projectId:state.project?.projectId})})).json(),
    navigate:page=>{if (['new','processes','report','compare','quotations','conversations'].includes(page)) location.hash=page;}
  });
}
function changeScreen(screen, write = true) {
  closeDrawer(false);
  conversationCleanup?.(); conversationCleanup=undefined;
  state.screen = screen;
  if (write && location.hash !== '#' + screen) history.pushState(null,'','#' + screen);
  feedback.hidden = true;
  header();
  window.scrollTo({top:0,behavior:'instant'});
  app.focus({preventScroll:true});
}
function fileUrl(name) {
  return '/api/projects/' + encodeURIComponent(state.project.projectId) + '/files/' + encodeURIComponent(name);
}
function saveDraft(report) {
  state.draft = structuredClone(report);
  try { sessionStorage.setItem(draftKey, JSON.stringify({id:state.project.projectId,version:state.project.version,report:state.draft})); } catch {}
}
function setProject(project) {
  if (state.project?.projectId!==project.projectId) {assistantThread={messages:[]}; contactSelection=undefined; selectedQuotePart=undefined; enquiryPreview=undefined;}
  state.project = project;
  sessionStorage.setItem(sessionKey, project.projectId);
  saveDraft(project.report);
}
function home(write) {
  changeScreen('home', write);
  mountLanding(app, {
    ...state.homeDraft,
    offline:state.config.messaging === false,
    live:state.config.live,
    onDraft:values => { state.homeDraft = values; },
    onStart:values => {
      if (state.pending) return;
      state.homeDraft = values;
      state.files = [...values.files];
      state.brief = values.brief;
      state.mode = state.config.live ? 'live' : 'sample';
      return submitProject(true);
    },
    onUpload:() => newUpload(state.homeDraft)
  });
  document.title = 'thaiparts | Custom parts sourcing in Thailand';
}
async function processesView(write) {
  changeScreen('processes',write);
  document.title='Manufacturing processes · thaiparts';
  app.replaceChildren();
  const status=document.createElement('p');
  status.className='upload-wrap'; status.setAttribute('role','status');
  status.textContent='Loading manufacturer capabilities…'; app.append(status);
  try {
    state.directory=(await (await request('/api/manufacturers')).json()).suppliers;
    if(state.screen==='processes') mountProcesses(app,{suppliers:state.directory,onAsk:assistantView,onUpload:()=>newUpload(state.homeDraft)});
  } catch(error) {
    if(state.screen==='processes'){status.textContent='Manufacturer capabilities could not be loaded.';showError(error);}
  }
}
function reportView(write) {
  if (!state.project) return upload(write);
  changeScreen('report',write);
  document.title = 'Manufacturing report · thaiparts';
  mountReport(app, {report:structuredClone(state.draft), files:state.project.files, mode:state.project.mode, fileUrl,
    onChange:saveDraft, onBack:() => upload(), onApprove:reviewReport});
}
function compare(write) {
  if (!state.project?.review) return reportView(write);
  changeScreen('compare',write);
  document.title = 'Factory comparison · thaiparts';
  mountComparison(app, {report:structuredClone(state.project.report), review:state.project.review,
    picturesEnabled:state.config.messaging, initialPartId:selectedQuotePart, onQuotations:partId=>{selectedQuotePart=partId;return quotations();}, onAsk:assistantView, onContact:openBuyerConversation, onRecipientPreview:(part,candidate,names)=>{
      selectedQuotePart=part.id;
      enquiryPreview={supplierName:candidate.name,partName:part.name,partId:part.id,
        text:[candidate.enquiryTh,candidate.enquiryEn].filter(Boolean).join('\n\n'),files:names.map(name=>({name,url:fileUrl(name)}))};
      location.hash='manufacturer-enquiry';
    },
    onDocument:()=>openThaiSpecification(state.project.report,{approved:true,fileUrl,approvedTranslations:state.project.review.approvedTranslations}),
    files:state.project.files, mode:state.project.mode, fileUrl, onEdit:() => reportView(), onRematch:reviewReport});
}
async function quotations(write) {
  if (!state.project?.review) return reportView(write);
  changeScreen('quotations',write);
  document.title='Quotations and capacity · thaiparts';
  const project=state.project;
  try {
    const fresh=await (await request('/api/projects/'+encodeURIComponent(project.projectId))).json();
    if(state.screen!=='quotations'||project!==state.project)return;
    project.workspace=fresh.workspace;
  } catch(error){showError(error);}
  if(state.screen!=='quotations'||project!==state.project)return;
  mountQuotations(app,{report:project.report,review:project.review,workspace:project.workspace,initialPartId:selectedQuotePart,onCompare:partId=>{selectedQuotePart=partId;compare();},
    onSave:async patch=>{
      project.workspace=await (await request('/api/projects/'+encodeURIComponent(project.projectId)+'/workspace',
        {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)})).json();
      return project.workspace;
    }});
}
function openBuyerConversation(part,candidate,initialFiles=[],initialMessage='') {
  contactSelection={partId:part.id,supplierId:candidate.supplierId,initialFiles,initialMessage};
  conversations();
}
function conversations(write) {
  if (!state.project?.review) return reportView(write);
  changeScreen('conversations',write);
  document.title='Supplier conversations · thaiparts';
  conversationCleanup=mountConversations(app,{project:state.project,...contactSelection,
    offline:!state.config.messaging,onWorkspaceChange:workspace=>{if (workspace?.quotations && workspace?.capacity) state.project.workspace=workspace;},onBack:()=>compare()});
}
function loading(screen, stage, files, parts = [], mode = state.mode) {
  if (state.screen !== screen) {
    state.screen = screen;
    feedback.hidden = true;
    header();
    window.scrollTo({top:0,behavior:'instant'});
  }
  showReportProgress(app, {screen, stage, files, parts, factories:state.config.suppliers, mode, brief:state.brief});
}
// Pace quick responses so each completed milestone remains visible.
function progressUpdates(draw, initial, token) {
  const interval = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 460;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let shownAt = performance.now(), queued = initial, paint = Promise.resolve();
  draw(initial);
  function step(stage) {
    while (queued < stage) {
      const next = ++queued;
      paint = paint.then(async () => {
        if (state.pending !== token) return;
        const remaining = interval - (performance.now() - shownAt);
        if (remaining > 0) await wait(remaining);
        if (state.pending !== token) return;
        draw(next);
        shownAt = performance.now();
      });
    }
  }
  return {step, async finish(stage) {
    step(stage);
    await paint;
    if (interval && state.pending === token) await wait(220);
  }};
}
function beginRequest() {
  state.pending = Symbol();
  return state.pending;
}
function finishRequest(token) {
  if (state.pending === token) state.pending = null;
}
async function reviewReport(edited) {
  if (state.pending) return;
  const token = beginRequest();
  try {
    saveDraft(edited);
    const progress = progressUpdates(stage => loading('matching', stage, state.project.files, edited.parts, state.project.mode), 2, token);
    const {step} = progress;
    const response = await request('/match', {method:'POST',headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},
      onStage:step, body:JSON.stringify({projectId:state.project.projectId, version:state.project.version, report:edited})});
    const project = await readMatchResponse(response, step);
    await progress.finish(5);
    if (state.pending !== token) return;
    setProject(project);
    compare();
  } catch (error) {
    if (state.pending !== token) return;
    reportView();
    showError(error);
  } finally { finishRequest(token); }
}
async function sampleFiles(project) {
  const response = await request('/api/sample?project=' + encodeURIComponent(project));
  const {files} = await response.json();
  return Promise.all(files.map(async f => new File([await (await request(f.url)).blob()], f.name, {type:f.type})));
}
async function analyseFiles(files, mode, brief = '') {
  const form = new FormData();
  form.append('mode',mode);
  if (brief.trim()) form.append('brief',brief);
  files.forEach(f => form.append('files',f,f.name));
  const token = state.pending;
  let parts = [];
  const progress = progressUpdates(stage => loading('analysing', stage, files, parts, mode), 0, token);
  const {step} = progress;
  const response = await request('/analyse', {method:'POST',headers:{Accept:'application/x-ndjson'},onStage:step,body:form});
  const project = await readMatchResponse(response, step);
  parts = project.report.parts;
  await progress.finish(2);
  return project;
}
async function openSample(sampleId) {
  if (state.pending) return;
  const token = beginRequest();
  try {
    loading('analysing',0,[],[],'sample');
    const files = await sampleFiles(sampleId);
    if (state.pending !== token) return;
    state.files = files;
    state.brief = '';
    state.mode = 'sample';
    const project = await analyseFiles(files,'sample');
    if (state.pending !== token) return;
    setProject(project);
    reportView();
  } catch (error) { if (state.pending === token) { upload(); showError(error); } }
  finally { finishRequest(token); }
}
function newUpload(values = {}) {
  state.files = [...(values.files || [])];
  state.brief = values.brief || '';
  state.mode = state.config.live ? 'live' : 'sample';
  upload();
}
async function submitProject(fromHome = false) {
  if (state.pending || (!state.files.length && !state.brief.trim())) return;
  const token = beginRequest();
  try {
    const project = await analyseFiles(state.files, state.mode, state.brief);
    if (state.pending !== token) return;
    setProject(project);
    state.homeDraft = {files:[],brief:''};
    reportView();
  } catch (error) {
    if (state.pending !== token) return;
    if (fromHome) home(false);
    else upload();
    showError(error);
  } finally { finishRequest(token); }
}
async function filesInEntry(entry) {
  if (entry.isFile) return [await new Promise((resolve, reject) => entry.file(resolve, reject))];
  if (!entry.isDirectory) return [];
  const reader = entry.createReader();
  const files = [];
  for (;;) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) return files;
    for (const child of batch) files.push(...await filesInEntry(child));
  }
}
function upload(write) {
  changeScreen('upload',write);
  document.title = 'Upload drawings · thaiparts';
  app.innerHTML = `<section class="upload-wrap">
    <p class="u-eyebrow">Buyer workspace / Upload</p>
    <h1>Start your project.</h1>
    <p class="u-intro">Describe the job or attach drawings and a parts list. You'll review each part before comparing workshops.</p>
    <div class="u-layout"><section class="u-panel"><h2>Project files</h2>
    <label class="dropzone">
      <svg class="u-icon" fill="none" viewBox="0 0 48 48" aria-hidden="true"><path d="M8 6h20l8 8v10M28 6v9h8M8 6v34h16M14 22h13m-13 6h9m10 13V26m-6 6 6-6 6 6" stroke="currentColor" stroke-width="1.8"/></svg>
      <strong>Choose files or drop them here</strong>
      <small>PDF drawings · CSV parts lists · TXT specifications</small>
      <small>Up to 12 files, 25 MiB total</small>
      <input type="file" id="uploads" aria-label="Upload drawing, BOM and enquiry files" accept=".pdf,.csv,.txt" multiple>
    </label>
    <div class="u-folder-row"><button type="button" class="u-link" id="choose-folder">Choose a folder</button><input id="folder-upload" type="file" webkitdirectory multiple hidden></div>
    <ul class="u-files" aria-label="Selected files"></ul>
    <label class="u-brief-label" for="upload-brief">Project brief</label>
    <textarea class="u-brief" id="upload-brief" maxlength="8000" rows="3" placeholder="Describe what you need made. Include quantities or inspection requirements if you know them."></textarea>
    <div class="u-actions"><button type="button" class="u-primary" id="analyse">Prepare report <span aria-hidden="true">→</span></button></div>
    <details class="u-examples"><summary>Example projects</summary><div class="u-example-actions">
      <button type="button" class="u-link" data-example="kiosk">Kiosk parts</button>
      <button type="button" class="u-link" id="load-example">Load example files</button>
    </div></details>
    </section><aside class="u-side"><h2>Analysis mode</h2>
    <label class="u-mode"><input type="radio" name="mode" value="sample"> Sample mode</label>
    <label class="u-mode"><input type="radio" name="mode" value="live"> Live model</label>
    <p class="u-mode-note"></p><hr><p class="u-kicker">Confidentiality</p>
    <p>${state.config.messaging === false ? 'This demo runs in your browser. No files are sent to OpenAI or to workshops.' : 'Our drawing agent reads your brief and files through the OpenAI API. You decide what each workshop receives.'}</p>
    <p>${state.config.messaging === false ? 'Your current report is saved in this browser tab.' : 'You choose the requirements and attachments for each enquiry. Anyone with its supplier link can read the shared messages and open each attached file in full.'}</p>
    ${state.config.messaging === false ? '' : '<p>The Thaiparts server keeps project uploads in memory. They expire after four hours of inactivity or when the server restarts.</p>'}
    </aside></div></section>`;
  const drop = app.querySelector('.dropzone');
  const list = app.querySelector('.u-files');
  const analyse = app.querySelector('#analyse');
  const brief = app.querySelector('#upload-brief');
  brief.value = state.brief;
  brief.oninput = () => {
    state.brief = brief.value;
    analyse.disabled = !state.files.length && !state.brief.trim();
  };
  function paint() {
    list.replaceChildren();
    state.files.forEach((file,index) => {
      const li = document.createElement('li');
      li.className = 'u-line';
      const type = document.createElement('span');
      type.className = 'u-type';
      type.textContent = file.name.split('.').pop().toUpperCase();
      const name = document.createElement('span');
      name.className = 'u-filename';
      name.textContent = file.name;
      const size = document.createElement('small');
      size.textContent = (file.size / 1024).toFixed(1) + ' KB';
      const remove = document.createElement('button');
      remove.className = 'u-remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label','Remove ' + file.name);
      remove.onclick = () => { state.files.splice(index,1); paint(); };
      li.append(type,name,size,remove);
      list.append(li);
    });
    analyse.disabled = !state.files.length && !state.brief.trim();
    for (const radio of app.querySelectorAll('[name="mode"]')) {
      radio.checked = radio.value === state.mode;
      radio.disabled = radio.value === 'live' && !state.config.live;
    }
    app.querySelector('.u-mode-note').textContent = state.mode === 'live'
      ? 'Our drawing agent reads your files together. Once you approve the report, our supplier agent reviews the workshop evidence.'
      : 'Example projects use a prepared report. ' + (state.config.live ? 'Select Live model for your own order.' : 'Your own order requires a server API key for live analysis.');
  }
  function addFiles(files) {
    const incoming = [...files];
    if (new Set(incoming.map(f => f.name.toLowerCase())).size !== incoming.length) {
      throw new Error('Two selected files share a name. Give each a unique filename so its citations identify the right source.');
    }
    const byName = new Map(state.files.map(f => [f.name.toLowerCase(),f]));
    for (const f of incoming) byName.set(f.name.toLowerCase(),f);
    state.files = [...byName.values()];
    paint();
  }
  function addSelection(files, folder) {
    try {
      const accepted = folder ? [...files].filter(f => /\.(pdf|csv|txt)$/i.test(f.name)) : files;
      if (!accepted.length) throw new Error('Choose a folder containing PDF, CSV or TXT files.');
      addFiles(accepted);
    } catch (error) { showError(error); }
  }
  const folder = app.querySelector('#folder-upload');
  app.querySelector('#choose-folder').onclick = () => folder.click();
  folder.onchange = () => { addSelection(folder.files,true); folder.value = ''; };
  app.querySelector('#uploads').onchange = e => { addSelection(e.target.files,false); e.target.value = ''; };
  for (const event of ['dragover','dragenter']) drop.addEventListener(event,e => {e.preventDefault(); drop.classList.add('drag');});
  drop.addEventListener('dragleave',() => drop.classList.remove('drag'));
  drop.addEventListener('drop',async e => {
    e.preventDefault();
    drop.classList.remove('drag');
    const entries = [...e.dataTransfer.items].map(item => item.webkitGetAsEntry?.()).filter(Boolean);
    if (!entries.some(entry => entry.isDirectory)) return addSelection(e.dataTransfer.files,false);
    try { addSelection((await Promise.all(entries.map(filesInEntry))).flat(),true); }
    catch { showError(new Error('Could not read that folder. Use Choose a folder or select the files directly.')); }
  });
  for (const radio of app.querySelectorAll('[name="mode"]')) radio.onchange = () => { state.mode = radio.value; paint(); };
  app.querySelector('#load-example').onclick = async e => {
    const button = e.currentTarget;
    button.disabled = true;
    try { state.files = await sampleFiles('kiosk'); state.mode = 'sample'; paint(); }
    catch(error) { showError(error); }
    finally { button.disabled = false; }
  };
  for (const example of app.querySelectorAll('[data-example]')) example.onclick=()=>openSample(example.dataset.example);
  analyse.onclick = () => submitProject();
  paint();
}
function route() {
  state.pending = null;
  const hash = location.hash.slice(1);
  if (hash === 'manufacturer-enquiry') {
    changeScreen('manufacturer-enquiry',false);
    document.title='Buyer enquiry | thaiparts';
    conversationCleanup=mountManufacturerPreview(app,enquiryPreview);
    return;
  }
  if (hash === 'manufacturers') {
    enquiryPreview=undefined;changeScreen('manufacturers',false); document.title='Workshop profile | thaiparts'; return manufacturerStart(app,state.config.messaging ? async data=>(await request('/api/manufacturer-applications',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  })).json() : null);}
  if (hash === 'new') {
    history.replaceState(null,'','#upload');
    return newUpload();
  }
  if (hash === 'report') return reportView(false);
  if (hash === 'processes') return processesView(false);
  if (hash === 'compare') return compare(false);
  if (hash === 'quotations') return quotations(false);
  if (hash === 'conversations') return conversations(false);
  if (hash === 'upload') return upload(false);
  home(false);
  if (hash==='how-it-works') requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
}
window.addEventListener('hashchange',route);
document.querySelector('.skip').addEventListener('click',event => {
  event.preventDefault();
  app.focus();
});
async function init() {
  let startupError;
  try {
    state.config = await (await request('/api/config')).json();
    state.mode = state.config.live ? 'live' : 'sample';
    const id = sessionStorage.getItem(sessionKey);
    if (id) {
      const response = await fetch('/api/projects/' + encodeURIComponent(id));
      if (response.ok) {
        state.project = await response.json();
        const draft = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
        state.draft = draft?.id === id && draft.version === state.project.version ? draft.report : structuredClone(state.project.report);
      } else {
        sessionStorage.removeItem(sessionKey);
        sessionStorage.removeItem(draftKey);
      }
    }
  } catch (error) { startupError = error; }
  route();
  if (startupError) showError(startupError);
}
init();
