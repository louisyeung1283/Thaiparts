import {amount, costLabels, todayISO, quoteValidity, normalizeQuotation, normalizeRecord, comparisonBasis, capacityStatus, partScopeKey, scopeStatus} from './quote-data.js';

function qEl(tag, text, css) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (css) node.className = css;
  return node;
}

function qButton(text, callback, css = 'q-button') {
  const node = qEl('button', text, css);
  node.type = 'button';
  node.addEventListener('click', callback);
  return node;
}

function option(value, label) {
  const node = qEl('option', label);
  node.value = value;
  return node;
}

function labeled(name, control) {
  const label = qEl('label', null, 'q-label');
  label.append(qEl('span', name), control);
  return label;
}

export const quoteFields = [
  ['quantity', 'Quoted quantity (pieces)', 'integer'], ['currency', 'Currency (ISO code)', 'currency'],
  ['unitPrice', 'Unit price', 'cost'], ['tooling', 'One-time tooling', 'cost'],
  ['freight', 'Order freight', 'cost'], ['otherCosts', 'Other charges, including duties and taxes', 'cost'],
  ['deliveryTerms', 'Delivery terms and named place', 'text'], ['leadDays', 'Lead time (calendar days)', 'integer'],
  ['quotedOn', 'Date on quotation', 'date'], ['validUntil', 'Quote valid through', 'date'],
  ['source', 'Source or quote reference', 'text']
];
export const capacityFields = [
  ['units', 'Available pieces', 'integer'], ['period', 'Production period', 'period'],
  ['leadDays', 'Lead time (calendar days)', 'integer'], ['reportedOn', 'Date reported by supplier', 'date'],
  ['validUntil', 'Availability valid through', 'date'], ['source', 'Supplier update or reference', 'text']
];

export function inputFor(key, type, value) {
  if (type === 'period') {
    const sel = qEl('select');
    sel.append(option('', 'Select period'), option('week', 'Per week'), option('month', 'Per month'));
    sel.value = value ?? '';
    return sel;
  }
  const input = qEl('input');
  input.type = type === 'cost' || type === 'integer' ? 'number' : type === 'date' ? 'date' : 'text';
  if (input.type === 'number') {
    input.min = key === 'quantity' ? '1' : '0';
    input.step = type === 'integer' ? '1' : 'any';
  }
  if (type === 'currency') {
    input.pattern = '[A-Za-z]{3}';
    input.maxLength = 3;
    input.title = 'Three-letter currency code, for example THB, EUR or USD';
    input.placeholder = 'e.g. THB';
    input.autocapitalize = 'characters';
  }
  if (key === 'deliveryTerms') input.placeholder = 'e.g. DAP London';
  if (key === 'source') input.maxLength = 300;
  if (key === 'deliveryTerms') input.maxLength = 180;
  if (key === 'reportedOn' || key === 'quotedOn') input.max = todayISO();
  input.value = value ?? '';
  return input;
}

function recordDialog(root, part, candidate, key, record, save, trigger) {
  const isQuote = key === 'quotations';
  const noun = isQuote ? 'quotation' : 'availability';
  const title = (record ? 'Edit ' : 'Record ') + noun;
  const dialog = qEl('dialog', null, 'q-modal');
  dialog.setAttribute('aria-label', title);
  const form = qEl('form', null, 'q-form');
  const header = qEl('div', null, 'q-form-header');
  header.append(qEl('div', part.name + ' · ' + candidate.name, 'q-kicker'), qEl('h2', title));
  const hint = isQuote ? 'Enter the supplier’s quoted amounts in one currency. Leave unquoted costs blank. Enter 0 only for confirmed zero or included charges.'
    : 'Use the supplier’s dated estimate of spare output for this part. Record zero when the supplier confirms no available production.';
  header.append(qEl('p', hint));
  const reconfirm = record && scopeStatus(record,partScopeKey(part)) !== 'current';
  if (reconfirm) header.append(qEl('p','The figures below came from an earlier or unrecorded part version. Confirm them with the supplier and enter the new date and source for this version.'));
  const fields = isQuote ? quoteFields : capacityFields;
  const controls = new Map();
  const grid = qEl('div', null, 'q-fields');
  for (const [id, name, type] of fields) {
    const needsFreshEvidence = reconfirm && ['source','quotedOn','reportedOn','validUntil'].includes(id);
    const input = inputFor(id, type, needsFreshEvidence ? '' : record?.[id]);
    const required = ['quotedOn','reportedOn','source'].includes(id);
    input.name = id;
    input.required = required;
    controls.set(id, input);
    grid.append(labeled(name + (required ? ' (required)' : ''), input));
  }
  const error = qEl('p', '', 'q-error');
  error.setAttribute('role', 'alert');
  const footer = qEl('div', null, 'q-actions');
  const cancel = qButton('Cancel', () => dialog.close());
  const submit = qEl('button', 'Save ' + noun, 'q-button q-primary');
  submit.type = 'submit';
  footer.append(cancel, submit);
  form.append(header, grid, error, footer);
  dialog.append(form);
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (trigger?.isConnected) {trigger.focus(); return;}
    const replacement = [...root.querySelectorAll('[data-record-kind]')].find(button =>
      button.dataset.recordKind === key && button.dataset.supplier === candidate.supplierId);
    replacement?.focus();
  }, {once:true});
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const entry = {partId:part.id, supplierId:candidate.supplierId};
    for (const [id] of fields) entry[id] = controls.get(id).value.trim();
    error.textContent = '';
    submit.disabled = true;
    cancel.disabled = true;
    try {
      await save(key, normalizeRecord(key, entry));
      dialog.close();
    } catch (err) {
      error.textContent = err?.message || 'Could not save this record. Please retry.';
      submit.disabled = false;
      cancel.disabled = false;
    }
  });
  root.append(dialog);
  dialog.showModal();
}

function displayMoney(n, currency, unit = false) {
  if (n === null || n === undefined) return 'Unquoted';
  const digits = unit ? 6 : Math.max(2, currency ? new Intl.NumberFormat('en', {style:'currency',currency}).resolvedOptions().maximumFractionDigits : 2);
  return (currency ? currency + ' ' : '') + new Intl.NumberFormat('en-GB', {maximumFractionDigits:digits}).format(n);
}

function safeSource(label, url) {
  try {
    const href = new URL(url);
    if (!['http:','https:'].includes(href.protocol)) return null;
    const link = qEl('a', label, 'q-link');
    link.href = href.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch { return null; }
}

function machineEvidence(candidate) {
  const box = qEl('div', null, 'q-evidence');
  const limits = [];
  if (Number.isFinite(candidate.bendLimitMm)) limits.push('Press brake bend length: ' + candidate.bendLimitMm.toLocaleString('en-GB') + ' mm');
  if (Number.isFinite(candidate.laserTableLengthMm)) limits.push('Laser table length: ' + candidate.laserTableLengthMm.toLocaleString('en-GB') + ' mm');
  for (const finding of candidate.findings || []) {
    if (finding.reasonCode === 'bar_feed_review' && Number.isFinite(finding.machineLimit?.valueMm)) {
      limits.push('Bar-fed turning diameter: ' + finding.machineLimit.valueMm + ' mm');
    }
  }
  box.append(qEl('span', Array.from(new Set(limits)).join(' · ') || 'See published process evidence for machine details.'));
  const link = safeSource('Supplier profile', candidate.sourceUrl);
  if (link) box.append(link);
  if (candidate.reviewedOn) box.append(qEl('small', 'Reviewed ' + candidate.reviewedOn));
  const sources = candidate.summaryEvidence || [];
  if (sources.length) {
    const evidence = qEl('details');
    const list = qEl('ul');
    for (const source of sources) {
      const li = qEl('li');
      const link = safeSource(source.label || 'Published claim',source.url);
      if (link) {li.append(link); list.append(li);}
    }
    if (list.children.length) {
      evidence.append(qEl('summary','Published evidence'),list);
      box.append(evidence);
    }
  }
  return box;
}

function quoteTable(columns, rows, title) {
  const scroll = qEl('div', null, 'q-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role','region');
  scroll.setAttribute('aria-label',title + ', scroll horizontally for all columns');
  const table = qEl('table', null, 'q-table');
  table.setAttribute('aria-label', title);
  const head = table.createTHead().insertRow();
  for (const label of columns) {
    const th = qEl('th', label); th.scope = 'col'; head.append(th);
  }
  const body = table.createTBody();
  for (const [label, values, highlight] of rows) {
    const tr = body.insertRow();
    if (highlight) tr.className = 'q-highlight';
    const th = qEl('th', label); th.scope = 'row'; tr.append(th);
    for (const value of values) {
      const td = tr.insertCell();
      if (typeof value === 'string') td.textContent = value;
      else td.append(value);
    }
  }
  scroll.append(table);
  return scroll;
}

function profileFinding(finding) {
  const statuses = {supported:'Published support', likely:'Likely process fit', reference:'Drawing reference', outside:'Outside published limit', ask:'Needs confirmation'};
  const status = Object.hasOwn(statuses,finding?.status) ? finding.status : 'ask';
  const cell = qEl('div', null, 'q-finding');
  cell.append(qEl('strong',statuses[status],'q-finding-' + status));
  if (finding?.reason) cell.append(qEl('span',finding.reason));
  const evidence = qEl('details');
  const list = qEl('ul');
  for (const source of finding?.evidence || []) {
    const anchor = safeSource(source.label || 'Supplier claim',source.url);
    if (!anchor) continue;
    const item = qEl('li'); item.append(anchor); list.append(item);
  }
  if (list.children.length) {
    evidence.append(qEl('summary','Profile sources'),list);
    cell.append(evidence);
  }
  return cell;
}

function technicalRequirements(part, suppliers, open) {
  const panel = qEl('details',null,'q-technical');
  panel.open = open;
  panel.append(qEl('summary','Technical requirements'));
  const requirements = part.requirements || [];
  if (!requirements.length) {
    panel.append(qEl('p','This part has no recorded requirements.','q-description'));
    return panel;
  }
  panel.append(qEl('p','These findings use each supplier’s published profile. Ask the supplier to confirm drawing-specific tolerances and inspection in its written quotation.','q-description'));
  const fields = suppliers.map(s => new Map((s.findings || []).map(f => [f.requirementId,f])));
  const rows = requirements.map(r => {
    const reference = qEl('div',null,'q-reference');
    reference.append(qEl('span',[r.source?.file,r.source?.location].filter(Boolean).join(' · ') || 'Source unrecorded'));
    if (r.originalValue != null && r.originalValue !== r.value) {
      reference.append(qEl('small','Buyer override · Original ' + [r.originalValue,r.unit].filter(v => v != null && v !== '').join(' ')));
    }
    const approved = [r.value,r.unit].filter(v => v != null && v !== '').join(' ') || 'Unspecified';
    return [r.label || r.id,[approved,reference,...fields.map(index => profileFinding(index.get(r.id)))]];
  });
  const columns = ['Requirement','Approved value','Buyer source',...suppliers.map(s => s.name + ' · profile evidence')];
  panel.append(quoteTable(columns,rows,'Approved requirements and supplier profile evidence'));
  return panel;
}

function quoteDetail(q) {
  if (!q) return 'Awaiting quotation';
  if (q.total !== null) return displayMoney(q.total, q.currency);
  if (!q.missing.length) return 'Total exceeds calculation range';
  return 'Missing ' + q.missing.map(k => costLabels[k] || k).join(', ');
}

export function mountQuotations(root, {report, review, workspace = {}, onSave, onCompare, initialPartId}) {
  let partId = report?.parts?.find(p => p.id === initialPartId)?.id || report?.parts?.[0]?.id;
  const records = {quotations:[...(workspace.quotations || [])], capacity:[...(workspace.capacity || [])]};
  const views = new Map();
  const section = qEl('section', null, 'q-workspace');
  const heading = qEl('header', null, 'q-heading');
  const title = qEl('div');
  title.append(qEl('p', 'Buyer workspace', 'q-kicker'), qEl('h1', 'Quotations & capacity'));
  heading.append(title);
  if (onCompare) heading.append(qButton('Back to factory comparison', () => onCompare(partId)));
  section.append(heading);
  root.replaceChildren(section);
  if (!partId) {section.append(qEl('p', 'Approve a part report to compare supplier quotations.')); return;}
  const selector = qEl('select');
  for (const part of report.parts) selector.append(option(part.id, part.name + ' · ' + part.id));
  selector.value = partId;
  const tools = qEl('div', null, 'q-tools');
  tools.append(labeled('Part', selector));
  const stage = qEl('div');
  section.append(tools, stage);

  const find = (key, id) => records[key].find(r => r.partId === partId && r.supplierId === id);
  async function save(key, entry) {
    const response = await onSave({[key]:[entry]});
    const snapshot = response?.workspace || response;
    if (Array.isArray(snapshot?.quotations) && Array.isArray(snapshot?.capacity)) {
      records.quotations = [...snapshot.quotations];
      records.capacity = [...snapshot.capacity];
    } else {
      const updated = {...entry, scopeKey:partScopeKey(report.parts.find(p => p.id === entry.partId))};
      const i = records[key].findIndex(r => r.partId === entry.partId && r.supplierId === entry.supplierId);
      if (i < 0) records[key].push(updated); else records[key][i] = updated;
    }
    draw();
  }
  function draw() {
    const technicalOpen = stage.querySelector('.q-technical')?.open || false;
    stage.replaceChildren();
    const part = report.parts.find(p => p.id === partId);
    const currentKey = partScopeKey(part);
    const match = review?.parts?.find(p => p.partId === partId);
    const suppliers = [...(match?.candidates || []), ...(match?.others || [])];
    if (!suppliers.length) {
      stage.append(qEl('p', 'Open the factory comparison for this part to view its supplier profiles.'));
      return;
    }
    const byId = new Map(suppliers.map(s => [s.supplierId, s]));
    const savedIds = [...records.quotations, ...records.capacity].filter(r => r.partId === partId && byId.has(r.supplierId)).map(r => r.supplierId);
    if (!views.has(partId)) views.set(partId, [...new Set([...savedIds, ...byId.keys()])].slice(0, 2));
    const picked = views.get(partId);
    const selected = picked.map(id => byId.get(id));
    const edit = (key, s) => {
      const stored = find(key,s.supplierId);
      const noun = key === 'capacity' ? 'availability' : 'quotation';
      const button = qButton((stored ? 'Edit ' : 'Record ') + noun, () => recordDialog(section,part,s,key,stored,save,button));
      button.dataset.recordKind = key;
      button.dataset.supplier = s.supplierId;
      button.setAttribute('aria-label', button.textContent + ' for ' + s.name);
      return button;
    };
    const picks = qEl('div', null, 'q-picks');
    picked.forEach((id, i) => {
      const sel = qEl('select');
      for (const s of suppliers) if (s.supplierId === id || !picked.includes(s.supplierId)) sel.append(option(s.supplierId, s.name));
      sel.value = id;
      sel.addEventListener('change', () => {picked[i] = sel.value; draw();});
      picks.append(labeled('Supplier ' + (i + 1), sel));
    });
    stage.append(picks, technicalRequirements(part,selected,technicalOpen), qEl('h2', 'Quotation comparison'));
    const columns = ['Supplier',...selected.map(s => s.name)];
    const quotes = selected.map(s => {const raw = find('quotations',s.supplierId); return raw ? normalizeQuotation(raw) : null;});
    const current = q => scopeStatus(q,currentKey) === 'current';
    const versionNote = q => !q ? 'Awaiting quotation' : current(q) ? 'Current approved part'
      : q.scopeKey ? 'Earlier part version · reconfirm' : 'Part version unknown · reconfirm';
    const quoteRow = (label, fn, highlight) => [label, quotes.map((q,i) => fn(q,selected[i])), highlight];
    const quoteRows = [
      quoteRow('Part version at quotation', versionNote),
      quoteRow('Quoted quantity', q => q?.quantity ? q.quantity.toLocaleString('en-GB') + ' pcs' : 'Unquoted'),
      quoteRow('Currency', q => q?.currency || 'Unquoted'),
      ...Object.entries(costLabels).map(([key,label]) => quoteRow(label[0].toUpperCase() + label.slice(1), q => displayMoney(q?.[key],q?.currency,key === 'unitPrice'))),
      quoteRow('Order total', q => q && !current(q) ? 'Reconfirm for current part' : quoteDetail(q),true),
      quoteRow('Total per piece', q => q && !current(q) ? 'Reconfirm for current part' : q?.total != null ? displayMoney(q.effectiveUnitPrice,q.currency,true) : 'Incomplete'),
      quoteRow('Delivery terms and place', q => q?.deliveryTerms || 'Unquoted'),
      quoteRow('Lead time', q => q?.leadDays != null ? q.leadDays + ' calendar days' : 'Unquoted'),
      quoteRow('Quoted on', q => q?.quotedOn || 'Awaiting quotation'),
      quoteRow('Valid through', q => q ? (q.validUntil ? q.validUntil + ' · ' : '') + quoteValidity(q,todayISO()) : 'Unquoted'),
      quoteRow('Source / reference', q => q?.source || 'Awaiting quotation'),
      quoteRow('Quotation record', (_,s) => edit('quotations',s))
    ];
    stage.append(qEl('p',comparisonBasis(quotes,todayISO(),currentKey),'q-basis'), quoteTable(columns,quoteRows,'Supplier quotation comparison'));
    const capacity = selected.map(s => find('capacity',s.supplierId));
    const capRow = (label,fn,highlight) => [label,capacity.map((c,i) => fn(c,selected[i])),highlight];
    const capRows = [
      capRow('Published machine capability',(_,s) => machineEvidence(s)),
      capRow('Reported availability',c => capacityStatus(c,todayISO(),currentKey).label,true),
      capRow('Available output',c => amount(c?.units,true) != null && ['week','month'].includes(c.period) ? amount(c.units).toLocaleString('en-GB') + ' pcs / ' + c.period : 'Ask supplier'),
      capRow('Production lead time',c => amount(c?.leadDays,true) != null ? amount(c.leadDays) + ' calendar days' : 'Ask supplier'),
      capRow('Reported on',c => c?.reportedOn || 'Unknown'),
      capRow('Valid through',c => c?.validUntil || 'Unknown'),
      capRow('Source / reference',c => c?.source || 'Awaiting supplier update'),
      capRow('Availability record',(_,s) => edit('capacity',s))
    ];
    stage.append(qEl('h2','Production capacity'), qEl('p','Published machine limits describe what a workshop can make. A dated supplier update gives its available output for this part.','q-description'), quoteTable(columns,capRows,'Supplier production capacity'));
  }
  selector.addEventListener('change', () => {partId = selector.value; draw();});
  draw();
}
