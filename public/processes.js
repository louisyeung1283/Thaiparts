import {capabilitySummary} from './capabilities.js';
const processFamilies = [
  ['machining', 'Machining', /machining|turning|milling|boring|drilling|tapping|EDM|knurling|honing/i],
  ['fabrication', 'Sheet fabrication', /laser cutting|plasma cutting|waterjet cutting|v-cutting|bending|rolling|welding|punching|stamping|metal fabrication/i],
  ['gearing', 'Gears & racks', /gear|rack cutting/i],
  ['casting', 'Metal casting', /casting/i],
  ['moulding', 'Moulding', /moulding|molding/i],
  ['forming', 'Springs & wire', /spring|wire forming/i],
  ['tooling', 'Jigs & tooling', /jig|fixture|tooling/i],
  ['finishing', 'Finishing & inspection', /grinding|coating|painting|plating|inspection|polishing|deburring/i]
];
const nameOrder = new Intl.Collator('en', {sensitivity:'base', numeric:true});
const number = new Intl.NumberFormat('en-GB', {maximumFractionDigits:6});

function familyFor(process) {
  return processFamilies.find(([, , pattern]) => pattern.test(process))?.[0] || 'other';
}

function ordered(values) {
  return [...new Set(values)].sort(nameOrder.compare);
}

function operationList(claim, family) {
  return (claim.processes || []).filter(process => family === 'all' || familyFor(process) === family);
}

function directoryClaims(supplier) {
  const submitted=(supplier.workshopProfile?.records || []).map(record=>({
    processes:[record.process],
    materials:record.materials.split(',').map(x=>x.trim()).filter(Boolean),
    workshopRecord:record
  }));
  return [...supplier.claims,...submitted];
}

// Keep the catalogue's operation, material and notes in their original claim scope.
export function browseProcesses(suppliers, {family = 'all', operation = '', material = '', search = ''} = {}) {
  const query = search.trim().toLowerCase();
  const matches = [];
  for (const supplier of suppliers) {
    if (!supplier.name.toLowerCase().includes(query)) continue;
    const claims = [];
    for (const claim of directoryClaims(supplier)) {
      const processes = operationList(claim, family);
      if (!processes.length || (operation && !processes.includes(operation))) continue;
      if (material && !(claim.materials || []).includes(material)) continue;
      claims.push({...claim, processes:operation ? [operation] : processes});
    }
    if (claims.length) matches.push({supplier, claims});
  }
  return matches.sort((a, b) => nameOrder.compare(a.supplier.name, b.supplier.name));
}

function element(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (text != null) node.textContent = text;
  return node;
}

function button(text, css, action) {
  const node = element('button', css, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function displayTerm(term) {
  return term.charAt(0).toUpperCase() + term.slice(1);
}

function externalLink(supplier) {
  let url;
  try { url = new URL(supplier.source_url); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const label = supplier.source_type === 'Supplier directory profile' ? 'Directory source' : 'Supplier source';
  const link = element('a', 'pc-source', label + ' ↗');
  link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', label + ' for ' + supplier.name + ' (opens in a new tab)');
  return link;
}

function makeFilter(id, label, control) {
  const wrap = element('div', 'pc-field');
  const title = element('label', '', label);
  title.htmlFor = control.id = id;
  wrap.append(title, control);
  return wrap;
}

function options(select, prompt, terms, selected) {
  select.replaceChildren(new Option(prompt, ''));
  for (const value of ordered(terms)) select.append(new Option(displayTerm(value), value));
  select.value = terms.includes(selected) ? selected : '';
}

function workshop({supplier, claims}, ask) {
  const panel = element('details', 'pc-workshop');
  panel.dataset.supplierId = supplier.supplier_id;
  const head = element('summary', 'pc-overview');
  const identity = element('span', 'pc-identity');
  identity.append(element('strong', 'pc-name', supplier.name));
  if (supplier.province) identity.append(element('span', 'pc-place', supplier.province));
  const capability = element('span', 'pc-snippet', claims[0].processes.map(displayTerm).join(' · '));
  const disclosure = element('span', 'pc-expand');
  disclosure.setAttribute('aria-hidden', 'true');
  head.append(identity, capability, disclosure);
  panel.append(head);
  const body = element('div', 'pc-evidence');
  const reported=claims.filter(claim=>claim.workshopRecord).map(claim=>claim.workshopRecord);
  if(reported.length)body.append(capabilitySummary({...supplier.workshopProfile,records:reported}));
  for (const claim of claims) {
    if(claim.workshopRecord) continue;
    const row = element('div', 'pc-claim');
    row.append(element('h3', '', claim.processes.map(displayTerm).join(' · ')));
    row.append(element('p', 'pc-materials', claim.materials?.length
      ? 'Listed materials · ' + claim.materials.map(displayTerm).join(', ')
      : 'Ask the workshop which materials it can process.'));
    if (claim.note) row.append(element('p', 'pc-note', claim.note));
    const limits = Object.entries(claim.limits || {}).filter(([, value]) => Number.isFinite(value));
    if (limits.length) {
      const terms = limits.map(([key, value]) => {
        const label = key.replace(/_mm$/, '').replaceAll('_', ' ');
        return displayTerm(label) + ' ' + number.format(value) + (key.endsWith('_mm') ? ' mm' : '');
      });
      row.append(element('p', 'pc-limits', terms.join(' · ')));
    }
    body.append(row);
  }
  const actions = element('div', 'pc-actions');
  const source = externalLink(supplier);
  if (source) actions.append(source);
  actions.append(button('Ask about this workshop', 'pc-ask', () => ask({supplierId:supplier.supplier_id, name:supplier.name})));
  body.append(actions);
  panel.append(body);
  return panel;
}

export function mountProcesses(root, {suppliers, onAsk, onUpload}) {
  const filters = {family:'all', operation:'', material:'', search:''};
  const allClaims = suppliers.flatMap(directoryClaims);
  const presentFamilies = new Set(allClaims.flatMap(c => (c.processes || []).map(familyFor)));
  const families = [['all', 'All processes'], ...processFamilies.filter(([id]) => presentFamilies.has(id))];
  if (presentFamilies.has('other')) families.push(['other', 'Other processes']);
  const pageSize = 10;
  let limit = pageSize;
  const page = element('section', 'pc-page');
  const top = element('header', 'pc-header');
  const lead = element('div', 'pc-lead');
  lead.append(element('h1', '', 'Manufacturing processes'), element('p', '', 'Find Thai workshops by process and material. Open a workshop to inspect its published capabilities.'));
  top.append(lead, button('Start a project ↗', 'pc-start', onUpload));

  const layout = element('div', 'pc-layout');
  const sidebar = element('aside', 'pc-sidebar');
  sidebar.append(element('h2', '', 'Process family'));
  const nav = element('div', 'pc-families');
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', 'Process family');
  const mobileFamily = element('select');
  const search = element('input'); search.type = 'search'; search.placeholder = 'Search by name';
  const operation = element('select'), material = element('select');
  const listing = element('div', 'pc-listing');
  const controls = element('div', 'pc-controls');
  const mobileField = makeFilter('process-family-select', 'Process family', mobileFamily);
  mobileField.classList.add('pc-mobile-family');
  controls.append(mobileField, makeFilter('process-operation', 'Operation', operation), makeFilter('process-material', 'Material', material), makeFilter('process-search', 'Search workshops', search));
  const resultsHead = element('div', 'pc-results-head');
  const resultTitle = element('h2', '', 'Workshops');
  const status = element('span', 'pc-result-status');
  status.setAttribute('role', 'status');
  const results = element('div', 'pc-results');
  const clear = button('Clear filters', 'pc-reset', reset);
  const more = button('Show more workshops', 'pc-more', () => {limit += pageSize; draw(true);});
  resultsHead.append(resultTitle, status, clear);
  listing.append(controls, resultsHead, results, more);
  for (const [id, label] of families) {
    const item = button(label, 'pc-family', () => chooseFamily(id));
    item.dataset.processFamily = id;
    nav.append(item);
    mobileFamily.append(new Option(label, id));
  }
  sidebar.append(nav);
  layout.append(sidebar, listing);
  page.append(top, layout);
  root.replaceChildren(page);

  function syncOptions() {
    const eligible = allClaims.filter(c => operationList(c, filters.family).length);
    const names = eligible.flatMap(c => operationList(c, filters.family));
    options(operation, 'All operations', names, filters.operation);
    filters.operation = operation.value;
    const materials = eligible.filter(c => !filters.operation || c.processes.includes(filters.operation)).flatMap(c => c.materials || []);
    options(material, 'All materials', materials, filters.material);
    filters.material = material.value;
  }
  function chooseFamily(id) {
    filters.family = id;
    filters.operation = '';
    for (const item of nav.children) item.setAttribute('aria-pressed', String(item.dataset.processFamily === id));
    mobileFamily.value = id;
    syncOptions();
    limit = pageSize; draw();
  }
  function reset() {
    filters.material = '';
    filters.search = search.value = '';
    chooseFamily('all');
  }
  function draw(append = false) {
    const rows = browseProcesses(suppliers, filters);
    const filtered = filters.family !== 'all' || filters.operation || filters.material || filters.search.trim();
    if (!append) results.replaceChildren();
    const start = results.children.length;
    results.append(...rows.slice(start, limit).map(row => workshop(row, onAsk)));
    if (!rows.length) {
      const empty = element('div', 'pc-empty');
      empty.append(element('h3', '', 'No matching workshops'), element('p', '', 'Try another operation or material, or clear the manufacturer name.'));
      results.append(empty);
    }
    status.textContent = filtered ? rows.length + (rows.length === 1 ? ' match' : ' matches') : '';
    clear.hidden = !filtered;
    more.hidden = rows.length <= limit;
    if (append) results.querySelectorAll('summary')[start]?.focus();
  }
  mobileFamily.addEventListener('change', () => chooseFamily(mobileFamily.value));
  operation.addEventListener('change', () => {filters.operation = operation.value; syncOptions(); limit = pageSize; draw();});
  material.addEventListener('change', () => {filters.material = material.value; limit = pageSize; draw();});
  search.addEventListener('input', () => {filters.search = search.value; limit = pageSize; draw();});
  chooseFamily('all');
}
