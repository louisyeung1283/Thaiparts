const specPartNames = {
  Housing: 'ตัวเรือน', Shaft: 'เพลา', Connector: 'ข้อต่อ', Handle: 'ด้ามจับ',
  'Fascia rail': 'รางแผงหน้า', 'Label cover': 'ฝาครอบป้าย',
};
const specLabels = {
  sets: 'จำนวนชุดที่ต้องการ', units_per_set: 'จำนวนชิ้นต่อชุด', quantity: 'จำนวนชิ้นทั้งหมด',
  material: 'วัสดุ', thickness: 'ความหนา', bend_length: 'ความยาวแนวพับ', bend_count: 'จำนวนแนวพับขนาน',
  bend_angle: 'มุมพับ', section_width: 'ความกว้างภายนอกของราง', section_height: 'ความสูงภายนอกของราง',
  length: 'ความยาวสำเร็จ', width: 'ความกว้างสำเร็จ', height: 'ความสูง', diameter: 'เส้นผ่านศูนย์กลาง',
  radius: 'รัศมีพับด้านใน', process: 'กระบวนการผลิต', finish: 'การเก็บผิวและขอบ',
  tolerance: 'พิกัดความเผื่อ', delivery_city: 'สถานที่จัดส่ง', delivery_date: 'วันที่ผู้ซื้อต้องการรับสินค้า',
  lead_time: 'ระยะเวลาที่ผู้ซื้อกำหนด', unit_price: 'ราคาต่อหน่วย', budget: 'งบประมาณ',
  commercial: 'รายละเอียดที่ต้องระบุในใบเสนอราคา', assembly: 'ขอบเขตการประกอบ',
  substitution: 'การเสนอวัสดุทดแทน', inspection: 'การตรวจสอบ', fit: 'ขนาดสวม',
  runout: 'ความส่าย', roughness: 'ความหยาบผิว', geometry_tolerance: 'ความเผื่อทางเรขาคณิต',
  thread: 'เกลียว', hole_pattern: 'ตำแหน่งและขนาดรู', feature: 'รายละเอียดรูปทรง', other: 'ข้อกำหนด',
};
const specTerms = {
  'aluminium': 'อะลูมิเนียม', 'aluminum': 'อะลูมิเนียม', 'clear acrylic': 'อะคริลิกใส',
  'sus304 stainless steel': 'เหล็กกล้าไร้สนิม SUS304', 'bending': 'พับขึ้นรูป',
  'laser cutting': 'ตัดด้วยเลเซอร์', 'bangkok': 'กรุงเทพมหานคร', 'supplier to propose': 'ให้ผู้ผลิตเสนอ',
  'deburr all edges': 'ลบครีบทุกขอบ',
  'deburr all sharp or hard-to-chamfer edges': 'ลบครีบทุกขอบที่คมหรือลบมุมได้ยาก',
  'buyer will assemble. either line may be quoted individually.': 'ผู้ซื้อจะประกอบเอง ผู้ผลิตสามารถเสนอราคาแต่ละรายการแยกกันได้',
  'identify any proposed substitution before quoting.': 'แจ้งรายการวัสดุที่เสนอใช้ทดแทนก่อนเสนอราคา',
  'earliest delivery, unit price, setup fees, currency, freight, tax basis and quote validity.':
    'ระบุวันส่งมอบเร็วที่สุด ราคาต่อหน่วย ค่าตั้งเครื่อง สกุลเงิน ค่าขนส่ง ฐานภาษี และระยะเวลาที่ใบเสนอราคามีผล',
};
const specUnits = {
  pcs: 'ชิ้น', pieces: 'ชิ้น', set: 'ชุด', sets: 'ชุด', bends: 'แนว', deg: '°', degrees: '°',
  day: 'วัน', days: 'วัน', week: 'สัปดาห์', weeks: 'สัปดาห์', month: 'เดือน', months: 'เดือน',
  'business days': 'วันทำการ', 'working days': 'วันทำการ', 'calendar days': 'วันปฏิทิน', 'pcs/set': 'ชิ้น/ชุด',
};

function specEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

// A translated instruction must retain the exact printed engineering literals.
function specLiterals(text) {
  const normalized = String(text).normalize('NFC')
    .replace(/\b(?:business|working) days?\b|วันทำการ/gi, ' BUSINESSDAY ')
    .replace(/\b(?:calendar )?days?\b|วันปฏิทิน|วัน(?=\s|$)/gi, ' DAY ')
    .replace(/weeks?|สัปดาห์/gi, ' WEEK ').replace(/months?|เดือน/gi, ' MONTH ');
  return normalized.match(/[A-Za-z]+[-.]?\d+[A-Za-z\d.-]*|[±+−-]?\d+(?:[.,]\d+)*|Ø|↧|⌴|°|µm|μm|\b(?:Ra|mm|cm|kg|THB|USD|EUR|ISO|DIN|ASTM|DAY|BUSINESSDAY|WEEK|MONTH)\b/g) || [];
}

export function thaiRequirementLabel(requirement) {
  return requirement.labelTh || (Object.hasOwn(specLabels, requirement.kind) ? specLabels[requirement.kind] : 'ข้อกำหนด');
}

export function thaiRequirementUnit(unit) {
  return Object.hasOwn(specUnits, unit) ? specUnits[unit] : unit || '';
}

export function thaiRequirementValue(requirement, approvedTranslation) {
  const value = String(requirement.value ?? '').trim();
  const key = value.toLowerCase();
  if (Object.hasOwn(specTerms, key)) return specTerms[key];
  if (!/[A-Za-z]{2,}/.test(value) || /[ก-๙]/u.test(value)) return value;
  const edited = requirement.originalValue != null && String(requirement.originalValue) !== value;
  const translated = ((edited ? approvedTranslation : requirement.valueTh) || '').trim();
  if (translated && /[ก-๙]/u.test(translated) &&
      JSON.stringify(specLiterals(value)) === JSON.stringify(specLiterals(translated))) return translated;
  return value;
}

const specStyles = `
  *{box-sizing:border-box}html{background:#e9e9e5;color:#202221;font-family:Tahoma,"Noto Sans Thai",Arial,sans-serif}
  body{margin:0}main{max-width:850px;margin:22px auto;background:white;padding:clamp(20px,5vw,52px)}
  header{border-bottom:2px solid #242522;padding-bottom:15px}header strong{font:700 21px Arial,sans-serif}
  h1{margin:18px 0 4px;font-size:28px;line-height:1.4}h2{font-size:21px;margin:22px 0 4px;line-height:1.45}
  .status,.part-meta,.missing{font-size:13px;margin:4px 0 12px;color:#444840}.part-meta{margin-bottom:12px}
  table{width:100%;border-collapse:collapse;font-size:13px;line-height:1.6;table-layout:fixed}thead{display:table-header-group}
  th,td{text-align:left;vertical-align:top;border-bottom:1px solid #d9d8ce;padding:7px 8px;overflow-wrap:anywhere}
  thead th{background:#f0f0e9}th:first-child{width:34%}th:last-child{width:26%}tbody th{font-weight:normal}
  td a{color:#28495d}small{display:block;color:#655a40;margin-top:3px}.missing{margin-top:8px}
  @page{size:A4;margin:14mm}@media print{html{background:white}main{max-width:none;margin:0;padding:0}
    section+section{break-before:page}tr,h2,.part-meta{break-inside:avoid}h2,.part-meta{break-after:avoid}a{color:inherit}}
`;

function specSourceLink(source, fileUrl) {
  if (!source?.file) return 'ไม่ระบุแหล่งที่มา';
  const location = String(source.location || '');
  const place = location.replace(/^Page /i, 'หน้า ').replace(/^Row /i, 'แถว ').replace(/^Line /i, 'บรรทัด ');
  const file = source.file;
  const reference = specEscape(file) + (place ? ' · ' + specEscape(place) : '');
  // Downloads refer to the originals by filename, so the sheet can travel with its source files.
  const leaf = file.split(/[\\/]/).pop();
  if (!leaf || leaf === '.' || leaf === '..') return reference;
  let href = './' + encodeURIComponent(leaf);
  if (fileUrl) {
    try {
      const url = new URL(fileUrl(file), document.baseURI);
      if (!['http:', 'https:', 'blob:'].includes(url.protocol) || url.origin !== globalThis.location?.origin) return reference;
      href = url.href;
    } catch { return reference; }
  }
  const page = /^Page ([1-9]\d*)$/.exec(location);
  if (page && /\.pdf$/i.test(file)) href += '#page=' + page[1];
  return '<a target="_blank" rel="noopener" href="' + specEscape(href) + '">' + reference + '</a>';
}

export function thaiSpecificationHtml(report, {approved = false, fileUrl, approvedTranslations = []} = {}) {
  const parts = report.parts.map(part => {
    const revision = String(part.revision || '').trim();
    const name = part.nameTh || (Object.hasOwn(specPartNames, part.name) ? specPartNames[part.name] : part.name);
    const rows = part.requirements.map(req => {
      const knownKind = Object.hasOwn(specLabels, req.kind);
      const specificLabel = thaiRequirementLabel(req);
      const translated = approvedTranslations.find(t => t.partId === part.id && t.requirementId === req.id)?.valueTh;
      const value = thaiRequirementValue(req, translated);
      const unit = thaiRequirementUnit(req.unit);
      const label = specEscape(specificLabel) + (!req.labelTh && (!knownKind || req.kind === 'other') ? '<small>' + specEscape(req.label) + '</small>' : '');
      const changed = req.originalValue != null && req.originalValue !== req.value;
      const changeNote = changed ? '<small>ผู้ซื้อแก้ไขค่าจากเอกสารต้นทาง</small>' : '';
      const originalText = value === req.value && /[a-z]{3,}/.test(value) && !/[ก-๙]/u.test(value)
        ? '<small>ข้อความตามต้นฉบับของผู้ซื้อ</small>' : '';
      return '<tr><th scope="row">' + label + '</th><td>' + specEscape([value, unit].filter(Boolean).join(' ')) +
        originalText + changeNote + '</td><td>' + specSourceLink(req.source, fileUrl) + '</td></tr>';
    }).join('');
    const missing = [];
    if (!part.requirements.some(r => r.kind === 'quantity')) missing.push('จำนวนสั่งผลิต');
    if (!part.requirements.some(r => ['delivery_date','lead_time'].includes(r.kind))) missing.push('กำหนดส่งมอบ');
    return '<section><h2>' + specEscape(name) + '</h2><p class="part-meta">เลขที่แบบ ' + specEscape(part.id) +
      ' · ' + (revision && !/^unspecified$/i.test(revision) ? 'ฉบับแก้ไข ' + specEscape(revision) : 'ไม่ระบุฉบับแก้ไข') +
      '</p><table><thead><tr><th>รายการ</th><th>ข้อกำหนดของผู้ซื้อ</th><th>เอกสารอ้างอิง</th></tr></thead><tbody>' +
      rows + '</tbody></table>' + (missing.length ? '<p class="missing">ข้อมูลที่ผู้ซื้อยังไม่ได้ระบุ · ' + missing.join(' และ ') + '</p>' : '') + '</section>';
  }).join('');
  return '<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>ข้อกำหนดการผลิต · thaiparts</title><style>' + specStyles + '</style></head><body><main><header><strong>thaiparts</strong>' +
    '<h1>ข้อกำหนดการผลิต</h1><p class="status">' + (approved ? 'ข้อกำหนดที่ผู้ซื้ออนุมัติสำหรับขอใบเสนอราคา' : 'ฉบับร่างสำหรับผู้ซื้อตรวจสอบ') +
    '</p></header>' + parts + '</main></body></html>';
}

export function openThaiSpecification(report, options = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'pr-spec-dialog';
  dialog.setAttribute('aria-label', 'Thai manufacturing specification');
  const toolbar = document.createElement('div');
  toolbar.className = 'pr-spec-tools';
  const title = document.createElement('strong');
  title.textContent = 'Thai manufacturing specification';
  const frame = document.createElement('iframe');
  frame.title = 'Thai specification document';
  frame.srcdoc = thaiSpecificationHtml(report, options);
  const download = document.createElement('a');
  download.textContent = 'Download HTML';
  const saved = new Blob([thaiSpecificationHtml(report, {...options, fileUrl:undefined})], {type:'text/html;charset=utf-8'});
  const url = URL.createObjectURL(saved);
  download.href = url;
  download.download = 'thaiparts-' + (options.approved ? 'approved' : 'draft') + '-specification-th.html';
  const print = document.createElement('button');
  print.type = 'button'; print.textContent = 'Print / Save PDF'; print.disabled = true;
  frame.addEventListener('load', () => { print.disabled = false; });
  print.onclick = () => { frame.contentWindow.focus(); frame.contentWindow.print(); };
  const close = document.createElement('button');
  close.type = 'button'; close.textContent = 'Close'; close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => { URL.revokeObjectURL(url); dialog.remove(); }, {once:true});
  toolbar.append(title, download, print, close);
  dialog.append(toolbar, frame); document.body.append(dialog); dialog.showModal();
}
