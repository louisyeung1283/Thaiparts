import {matchLabel} from './shortlist-summary.js';
import {supplierPhotos} from './supplier-photos.js';
import {technicalRelevance, demoMachiningFit} from './relevance.js';
import {capabilitySummary} from './capabilities.js';
import {focalRequirement, revisionLabel} from './report.js';
import {showDrawer} from './drawer.js';

const statusText = {
  supported: "Supported by published evidence",
  assumed: "Example profile data",
  likely: "Likely process fit",
  reference: "Drawing reference",
  ask: "Ask the factory",
  outside: "Outside a published limit"
};
const fmt = value => new Intl.NumberFormat("en-GB", {maximumFractionDigits: 3}).format(value);
const unitFactors = {mm: 1, millimeter: 1, millimetre: 1, cm: 10, m: 1000, in: 25.4, inch: 25.4};
const numeric = value => Number(String(value).replaceAll(",", "").trim());
const visiblePart = new WeakMap();

function el(tag, classes, content) {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  if (content != null) node.textContent = content;
  return node;
}

function button(text, classes, fn) {
  const node = el("button", classes, text);
  node.type = "button";
  node.addEventListener("click", fn);
  return node;
}

function externalLink(label, url) {
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol)) return null;
    const link = el("a", "pf-c-source", label + " ↗");
    link.href = parsed.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  } catch {
    return null;
  }
}

function reqValue(req) {
  return [req.value, req.unit].filter(Boolean).join(" ");
}

function formatValue(value, unit) {
  const text = String(value);
  return [text.trim() !== "" && Number.isFinite(numeric(text)) ? fmt(numeric(text)) : text, unit].filter(Boolean).join(" ");
}

function flag(status, text = statusText[status]) {
  const node = el("span", "pf-c-flag pf-c-" + (Object.hasOwn(statusText, status) ? status : "ask"));
  node.append(el("span", "pf-c-dot"), document.createTextNode(text || statusText.ask));
  return node;
}

function dialog(root, title, options = {}) {
  const d = el("dialog", "pf-c-modal" + (options.wide ? " pf-c-wide" : ""));
  d.setAttribute("aria-label", title);
  const head = el("div", "pf-c-modal-head");
  const heading = el("div");
  if (options.kicker) heading.append(el("p", "pf-c-eyebrow", options.kicker));
  heading.append(el("h2", "", title));
  const close = button("×", "pf-c-close", () => d.close());
  close.setAttribute("aria-label", "Close " + title);
  head.append(heading, close);
  d.append(head);
  d.addEventListener("close", () => d.remove(), {once: true});
  d.addEventListener("click", event => { if (event.target === d) {
    const bounds = d.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) d.close();
  }});
  root.append(d);
  return d;
}

function relevanceDetails(score) {
  const details = el("details", "pf-score-details");
  const summary = el("summary");
  summary.append(el("span", "", "How relevance is scored"));
  if (score.percent !== null) summary.append(el("strong", "", score.percent + "%"));
  details.append(summary);
  if (!score.total) {
    details.append(el("p", "", "No technical requirements to score"));
    return details;
  }
  details.append(el("p", "", score.assumed ? "This score includes illustrative machine and inspection records alongside published evidence. Turn off detailed example profiles to compare published evidence alone." : "Each technical requirement earns one point for published evidence, half a point for a likely process fit, or zero for an unknown or exceeded limit. Price, quantity and delivery are excluded."));
  const list = el("dl", "pf-score-counts");
  for (const [status, label] of [["supported","Published evidence"], ...(score.assumed ? [["assumed","Example profile data"]] : []), ["likely","Likely process fit"], ["ask","Unconfirmed"], ["outside","Outside limit"]]) {
    const item = el("div");
    item.append(el("dt", "", label), el("dd", "", score[status]));
    list.append(item);
  }
  details.append(list);
  return details;
}

function showEvidence(root, part, candidate, initial, {fileUrl, preview, ask} = {}) {
  const trigger = document.activeElement;
  const d = dialog(root, candidate.name, {kicker: part.id + " / Manufacturer fit report"});
  const body = el("div", "pf-c-modal-body");
  if (candidate.profileRecords?.length) {
    const profile = el("details","pf-score-details");
    profile.append(el("summary","","Example factory capability record"));
    const rows = el("ul","pf-profile-record");
    for (const record of candidate.profileRecords) rows.append(el("li","",record));
    profile.append(rows); body.append(profile);
  }
  body.append(relevanceDetails(candidate.relevance ?? technicalRelevance(part, candidate.findings || [])));
  if (candidate.classification === "enquiry") body.append(flag("ask", "Capability to confirm"));
  body.append(el("p", "pf-c-intro", candidate.summary));
  if (candidate.selectionReason && candidate.selectionReason !== candidate.summary) body.append(el("p", "pf-c-intro", candidate.selectionReason));
  if (candidate.summaryEvidence?.length) {
    const sources = el("div", "pf-c-summary-sources");
    for (const evidence of candidate.summaryEvidence) {
      const link = externalLink(evidence.label || "Supplier claim " + evidence.claimNumber, evidence.url);
      if (link) sources.append(link);
    }
    body.append(sources);
  }
  const select = el("select", "pf-c-select");
  const selectLabel = el("label", "pf-c-label", "Inspect a requirement");
  selectLabel.append(select);
  const findings = candidate.findings || [];
  const overview = el("details", "pf-c-report-overview");
  overview.append(el("summary", "", "All requirements (" + findings.length + ")"));
  const reqs = new Map(part.requirements.map(req => [req.id, req]));
  for (const [i, finding] of findings.entries()) {
    const req = reqs.get(finding.requirementId);
    const option = el("option", "", req ? req.label + " · " + reqValue(req) : finding.requirementId);
    option.value = String(i);
    select.append(option);
    const row = button("", "pf-c-report-row", () => {
      select.selectedIndex = i;
      draw();
      detail.scrollIntoView({block:"nearest"});
      select.focus({preventScroll:true});
    });
    row.append(el("span", "", option.textContent), flag(finding.status));
    overview.append(row);
  }
  const start = findings.findIndex(finding => finding.requirementId === initial);
  select.selectedIndex = Math.max(start, 0);
  const detail = el("div", "pf-c-finding");
  detail.setAttribute("aria-live", "polite");
  const draw = () => {
    detail.replaceChildren();
    const finding = findings[select.selectedIndex];
    if (!finding) {
      detail.append(el("p", "", "No recorded finding for this part."));
      return;
    }
    const req = reqs.get(finding.requirementId);
    detail.append(flag(finding.status), el("h3", "", req ? reqValue(req) : "Finding"), el("p", "", finding.reason));
    if (req?.source) {
      const citation = el("p", "pf-c-meta", "Buyer source · ");
      const label = [req.source.file, req.source.location].filter(Boolean).join(" · ");
      if (fileUrl) {
        const link = el("a", "pf-c-source", label);
        link.href = fileUrl(req.source.file);
        const page = /^Page (\d+)$/.exec(req.source.location);
        if (page && /\.pdf$/i.test(req.source.file)) link.hash = 'page=' + page[1];
        link.target = "_blank"; link.rel = "noopener noreferrer"; citation.append(link);
      } else citation.append(label);
      detail.append(citation);
    }
    const sources = el("div", "pf-c-sources");
    for (const evidence of finding.evidence || []) {
      const link = externalLink(evidence.label || "Published claim", evidence.url);
      if (link) sources.append(link);
    }
    if (!sources.children.length && !['reference','assumed'].includes(finding.status)) {
      const link = externalLink("View supplier profile", candidate.sourceUrl);
      if (link) sources.append(link);
    }
    if (sources.children.length) {
      detail.append(el("h4", "", "Supplier evidence"), sources);
      if (candidate.reviewedOn) detail.append(el("small", "pf-c-meta", "Profile reviewed " + candidate.reviewedOn));
    }
    if (finding.questionEn || finding.questionTh) {
      const question = el("div", "pf-c-question");
      question.append(el("h4", "", "Question for the factory"));
      if (finding.questionEn) question.append(el("p", "", finding.questionEn));
      if (finding.questionTh) {
        const thai = el("p", "", finding.questionTh); thai.lang = "th";
        question.append(thai);
      }
      detail.append(question);
    }
  };
  select.addEventListener("change", draw);
  draw();
  if(candidate.workshopProfile?.records.length)body.append(capabilitySummary(candidate.workshopProfile));
  body.append(overview, selectLabel, detail);
  if (preview || ask) {
    const actions = el("div", "pf-c-report-actions");
    if (preview) actions.append(button("Preview enquiry", "pf-c-btn pf-c-primary", () => { d.close(); d.remove(); preview(); }));

    body.append(actions);
  }
  const columns = el("div", "pf-report-columns");
  columns.append(body);
  d.append(columns);
  d.classList.add("pf-report-drawer");
  d.querySelector(".pf-c-close").onclick = () => {
    if (trigger?.isConnected) trigger.focus({preventScroll:true});
  };
  showDrawer(d, trigger);
  if (ask) {
    const chat = el("aside", "pf-report-chat");
    columns.append(chat);
    ask(chat);
    const jump = button("Ask thaiparts", "pf-chat-jump pf-c-btn", () => chat.querySelector("textarea").focus());
    d.querySelector(".pf-c-modal-head").insertBefore(jump, d.querySelector(".pf-c-close"));
  }
}

function showPreview(root, part, candidate, files, fileUrl, onContact, onRecipientPreview) {
  const d = dialog(root, "Enquiry preview", {kicker: part.id + " / Request for quotation", wide: true});
  const body = el("div", "pf-c-preview-body");
  const settings = el("aside", "pf-c-preview-settings");
  settings.append(el("h3", "", "Choose attachments"), el("p", "", "Selecting a file includes the whole original, including any other parts shown."));
  const picks = new Map();
  const list = el("div", "pf-c-attachment-list");
  const originalNotice = el("div", "pf-c-original-notice");
  originalNotice.setAttribute("aria-live", "polite");
  const message = el("article", "pf-c-letter");
  const recipient = el("div", "pf-c-to");
  recipient.append(el("div", "pf-c-tag", "Recipient"), el("strong", "", candidate.name));
  const subject = el("div", "pf-c-subject");
  subject.append(el("div", "pf-c-tag", "Subject"), el("strong", "", "RFQ · " + part.id + " · " + revisionLabel(part.revision) + " · " + part.name));
  message.append(recipient, subject);
  const languages = el("div", "pf-c-languages");
  const nav = el("nav","pf-c-language-nav");
  nav.setAttribute("aria-label","Enquiry languages");
  nav.append(el("span","pf-c-tag","Enquiry text"));
  for (const [lang, heading, content] of [["en", "English", candidate.enquiryEn], ["th", "ภาษาไทย", candidate.enquiryTh]]) {
    const section = el("section", "pf-c-language");
    section.lang = lang;
    const langTitle = el("h3", "", heading);
    langTitle.tabIndex = -1;
    section.append(langTitle, el("p", "", content || ""));
    languages.append(section);
    const jump = button(heading + " ↓", "pf-c-lang-jump", () => {
      langTitle.focus({preventScroll:true});
      langTitle.scrollIntoView({block:"start",behavior:"instant"});
    });
    jump.lang = lang;
    nav.append(jump);
  }
  const attachments = el("section", "pf-c-attachments");
  attachments.setAttribute("aria-live", "polite");
  const redrawAttachments = () => {
    const selected = [...picks].filter(([, box]) => box.checked);
    originalNotice.replaceChildren();
    for (const req of part.requirements) {
      if (req.originalValue == null || String(req.originalValue) === String(req.value) || !picks.get(req.source?.file)?.checked) continue;
      originalNotice.append(el("p", "", req.source.file + " · " + req.source.location + " still specifies " + formatValue(req.originalValue, req.unit) + " for " + req.label.toLowerCase() + ". This enquiry requests " + formatValue(req.value, req.unit) + "."));
    }
    attachments.replaceChildren(el("h3", "", "Attachments (" + selected.length + ")"));
    if (!selected.length) attachments.append(el("p", "pf-c-meta", "No files attached."));
    for (const [name] of selected) {
      const link = el("a", "pf-c-filelink", name + " ↗");
      link.href = fileUrl(name); link.target = "_blank"; link.rel = "noopener noreferrer";
      attachments.append(link);
    }
  };
  const citedFiles = new Set(part.requirements.map(r => r.source?.file).filter(Boolean));
  const otherFiles = el("details", "pf-c-other-files");
  const otherCount = files.filter(file => !citedFiles.has(file.name)).length;
  otherFiles.append(el("summary", "", "Other project files (" + otherCount + ")"));
  for (const file of files) {
    const row = el("label", "pf-c-attach-row");
    const box = el("input"); box.type = "checkbox";
    box.addEventListener("change", redrawAttachments);
    picks.set(file.name, box);
    const meta = el("div");
    meta.append(el("strong", "", file.name), el("small", "", file.size == null ? "" : Math.max(1, Math.ceil(file.size / 1024)) + " KB"));
    row.append(box, meta);
    (citedFiles.has(file.name) ? list : otherFiles).append(row);
  }
  if (otherCount) list.append(otherFiles);
  settings.append(list, originalNotice, el("p", "pf-c-meta", "Review the recipient, text and attachments before opening the conversation."));
  if (onRecipientPreview) settings.append(button("View as manufacturer", "pf-c-btn pf-c-secondary", () => {
    const selected=[...picks].filter(([,box])=>box.checked).map(([name])=>name);
    d.close();
    onRecipientPreview(part,candidate,selected);
  }));
  if (onContact) {
    const open=button('Open supplier conversation','pf-c-btn pf-c-primary',()=>{
      const initialFiles=[...picks].filter(([,box])=>box.checked).map(([name])=>name);
      d.close();
      onContact(part,candidate,initialFiles,[candidate.enquiryEn,candidate.enquiryTh].filter(Boolean).join('\n\n'));
    });
    settings.append(open);
  }
  redrawAttachments();
  message.append(attachments, languages);
  body.append(settings, message);
  d.append(nav, body);
  d.showModal();
}

function makeRuler(root, report, part, comparison, onRematch) {
  const bend = part.requirements.find(r => r.kind === "bend_length");
  const factor = unitFactors[String(bend?.unit || "mm").trim().toLowerCase()];
  const value = numeric(bend?.value) * factor;
  if (!bend || !factor || !Number.isFinite(value) || value <= 0) return null;
  const profiles = [...comparison.candidates, ...comparison.others];
  const measured = profiles.filter(c => Number(c.bendLimitMm) > 0).sort((a, b) => a.bendLimitMm - b.bendLimitMm);
  const separate = profiles.find(c => Number(c.laserTableLengthMm) > 0 && !(Number(c.bendLimitMm) > 0));
  if (!measured.length && !separate) return null;
  const minimumScale = Math.max(5000, value, ...measured.map(c => Number(c.bendLimitMm)));
  let max = Math.ceil(minimumScale / 1000) * 1000;
  const section = el("section", "pf-c-ruler");
  section.setAttribute("aria-label", "Published bending capacity comparison");
  const top = el("div", "pf-c-ruler-top");
  const title = el("div");
  title.append(el("p", "pf-c-eyebrow", part.id + " / " + part.name), el("h2", "", "Bend length comparison"));
  const form = el("form", "pf-c-control");
  const number = el("input");
  number.type = "number"; number.min = "0.001"; number.step = "any"; number.value = String(value);
  number.setAttribute("aria-label", "Requested bend length in millimetres");
  const unitBox = el("div", "pf-c-unitbox");
  unitBox.append(number, el("span", "", "mm"));
  const control = el("label", "pf-c-control-label", "Requested bend");
  control.append(unitBox);
  const apply = el("button", "pf-c-apply");
  apply.type = "submit";
  apply.textContent = "Apply & compare";
  form.append(control, apply);
  top.append(title, form);
  section.append(top);
  const grid = el("div", "pf-c-chart");
  const names = el("div", "pf-c-chart-names");
  names.append(el("span", "pf-c-axis-unit", "Bend limit (mm)"));
  const plot = el("div", "pf-c-chart-plot");
  const labels = el("div", "pf-c-chart-axis");
  for (let i = 0; i <= 5; i++) {
    const tick = el("span", "", fmt(max * i / 5));
    tick.style.left = (i * 20) + "%";
    labels.append(tick);
  }
  const ticks = el("div", "pf-c-chart-ticks");
  const slider = el("input", "pf-c-slider");
  slider.type = "range"; slider.min = "0"; slider.max = String(max); slider.step = "1";
  slider.setAttribute("aria-label", "Adjust requested bend length on the ruler");
  slider.title = "Drag to change the requested bend, then apply to compare";
  const lines = el("div", "pf-c-bars");
  for (const candidate of measured) {
    const name = button(candidate.name, "pf-c-row-name", () => showEvidence(root, part, candidate, bend.id));
    name.title = "Inspect " + candidate.name + " bending evidence";
    names.append(name);
    const line = el("div", "pf-c-line");
    const bar = el("div", "pf-c-bar");
    bar.style.width = (Number(candidate.bendLimitMm) / max * 100) + "%";
    bar.append(el("span", "", fmt(candidate.bendLimitMm) + " mm"));
    line.append(bar); lines.append(line);
    name.setAttribute("aria-label", candidate.name + ", published bend limit " + fmt(candidate.bendLimitMm) + " mm. Inspect evidence.");
  }
  const marker = el("div", "pf-c-marker");
  const bubble = el("output", "pf-c-bubble");
  marker.append(bubble);
  plot.append(labels, ticks, lines, marker, slider);
  grid.append(names, plot);
  section.append(grid);
  let pending = false;
  const refresh = () => {
    const requested = numeric(number.value);
    const valid = number.value !== "" && requested > 0 && Number.isFinite(requested);
    const changed = valid && requested !== value;
    const domain = Math.ceil(Math.max(minimumScale, valid ? requested : 0) / 1000) * 1000;
    if (max !== domain) {
      max = domain;
      slider.max = String(domain);
      Array.from(labels.children).forEach((tick, i) => { tick.textContent = fmt(max * i / 5); });
      Array.from(lines.children).forEach((line, i) => { line.firstChild.style.width = (Number(measured[i].bendLimitMm) / max * 100) + "%"; });
    }
    const shown = valid ? requested : value;
    marker.style.left = (shown / max * 100) + "%";
    marker.dataset.edge = shown / max > 0.88 ? "end" : shown / max < 0.12 ? "start" : "";
    bubble.textContent = fmt(valid ? requested : value) + " mm";
    slider.value = String(shown);
    slider.setAttribute("aria-valuetext", fmt(shown) + " mm");
    apply.disabled = pending || !changed;
  };
  refresh();
  number.addEventListener("input", refresh);
  slider.addEventListener("input", () => {
    number.value = String(Math.max(1, Number(slider.value)));
    refresh();
  });
  const error = el("p", "pf-c-ruler-error");
  error.setAttribute("role", "alert");
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    const newMm = numeric(number.value);
    if (newMm === value) return;
    const next = structuredClone(report);
    const edit = next.parts.find(p => p.id === part.id).requirements.find(r => r.id === bend.id);
    edit.originalValue ??= edit.value;
    edit.value = String(Number((newMm / factor).toFixed(6)));
    pending = true; slider.disabled = true; number.disabled = true; apply.disabled = true; apply.textContent = "Comparing…";
    try { await onRematch(next); }
    catch (err) { error.textContent = err?.message || "Could not update the shortlist. Please try again."; }
    finally { pending = false; slider.disabled = false; number.disabled = false; refresh(); }
  });
  const limitConflicts = measured.filter(c => c.findings.some(f => f.requirementId === bend.id && f.status === "outside"));
  if (limitConflicts.length) {
    const reason = el("p", "pf-c-conflict-note");
    reason.textContent = limitConflicts.map(c => fmt(value) + " mm exceeds " + c.name + "’s published bend limit by " + fmt(value - Number(c.bendLimitMm)) + " mm.").join(" ");
    section.append(reason);
  }
  if (separate) {
    const note = el("div", "pf-c-scope-note");
    note.append(el("span", "pf-c-scope-mark", "?"), el("span", "", separate.name + " lists a " + fmt(separate.laserTableLengthMm) + " mm laser table. Ask the workshop for its maximum bend length."), button("Evidence ↗", "pf-c-note-link", () => showEvidence(root, part, separate, bend.id)));
    section.append(note);
  }
  if (bend.originalValue != null && String(bend.originalValue) !== String(bend.value)) {
    section.append(el("p", "pf-c-override", "Buyer override · Original drawing (" + revisionLabel(part.revision) + ") records " + bend.originalValue + " " + bend.unit + "."));
  }
  section.append(error);
  return section;
}

function candidateCard(root, part, candidate, files, fileUrl, focus, excluded, onContact, onAsk, picturesEnabled, onRecipientPreview, evidenceCandidate=candidate) {
  const card = el("article", "pf-c-card" + (excluded ? " pf-c-excluded" : ""));
  const title = el("div", "pf-c-card-title");
  const name = el("h3", "", candidate.name);
  title.append(name, el("span", "pf-c-meta", candidate.province || "Location to confirm"));
  const initials = candidate.name.split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase();
  const picture = el("span", "pf-company-picture pf-workshop-picture", initials);
  picture.setAttribute("aria-hidden","true");
  const sources = [picturesEnabled && "/api/manufacturers/" + encodeURIComponent(candidate.supplierId) + "/picture?card=1", supplierPhotos[candidate.supplierId]].filter(Boolean);
  if (sources.length) {
    const image = document.createElement("img");
    image.alt = "";
    image.hidden = true;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.onload = () => { image.hidden = false; };
    image.onerror = () => { if (sources.length) image.src = sources.shift(); else image.remove(); };
    picture.append(image);
    image.src = sources.shift();
  }
  const active = (excluded && candidate.findings.find(f => f.status === "outside")) || candidate.findings.find(f => f.requirementId === focus?.id) || candidate.findings[0];
  const openReport = button("", "pf-c-view-report", () => showEvidence(root, part, candidate, active?.requirementId, {
    fileUrl, preview:excluded ? undefined : () => showPreview(root, part, evidenceCandidate, files, fileUrl, onContact, onRecipientPreview),
    ask:onAsk && !excluded ? host => onAsk(evidenceCandidate, host) : undefined
  }));
  openReport.setAttribute("aria-label", "View fit report for " + candidate.name);
  openReport.setAttribute("aria-haspopup", "dialog");
  const arrow = el("span", "pf-card-arrow", "›");
  arrow.setAttribute("aria-hidden","true");
  card.append(picture, title);
  if (!excluded) {
    const score = candidate.relevance ?? technicalRelevance(part, candidate.findings || []);
    const metric = el("span", "pf-score");
    const label = matchLabel(score, candidate.classification);
    metric.dataset.match = label.split(" ")[0].toLowerCase();
    metric.append(el("strong", "", label));
    if (score.assumed) metric.append(el("small", "", "Example profile fit"));
    card.append(metric);
    openReport.setAttribute("aria-describedby", metric.id = "relevance-" + candidate.supplierId);
  }
  card.append(openReport, arrow);
  card.addEventListener("click", event => { if (!event.target.closest("button")) openReport.click(); });
  return card;
}

export function mountComparison(root, {report, review, files, mode, onEdit, onRematch, fileUrl, onDocument, onQuotations, onAsk, onContact, onRecipientPreview, initialPartId, picturesEnabled=false}) {
  const section = el("section", "pf-c-screen");
  const header = el("header", "pf-c-titlebar");
  const heading = el("div");
  heading.append(el("p", "pf-c-eyebrow", report.title + " / " + (mode === "sample" ? "Sample analysis" : "Live analysis")), el("h1", "", "Factory shortlist"));
  const actions=el('div','work-links');
  actions.append(button('Edit report','pf-c-btn pf-c-secondary',onEdit));
  if(onDocument) actions.append(button('Thai specification','pf-c-btn pf-c-secondary',onDocument));
  if(onQuotations) actions.append(button('Quotations & capacity','pf-c-btn pf-c-secondary',()=>onQuotations(visiblePart.get(root))));
  header.append(heading,actions);
  const switcher = el("nav", "pf-c-tabs");
  switcher.setAttribute("aria-label", "Compare factories by part");
  let demoAssumptions = mode === "sample";
  const content = el("div", "pf-c-content");
  const choose = id => {
    const part = report.parts.find(p => p.id === id);
    const found = review.parts.find(p => p.partId === id);
    if (!part || !found) return;
    visiblePart.set(root, id);
    for (const tab of switcher.children) tab.setAttribute("aria-pressed", String(tab.dataset.part === id));
    content.replaceChildren();
    const ruler = makeRuler(root, report, part, found, onRematch);
    const focus = focalRequirement(part);
    const count = found.candidates.length;
    const summary = el("div", "pf-c-section-title");
    const quantity = part.requirements.find(r => r.kind === "quantity")?.value;
    summary.append(el("h2", "", "Shortlisted manufacturers"), el("p", "pf-c-meta", [part.id, revisionLabel(part.revision), quantity ? quantity + " pieces" : "", count + (count === 1 ? " manufacturer" : " manufacturers")].filter(Boolean).join(" · ")));
    content.append(summary);
    const scenarios = found.candidates.map(original => ({original, scenario:demoMachiningFit(part,original)}));
    if (scenarios.some(row => row.original !== row.scenario)) {
      const label = el("label","pf-demo-choice");
      const toggle = el("input");
      toggle.type = "checkbox"; toggle.checked = demoAssumptions;
      toggle.onchange = () => { demoAssumptions = toggle.checked; choose(id); content.querySelector(".pf-demo-choice input")?.focus(); };
      label.append(toggle,el("span","","Show detailed example profiles"));
      content.append(label);
    }
    if (demoAssumptions) scenarios.sort((a,b)=>(b.scenario.relevance?.percent ?? 0)-(a.scenario.relevance?.percent ?? 0));
    for (const {original,scenario} of scenarios) content.append(candidateCard(root, part, demoAssumptions ? scenario : original, files, fileUrl, focus, false, onContact, onAsk, picturesEnabled, onRecipientPreview, original));
    if (count < 5) {
      const conflicts = found.others.filter(c => c.classification === "outside").length;
      const explanation = conflicts ? conflicts + (conflicts === 1 ? " workshop exceeds" : " workshops exceed") + " a published limit for this part." : "The directory contains " + (count + found.others.length) + " reviewed profiles.";
      content.append(el("p", "pf-c-empty", explanation));
    }
    const technical = el("details","pf-c-more pf-technical");
    technical.append(el("summary","","Drawing & machine details"));
    if (ruler) technical.append(ruler);
    else if (["fit", "runout"].includes(focus?.kind)) {
      const panel = el("section", "pf-c-precision");
      const spec = el("div");
      spec.append(el("p", "pf-c-eyebrow", part.name + " / Drawing requirement"), el("h2", "", reqValue(focus)), el("p", "pf-c-feature-name", focus.label));
      if (focus.source?.file) {
        const source = el("a", "pf-c-focus-source", [focus.source.file, focus.source.location].filter(Boolean).join(" · ") + " ↗");
        source.href = fileUrl(focus.source.file);
        source.target = "_blank"; source.rel = "noopener noreferrer";
        if (/\.pdf$/i.test(focus.source.file)) {
          const page = String(focus.source.location).match(/\bpage\s+(\d+)/i);
          if (page) source.hash = "page=" + page[1];
        }
        spec.append(source);
      }
      panel.append(spec);
      if (part.techniques?.[0]) {
        const route = el("div", "pf-c-route");
        route.append(el("p", "pf-c-eyebrow", "Plausible manufacturing technique"), el("p", "", part.techniques[0]));
        panel.append(route);
      }
      technical.append(panel);
    }
    for (const candidate of found.candidates) {
      const finding = candidate.findings.find(f => f.status === "ask" && f.reasonCode === "bar_feed_review" && f.machineLimit);
      if (!finding) continue;
      const note = el("aside", "pf-c-machine-note");
      const details = el("div");
      const {valueMm, requestedMm} = finding.machineLimit;
      details.append(el("h3", "", "Machine limit to check"), el("p", "", candidate.name + " lists a " + fmt(valueMm) + " mm bar feeder. This part reaches Ø" + fmt(requestedMm) + " mm. Ask which machine the workshop would use."));
      note.append(details, button("Inspect machine evidence", "pf-c-textbtn", () => showEvidence(root, part, candidate, finding.requirementId)));
      technical.append(note);
    }
    if (technical.children.length > 1) content.append(technical);
    const outside = found.others.filter(c => c.classification === "outside");
    if (outside.length) {
      content.append(el("h2", "pf-c-subhead", "Outside published limits"));
      for (const candidate of outside) content.append(candidateCard(root, part, candidate, files, fileUrl, focus, true, onContact, onAsk, picturesEnabled, onRecipientPreview));
    }
    const remaining = found.others.filter(c => c.classification !== "outside");
    if (remaining.length) {
      const more = el("details", "pf-c-more");
      more.append(el("summary", "", "Other reviewed profiles (" + remaining.length + ")"));
      for (const candidate of remaining) {
        const row = el("div", "pf-c-more-row");
        const line = el("div");
        line.append(el("strong", "", candidate.name), el("small", "", candidate.classification === "unlisted" ? "No relevant process evidence recorded" : "Further clarification needed"));
        row.append(line, button("Inspect evidence ↗", "pf-c-textbtn", () => showEvidence(root, part, candidate)));
        if (candidate.classification !== "unlisted") row.append(button("Preview enquiry ↗", "pf-c-textbtn", () => showPreview(root, part, candidate, files, fileUrl, onContact, onRecipientPreview)));
        more.append(row);
      }
      content.append(more);
    }

  };
  for (const part of report.parts) {
    const tab = button("", "pf-c-tab", () => choose(part.id));
    tab.dataset.part = part.id;
    tab.append(el("span", "pf-c-tag", part.id), el("span", "", part.name));
    switcher.append(tab);
  }
  section.append(header, switcher, content);
  root.replaceChildren(section);
  const cached = initialPartId || visiblePart.get(root);
  const id = review.parts.some(p => p.partId === cached) ? cached : review.parts[0]?.partId;
  if (id) choose(id);
}
