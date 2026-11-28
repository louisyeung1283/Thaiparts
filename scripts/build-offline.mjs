import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtures, briefLimit, customBriefHint, customFilesHint, buyerBriefName, sampleWithBrief } from '../src/fixtures.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = name => readFile(path.join(root, name), 'utf8');
const encode = async name => (await readFile(path.join(root, name))).toString('base64');
const types = {'.pdf':'application/pdf', '.csv':'text/csv', '.txt':'text/plain'};
const bundles = {};
for (const [id, fixture] of Object.entries(fixtures)) {
  const files = await Promise.all(fixture.files.map(async ({name, previewPages = []}) => {
    const type = types[path.extname(name).toLowerCase()];
    if (!type) throw new Error('Unsupported sample file: ' + name);
    const data = await readFile(path.join(root, 'outputs/thai-sourcing', fixture.folder, name));
    const previews = await Promise.all(previewPages.map(url => encode('public' + url)));
    return {name, type, data:data.toString('base64'), previews};
  }));
  const briefName = buyerBriefName(files.map(file => file.name));
  bundles[id] = {files, briefName, report:fixture.makeReport(), reportWithBrief:sampleWithBrief(fixture, briefName)};
}
const suppliers = JSON.parse(await read('outputs/thai-sourcing/suppliers.json'));

// In the portable edition the sample's bytes, report and matching engine live
// in the page. Only the app shell's API calls are redirected here. Published
// source links remain normal external links chosen by the buyer.
function makeOfflineContext(bundles, suppliers, {briefLimit, customBriefHint, customFilesHint}, {reviewLocal,quantityError,directoryAnswer,mergeWorkspace}) {
  const bytes = data => Uint8Array.from(atob(data), char => char.charCodeAt(0));
  const objects = new Set();
  const urlFor = (data, type) => {
    const url = URL.createObjectURL(new Blob([data], {type}));
    objects.add(url);
    return url;
  };
  const samples = new Map();
  for (const [id, {files, report, briefName, reportWithBrief}] of Object.entries(bundles)) {
    const documents = new Map(files.map(({name, type, data, previews}) => {
      const content = bytes(data);
      const previewPages = previews.map(page => urlFor(bytes(page), 'image/png'));
      const descriptor = {name, type, size:content.length};
      if (previewPages.length) descriptor.previewPages = previewPages;
      return [name, {content, url:urlFor(content, type), descriptor}];
    }));
    samples.set(id, {documents, report, briefName, reportWithBrief});
  }
  const fallback = new Map();
  const storage = {
    getItem(key) { try { return sessionStorage.getItem(key) ?? fallback.get(key) ?? null; } catch { return fallback.get(key) ?? null; } },
    setItem(key, value) { fallback.set(key,value); try { sessionStorage.setItem(key,value); } catch {} },
    removeItem(key) { fallback.delete(key); try { sessionStorage.removeItem(key); } catch {} }
  };
  // Carry forward the open project if the buyer replaces their earlier HTML download.
  for (const suffix of ['current.v1','project.v1','draft.v1']) {
    const old = storage.getItem('partform.offline.' + suffix);
    const next = 'thaiparts.offline.' + suffix;
    if (old !== null && storage.getItem(next) === null) storage.setItem(next, old);
  }
  const key = 'thaiparts.offline.current.v1';
  function response(value, status=200) {
    return Response.json(value, {status});
  }
  function restore() {
    try { return JSON.parse(storage.getItem(key)); } catch { return null; }
  }
  function sampleFor(current) {
    // Saved projects from the original portable edition contain the kiosk fixture.
    return samples.get(current.sampleId ?? 'kiosk');
  }
  let note;
  function briefFile(current) {
    if (note && current.projectId !== note.projectId) {
      URL.revokeObjectURL(note.url);
      objects.delete(note.url);
      note = null;
    }
    if (current.brief && !note) {
      const data = new TextEncoder().encode(current.brief);
      const descriptor = {name:sampleFor(current).briefName,type:'text/plain',size:data.byteLength};
      note = {projectId:current.projectId,url:urlFor(data,descriptor.type),descriptor};
    }
    return note;
  }
  function project(current) {
    const files = [...sampleFor(current).documents.values()].map(doc => doc.descriptor);
    const brief = briefFile(current);
    if (brief) files.push(brief.descriptor);
    return {...current,mode:'sample',files,workspace:current.workspace ?? {quotations:[],capacity:[]},review:current.version ? reviewLocal(current.report,suppliers) : null};
  }
  async function identify(files) {
    if (new Set(files.map(file => file.name)).size !== files.length) return null;
    for (const [id, {documents}] of samples) {
      if (files.length !== documents.size || !files.every(file => file.size === documents.get(file.name)?.content.length)) continue;
      let match = true;
      for (const file of files) {
        const uploaded = new Uint8Array(await file.arrayBuffer());
        if (!documents.get(file.name).content.every((byte, i) => byte === uploaded[i])) {
          match = false;
          break;
        }
      }
      if (match) return id;
    }
    return null;
  }
  async function request(url, options = {}) {
    if (url === '/api/config') return response({live:false,messaging:false,suppliers:suppliers.length});
    if (url === '/api/manufacturers') return response({suppliers});
    const target = new URL(url, 'http://offline.local/');
    if (target.pathname === '/api/sample') {
      const sample = samples.get(target.searchParams.get('project') ?? 'kiosk');
      if (!sample) return response({error:'Unknown sample project.'},404);
      const files = [...sample.documents.values()].map(({descriptor:{name,type},url}) => ({name,type,url}));
      return response({files});
    }
    if (objects.has(String(url))) return fetch(url);
    if (url === '/analyse') {
      const rawBrief = options.body.get('brief') ?? '';
      if (typeof rawBrief !== 'string') return response({error:'Enter the job brief as text.'},422);
      const normalised = rawBrief.replace(/\r\n?/g,'\n');
      if (normalised.length > briefLimit) return response({error:'Keep the job brief to 8,000 characters or fewer.'},422);
      const brief = normalised.trim() ? normalised : '';
      const attachments = options.body.getAll('files');
      if (!attachments.length && !brief) return response({error:'Describe your job or attach a PDF, CSV or TXT file.'},422);
      if (!attachments.length && brief) return response({error:customBriefHint},422);
      const sampleId = await identify(attachments);
      if (!sampleId) return response({error:customFilesHint},422);
      const sample = samples.get(sampleId);
      const current = {projectId:crypto.randomUUID(), sampleId, version:0, brief, report:brief ? sample.reportWithBrief : sample.report};
      storage.setItem(key,JSON.stringify(current));
      return response(project(current));
    }
    const current = restore();
    if (url === '/api/assistant') {
      const input = JSON.parse(options.body);
      const active = current && current.projectId === input.projectId;
      const result = directoryAnswer(input.question,suppliers,{
        supplierId:input.supplierId,partId:input.partId,screen:input.screen,history:input.history,
        hasReport:!!active,hasReview:!!(active && current.version),
        workspace:active ? current.workspace : undefined,report:active ? current.report : undefined
      });
      return response(result);
    }
    if (current && target.pathname === '/api/projects/' + current.projectId + '/workspace') {
      const view = project(current);
      try {
        const workspace = mergeWorkspace(view.workspace,JSON.parse(options.body),view.report,view.review);
        storage.setItem(key,JSON.stringify({...current,workspace}));
        return response(workspace);
      } catch (error) {
        return response({error:error.message},422);
      }
    }
    if (url.startsWith('/api/projects/') && current && url.endsWith('/' + current.projectId)) return response(project(current));
    if (url === '/match' && current) {
      const {projectId,version,report} = JSON.parse(options.body);
      if (projectId !== current.projectId || version !== current.version) return response({error:'Reopen the sample and review its current version.'},409);
      const original = sampleFor(current).report;
      for (const part of report.parts) {
        const error = quantityError(part);
        if (error) return response({error},422);
        const reference = original.parts.find(p => p.id === part.id);
        for (const r of part.requirements) {
          const source = reference.requirements.find(item => item.id === r.id);
          r.source = source.source;
          if (r.value === source.value) delete r.originalValue;
          else r.originalValue = source.value;
        }
      }
      const updated = {...current,version:version+1,report};
      storage.setItem(key,JSON.stringify(updated));
      return response(project(updated));
    }
    return response({error:'Reopen the sample drawing to start a project.'},404);
  }
  function fileUrl(name) {
    const current = restore();
    if (!current) return;
    const brief = briefFile(current);
    return brief?.descriptor.name === name ? brief.url : sampleFor(current)?.documents.get(name)?.url;
  }
  return {request, storage, fileUrl, hasSource:url => objects.has(url)};
}

const inlineJSON = value => JSON.stringify(value).replaceAll('<','\\u003c');
async function inlineAssets(text) {
  const mime = {webp:'image/webp',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',
    avif:'image/avif',gif:'image/gif',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf'};
  // Include literal asset URLs from HTML, CSS and the rendered screen templates.
  // Replace longer paths first in case one filename prefixes another.
  const paths = [...new Set(text.match(/\/assets\/[\w./-]+/g) || [])].sort((a,b) => b.length - a.length);
  for (const url of paths) {
    const type = mime[path.extname(url).slice(1).toLowerCase()];
    if (!type || url.includes('..')) throw new Error('Unsupported portable asset: ' + url);
    text = text.replaceAll(url, 'data:'+type+';base64,' + await encode('public' + url));
  }
  return text;
}
function portableSource(name, code) {
  if (name === 'public/specification.js') return code.replace('url.origin !== globalThis.location?.origin','!offline.hasSource(url.href)');
  if (name === 'public/report.js') return code.replace(
    "url.origin === location.origin && ['http:', 'https:', 'blob:'].includes(url.protocol)",'offline.hasSource(url.href)'
  );
  if (name !== 'public/app.js') return code;
  return code
  .replaceAll('await fetch(', 'await offline.request(')
  .replaceAll('sessionStorage.', 'offline.storage.')
  .replaceAll('thaiparts.project.v1','thaiparts.offline.project.v1')
  .replaceAll('thaiparts.draft.v1','thaiparts.offline.draft.v1')
  .replace(/return '\/api\/projects\/'[^;]*;/, 'return offline.fileUrl(name);')
  .replace(/The local server keeps uploads[^<]*<\/p>/,'This portable sample runs in your browser. Drawings and supplier checks are bundled in this file. Your browser tab keeps its current report.</p>')
  .replace('Your own order requires a server API key for live analysis.', 'Use the server edition with a configured API key for your own order.');
}
// Keep module-local helpers private and initialise a module's dependencies before its body.
const modules = ['const bundled = Object.create(null)'];
const emitted = new Set();
async function bundleModule(name) {
  if (emitted.has(name)) return;
  let code = portableSource(name, await read(name));
  const imports = [...code.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?[ \t]*$/gm)];
  for (const [statement,names,specifier] of imports) {
    if (!specifier.startsWith('.')) throw new Error('Unsupported portable dependency: ' + specifier);
    const dependency = path.posix.join(path.posix.dirname(name),specifier);
    await bundleModule(dependency);
    const bindings = names.trim().replace(/\s+as\s+/g, ':');
    code = code.replace(statement,'const {' + bindings + '} = bundled[' + JSON.stringify(dependency) + '];');
  }
  const exports = [...code.matchAll(/^export (?:async )?(?:function|const|class) (\w+)/gm)].map(match => match[1]);
  code = code.replace(/^export /gm,'');
  if (/^import\s/m.test(code)) throw new Error('Unsupported portable import in ' + name);
  modules.push('bundled[' + JSON.stringify(name) + '] = (() => {\n' + code + '\nreturn {' + exports.join(',') + '};\n})()');
  emitted.add(name);
}
const engines = ['src/matching.mjs','public/quantity.js','public/assistant-data.js','public/workspace-data.js'];
for (const name of engines) await bundleModule(name);
const engineExports = 'Object.assign({},' + engines.map(name => 'bundled[' + JSON.stringify(name) + ']').join(',') + ')';
modules.push('const offline = ('+makeOfflineContext.toString()+')('+[bundles,suppliers,{briefLimit,customBriefHint,customFilesHint}].map(inlineJSON).join(',')+','+engineExports+')');
await bundleModule('public/app.js');
let html = await read('public/index.html');
const styles = await Promise.all([...html.matchAll(/<link rel="stylesheet" href="(\/[^"]+\.css)"[^>]*>/g)].map(match => read('public'+match[1])));
html = html.replace(/^[\t ]*<link rel="stylesheet"[^>]*>[\t ]*\r?\n/gm,'')
  .replace(/^[\t ]*<script type="module"[^>]*><\/script>[\t ]*\r?\n/m,'')
  .replace('</head>', '<style>'+styles.join('\n')+'</style>\n</head>')
  .replaceAll('/mark.svg','data:image/svg+xml;base64,' + await encode('public/mark.svg'))
  .replace('</body>', () => '<script>\n(() => {\n'+modules.join(';\n').replace(/<\/script/gi,'<\\/script')+'\n})();\n</script>\n</body>');
const output = path.join(root,'outputs','thaiparts-demo.html');
await writeFile(output, await inlineAssets(html), 'utf8');
console.log(output);
