import {technicalRelevance} from '../public/relevance.js';

// These comparisons describe the scope of published machine envelopes. A
// dimension in range is evidence for that dimension, never an order commitment.
const englishNumber = new Intl.NumberFormat('en-GB', {maximumFractionDigits: 6});
const fmt = n => englishNumber.format(n);
const clean = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();
const unique = values => [...new Set(values)];

const operations = [
  ['bending', /\b(bend(?:ing|s)?|press[ -]?brak(?:e|ing)|fold(?:ing|ed)?)\b/i],
  ['laser cutting', /\blaser[ -]?(?:cut(?:ting)?|profil(?:e|ing))\b/i],
  ['sheet cutting', /\b(?:sheet|blank) (?:cutting|profiling)\b/i],
  ['plasma cutting', /\bplasma[ -]?cut(?:ting)?\b/i],
  ['waterjet cutting', /\bwater[ -]?jet(?: cutting)?\b/i],
  ['CNC turning', /\b(?:cnc\s+(?:(?:swiss|automatic|precision)[ -])*(?:turn(?:ing|ed)|lathes?)|swiss[ -]?(?:type[ -]?)?(?:cnc\s+)?turning)\b/i],
  ['turning', /\b(?:turning|turned|turn(?=\s+(?:the|a|an)\b)|lathes?)\b/i],
  ['CNC milling', /\b(?:cnc(?:\s+\d[ -]axis)?\s+mill(?:s|ing)?|\d[ -]axis (?:cnc )?mill(?:s|ing)?|machining cent(?:er|re)s?)\b/i],
  ['milling', /\b(?:milling|milled|mill(?=\s+(?:the|a|an)\b))\b/i],
  ['boring', /\bboring\b/i],
  ['reaming', /\bream(?:ing|ed)\b/i],
  ['drilling', /\bdrill(?:ing|ed)?\b/i],
  ['tapping', /\btapp(?:ing|ed)\b/i],
  ['deburring', /\bde[- ]?burr(?:ing|ed)?\b/i],
  ['honing', /\bhon(?:ing|ed)\b/i],
  ['machining', /\bmachining\b/i],
  ['surface grinding', /\bsurface[ -]grind(?:ing)?\b/i],
  ['cylindrical grinding', /\bcylindrical[ -]grind(?:ing)?\b/i],
  ['centerless grinding', /\bcent(?:er|re)less[ -]grind(?:ing)?\b/i],
  ['grinding', /\b(?:grind(?:ing)?|ground)\b/i],
  ['gear hobbing', /\b(?:gear[ -])?hobbing\b/i],
  ['gear cutting', /\bgear[ -]cut(?:ting)?\b/i],
  ['rack cutting', /\brack[ -]cut(?:ting)?\b/i],
  ['ring gear manufacturing', /\bring gear manufactur(?:ing|e)\b/i],
  ['spur gear manufacturing', /\bspur gear manufactur(?:ing|e)\b/i],
  ['helical gear manufacturing', /\bhelical gear manufactur(?:ing|e)\b/i],
  ['wire EDM', /\bwire[ -](?:edm|electrical[ -]discharge machining)\b/i],
  ['EDM', /\b(?:edm|electrical[ -]discharge machining)\b/i],
  ['high-pressure die casting', /\b(?:high[ -]pressure die cast(?:ing)?|hpdc)\b/i],
  ['die casting', /\bdie[ -]cast(?:ing)?\b/i],
  ['sand casting', /\bsand[ -]cast(?:ing)?\b/i],
  ['gravity casting', /\bgravity[ -]cast(?:ing)?\b/i],
  ['metal casting', /\b(?:casting|cast|foundry)\b/i],
  ['injection moulding', /\binjection[ -]?mou?ld(?:ing|ed)?\b/i],
  ['powder coating', /\bpowder[ -]?coat(?:ing|ed)?\b/i],
  ['coating', /\bcoat(?:ing|ed)?\b/i],
  ['welding', /\bweld(?:ing|ed)?\b/i],
  ['stamping', /\bstamp(?:ing|ed)?\b/i],
  ['rolling', /\brolling\b/i],
  ['punching', /\bpunch(?:ing|ed)?\b/i],
  ['painting', /\bpaint(?:ing|ed)?\b/i],
  ['spring manufacturing', /\bspring manufactur(?:ing|e)\b/i],
  ['wire forming', /\bwire forming\b/i],
  ['rubber moulding', /\brubber mou?lding\b/i],
];

const specificOperations = {
  'CNC turning':'turning', 'CNC milling':'milling', 'powder coating':'coating',
  'surface grinding':'grinding','cylindrical grinding':'grinding','centerless grinding':'grinding','wire EDM':'EDM',
  'gear hobbing':'gear cutting','high-pressure die casting':'die casting','die casting':'metal casting',
  'sand casting':'metal casting','gravity casting':'metal casting'
};
function processNames(text) {
  const found = operations.map(([name, pattern]) => ({name, at: String(text).search(pattern)}))
    .filter(hit => hit.at >= 0).sort((a,b) => a.at - b.at).map(hit => hit.name);
  const redundant = new Set(found.map(op => specificOperations[op]));
  if (found.some(op => ['turning','CNC turning','milling','CNC milling','EDM'].includes(op))) redundant.add('machining');
  return found.filter(op => !redundant.has(op));
}

function reportOperations(descriptions) {
  const listed = unique(descriptions.flatMap(processNames));
  const redundant = new Set(listed.map(op => specificOperations[op]));
  return listed.filter(op => !redundant.has(op));
}

function doesOperation(claim, op) {
  const published = claim.processes.flatMap(processNames);
  if (op === 'sheet cutting') return published.some(p => ['sheet cutting','laser cutting','waterjet cutting','plasma cutting'].includes(p));
  if (op === 'machining') return published.some(p => ['machining','CNC turning','turning','CNC milling','milling','EDM','wire EDM'].includes(p));
  return published.some(p => p === op || specificOperations[p] === op || specificOperations[specificOperations[p]] === op);
}

function family(value) {
  const s = clean(value);
  if (/stainless|sus\s*\d|\b(?:aisi|ss)\s*(?:30[34]|316)/.test(s)) return 'stainless steel';
  if (/acrylic|\bpmma\b/.test(s)) return 'acrylic';
  if (/alumin[iu]+m|aluminium|\b(?:606[13]|7075)\b/.test(s)) return 'aluminium';
  if (/steel|\bss400\b/.test(s)) return 'steel';
  if (/\b(?:polycarbonate|pc)\b/.test(s)) return 'polycarbonate';
  for (const term of ['brass','copper','nylon','POM','PVC','ABS','TPU','TPE','LSR','S45C','SCM440','FC','FCD']) {
    if (s === clean(term) || s.startsWith(clean(term) + ' ')) return clean(term);
  }
  return s;
}

function mm(requirement) {
  const input = clean(requirement?.value);
  const match = input.match(/^((?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)\s*(mm|cm|m|in(?:ch(?:es)?)?|")?$/);
  if (!match) return null;
  const unit = clean(match[2] || requirement.unit);
  const factor = {mm:1, millimetres:1, millimeters:1, cm:10, m:1000, in:25.4, inch:25.4, inches:25.4, '"':25.4}[unit];
  const n = Number(match[1].replace(/,/g,'')) * factor;
  return Number.isFinite(n) && n > 0 ? n : null;
}

function scopeFor(part) {
  const get = kind => part.requirements.find(r => r.kind === kind);
  const requiredOps = reportOperations(part.requirements.filter(r => r.kind === 'process').map(r => r.value));
  if (get('bend_length') && !requiredOps.includes('bending')) requiredOps.push('bending');
  const suggestedOps = reportOperations(part.techniques || []);
  const mat = get('material')?.value || '';
  const geometryOps = [];
  if (part.requirements.some(r => r.kind === 'runout' || (r.kind === 'diameter' && /outer|outside|journal|shaft/i.test(r.label)))) geometryOps.push('turning');
  if (part.requirements.some(r => /slot|keyway|parallel faces|pocket/i.test(r.label))) geometryOps.push('milling');
  if (part.requirements.some(r => ['fit','thread','hole_pattern'].includes(r.kind))) geometryOps.push('machining');
  return {get, requiredOps, suggestedOps, geometryOps, mat, family: family(mat)};
}

function allowedMaterial(claim, scope) {
  return !scope.family || !claim.materials.length || claim.materials.some(m => family(m) === scope.family);
}

function opClaims(supplier, scope, op) {
  return supplier.claims.filter(c => doesOperation(c, op) && allowedMaterial(c, scope));
}

const dimensionalChecks = new Set(['fit','runout','geometry_tolerance','roughness','thread']);
const inspectionPatterns = {
  fit:/cmm|coordinate measur|dimension(?:al)? inspection|bore gaug|micromet/i,
  geometry_tolerance:/cmm|coordinate measur|geometric inspection/i,
  runout:/run[ -]?out|roundness measur|roundness test|form measur/i,
  roughness:/profilomet|roughness measur|roughness test|surface finish measur/i,
  thread:/thread gaug/i
};
function inspectionClaims(supplier, kind) {
  const pattern = inspectionPatterns[kind];
  return pattern ? supplier.claims.filter(c => c.processes.some(op => pattern.test(op))) : [];
}
function requestedMaterialListed(listed, requested) {
  if (clean(listed) === clean(requested)) return true;
  if (family(requested) !== 'aluminium' || family(listed) !== 'aluminium') return false;
  if (/^(?:aluminium|aluminum)(?: alloy)?$/i.test(requested.trim())) return true;
  const grade = value => clean(value).match(/\b[12756]\d{3}(?:[ -]?(?:t\d+[a-z]?|h\d+|o))?\b/)?.[0].replace(/[ -]/g,'');
  const target = grade(requested);
  return Boolean(target && target === grade(listed));
}

const limitNames = {
  max_bend_length_mm:'maximum bend length', max_sheet_length_mm:'cutting table length',
  max_sheet_width_mm:'cutting table width', max_part_length_mm:'maximum part length',
  min_thickness_mm:'minimum thickness', max_thickness_mm:'maximum thickness',
  min_shaft_diameter_mm:'minimum shaft diameter', max_shaft_diameter_mm:'maximum shaft diameter',
  max_shaft_length_mm:'maximum shaft length', max_bar_diameter_mm:'maximum bar diameter',
  max_turning_diameter_mm:'maximum turning diameter', max_turning_length_mm:'maximum turning length',
  min_gear_module_mm:'minimum gear module', max_gear_module_mm:'maximum gear module'
};

function cite(supplier, claims) {
  if (!claims.length) return [{label:supplier.name + ' · ' + supplier.source_type, url:supplier.source_url}];
  return unique(claims).map(c => {
    const description = [c.processes.join(', '), c.materials.join(', '),
      Object.entries(c.limits).map(([k,v]) => (limitNames[k] || k) + ' ' + fmt(v) + ' mm').join(', ')
    ].filter(Boolean).join(' · ');
    return {label:description + (c.note ? '. ' + c.note : ''), url:c.source_url || supplier.source_url};
  });
}

const display = r => [r.value,r.unit].filter(Boolean).join(' ');
const thaiLabels = {
  sets:'จำนวนชุด', units_per_set:'จำนวนชิ้นต่อชุด', quantity:'จำนวนชิ้นที่ต้องการ', material:'วัสดุ',
  thickness:'ความหนา', bend_length:'ความยาวแนวพับแต่ละแนว', bend_count:'จำนวนแนวพับ', bend_angle:'มุมพับ',
  section_width:'ความกว้างภายนอกของหน้าตัด', section_height:'ความสูงภายนอกของหน้าตัด', section:'หน้าตัด',
  length:'ความยาว', width:'ความกว้าง', process:'กระบวนการผลิต', finish:'การเก็บผิวและขอบ',
  tolerance:'ค่าความคลาดเคลื่อน', delivery_city:'สถานที่จัดส่ง', delivery_date:'กำหนดส่งที่ต้องการ',
  commercial:'รายละเอียดใบเสนอราคา', assembly:'การประกอบ', substitution:'การเปลี่ยนวัสดุ',
  inspection:'การตรวจสอบ', radius:'รัศมี',
  fit:'พิกัดสวม', runout:'ค่าความเบี่ยงเบนจากการหมุน', geometry_tolerance:'ความคลาดเคลื่อนทางเรขาคณิต',
  roughness:'ความหยาบผิว', diameter:'เส้นผ่านศูนย์กลาง', height:'ความสูง', feature:'รายละเอียดชิ้นงาน',
  hole_pattern:'รูปแบบรู', thread:'เกลียว'
};
const thaiValues = {
  'aluminium':'อะลูมิเนียม', 'aluminum':'อะลูมิเนียม',
  'deburr all sharp or hard-to-chamfer edges':'ลบคมขอบที่คมหรือทำมุมลบคมได้ยากทุกจุด',
  'sus304 stainless steel':'สเตนเลส SUS304', 'clear acrylic':'อะคริลิกใส',
  'deburr all edges':'ลบคมทุกขอบ', 'bending':'พับขึ้นรูป', 'laser cutting':'ตัดด้วยเลเซอร์',
  'supplier to propose':'ขอให้ผู้ผลิตเสนอ', 'bangkok':'กรุงเทพฯ',
  'buyer will assemble. either line may be quoted individually.':'ผู้ซื้อเป็นผู้ประกอบขั้นสุดท้าย สามารถเสนอราคาแยกแต่ละรายการได้',
  'identify any proposed substitution before quoting.':'โปรดระบุวัสดุทดแทนที่เสนอก่อนออกใบเสนอราคา',
  'earliest delivery, unit price, setup fees, currency, freight, tax basis and quote validity.':'โปรดระบุวันที่ส่งมอบได้เร็วที่สุด ราคาต่อชิ้น ค่าเตรียมงาน สกุลเงิน ค่าขนส่ง ฐานภาษี และระยะเวลายืนราคา'
};
const thaiUnits = {
  sets:'ชุด', set:'ชุด', pcs:'ชิ้น', pieces:'ชิ้น', 'pcs/set':'ชิ้น/ชุด', 'pieces/set':'ชิ้น/ชุด',
  bends:'แนว', deg:'°', degrees:'°'
};
function displayTh(r) {
  const value = (r.originalValue == null ? r.valueTh : '') || thaiValues[clean(r.value)] || r.value;
  return [value,thaiUnits[clean(r.unit)] || r.unit].filter(Boolean).join(' ');
}
function labelTh(r) {
  return r.labelTh || thaiLabels[r.kind] || r.label;
}

function confirmQuestion(r) {
  const en = display(r), th = displayTh(r);
  switch (r.kind) {
    case 'fit': return ['Can you achieve ' + r.label + ' (' + en + ') and describe the gauge or measurement you would use?', 'ผลิต' + labelTh(r) + ' (' + th + ') ตามพิกัดได้หรือไม่ และจะใช้เกจหรือวิธีใดตรวจวัด'];
    case 'runout': return ['How would you set up the specified datum and verify ' + r.label + ' (' + en + ') on the finished part?', 'จะตั้งชิ้นงานตามดาตัมที่ระบุและตรวจสอบ' + labelTh(r) + ' (' + th + ') บนชิ้นงานสำเร็จอย่างไร'];
    case 'geometry_tolerance': return ['How would you fixture and measure ' + r.label + ' (' + en + ') on this geometry?', 'จะจับยึดและตรวจวัด' + labelTh(r) + ' (' + th + ') บนชิ้นงานนี้อย่างไร'];
    case 'roughness': return ['Which finishing and measurement methods would you use for ' + r.label + ' (' + en + ')?', 'สำหรับ' + labelTh(r) + ' (' + th + ') จะใช้วิธีเก็บผิวและตรวจวัดแบบใด'];
    case 'thread': return ['Can you produce and gauge ' + r.label + ' (' + en + ')?', 'สามารถทำและใช้เกจตรวจสอบ' + labelTh(r) + ' (' + th + ') ได้หรือไม่'];
    case 'material': return [`Can you source and process ${en} for this order? Please identify any proposed substitution.`, `สามารถจัดหาและผลิตชิ้นงานด้วย${th}ได้หรือไม่ หากเสนอวัสดุทดแทน โปรดระบุให้ผู้ซื้อพิจารณา`];
    case 'bend_length': return [`What is your usable in-house bend length for this part? Can you bend the full ${en}?`,`เครื่องพับภายในโรงงานรองรับแนวพับยาวสูงสุดเท่าใดสำหรับชิ้นงานนี้ และพับได้ตลอดความยาว ${th} หรือไม่`];
    case 'thickness': return [`Can your equipment handle ${en} at the specified material and geometry?`,`เครื่องจักรของท่านสามารถผลิตชิ้นงานความหนา ${th} ตามวัสดุและรูปทรงที่ระบุได้หรือไม่`];
    case 'finish': return [`Can you achieve the required finish (${en})?`,`สามารถเก็บผิวและขอบตามข้อกำหนด “${th}” ได้หรือไม่`];
    case 'radius': return [`Which internal bend radius and tooling do you propose for this channel? Requested: ${en}.`,`โปรดเสนอรัศมีพับด้านในและเครื่องมือที่ใช้สำหรับหน้าตัดนี้ ตามข้อกำหนด “${th}”`];
    case 'tolerance': return [`Can you hold the drawing tolerance of ${en} across the finished part?`,`สามารถรักษาค่าความคลาดเคลื่อน ${th} ตลอดชิ้นงานสำเร็จได้หรือไม่`];
    case 'delivery_date': return [`Is the requested date ${en} achievable? What is the earliest date you can commit to?`,`สามารถส่งทันกำหนด ${th} หรือไม่ โปรดยืนยันวันที่ส่งมอบได้เร็วที่สุด`];
    case 'delivery_city': return [`Can you deliver to ${en}, and what will freight cost?`,`สามารถจัดส่งถึง${th}ได้หรือไม่ และค่าขนส่งเท่าใด`];
    case 'quantity': return [`Can you accept a lot of ${en}?`,`สามารถรับผลิตจำนวน ${th} ได้หรือไม่`];
    case 'commercial': return ['Please quote unit price, currency, setup or tooling, freight, tax basis and validity separately.','โปรดระบุราคาต่อชิ้น สกุลเงิน ค่าเตรียมงานหรือแม่พิมพ์ ค่าขนส่ง ฐานภาษี และระยะเวลายืนราคาแยกกัน'];
    default: return [`Can you meet “${r.label}: ${en}” for this order?`,`สามารถทำตามข้อกำหนด “${labelTh(r)}: ${th}” สำหรับงานนี้ได้หรือไม่`];
  }
}

const askReasons = {
  fit:'A published machining service does not establish the dimensional fit on this particular feature.',
  runout:'The supplier needs to confirm its datum setup, process capability and measurement method for this runout.',
  geometry_tolerance:'The published profile does not establish a setup or inspection result for this geometric tolerance.',
  roughness:'The workshop needs to confirm the finish achievable on the indicated surface and how it would measure it.',
  thread:'The supplier needs to confirm thread tooling, access and gauging for this feature.',
  bend_count:'The published equipment list does not verify the sequence or tooling for this bend pattern.',
  bend_angle:'The published equipment list does not establish this angle on the specified section.',
  section_width:'Tooling access and clearance for this section width require a drawing review.',
  section_height:'Tooling access and clearance for this flange height require a drawing review.',
  radius:'The supplier needs to propose a radius and tooling for the specified channel.',
  finish:'The supplier has not confirmed edge preparation or finish for this drawing.',
  tolerance:'A machine envelope alone does not establish the finished tolerance.',
  inspection:'The requested inspection or certification needs supplier evidence.',
  quantity:'Capacity and acceptance of this batch require a current reply.',
  units_per_set:'The supplier needs to quote the requested number of pieces per set.',
  sets:'Batch capacity for this set count is unconfirmed.',
  delivery_date:'The target is a buyer request. A delivery commitment requires a dated supplier reply.',
  delivery_city:'Freight and delivery terms for this destination are unconfirmed.',
  commercial:'Unit price, fees, freight, tax basis and quote validity require a supplier quote.',
  assembly:'The scope of supply and any assembly work need acknowledgement.',
  substitution:'Any proposed substitution requires buyer approval.'
};

// Prototype screening assumptions, in mm. These describe nominal features only.
function routineMachining(r, scope, supplier) {
  const ops = scope.requiredOps.length ? scope.requiredOps : [...scope.suggestedOps, ...scope.geometryOps];
  const routes = ops.filter(op => ['turning','CNC turning','milling','CNC milling'].includes(op));
  const description = clean(r.label + ' ' + r.value);
  const od = r.kind === 'diameter' && !/bore|inner|internal|hole|pitch|thread|tool|radius/.test(description);
  const edge = ['finish','feature','other'].includes(r.kind) && /chamfer|deburr|edge break|break.*edges/.test(description);
  if (!routes.length || (!edge && !od && !['length','height','width'].includes(r.kind))) return null;
  if (scope.requiredOps.some(op => !['turning','CNC turning','milling','CNC milling','machining','drilling','deburring'].includes(op))) return null;
  const restricted = /[±+\/]|\b(?:tolerance|fit|runout|roughness|blind|depth|bore|slot|pitch|thread|internal|precision|polish|coating|perpendicularity|concentricity)\b|\b[a-z]{1,2}\d{1,2}\b/i;
  if (restricted.test(description)) return null;
  const eligible = routes.filter(op => (!od || op.toLowerCase().includes('turning')) && (r.kind!=='width' || op.toLowerCase().includes('milling')));
  const claims = unique(eligible.flatMap(op=>opClaims(supplier,scope,op)));
  if (!claims.length) return null;
  if (edge) {
    const v=clean(r.value);
    const plain=/^(?:deburr(?:ing)?(?: all)?(?: sharp)?(?: or hard-to-chamfer)? edges|break(?: all)? sharp edges|edge break|chamfer(?: all)?(?: sharp)? edges)$/.test(v);
    const chamfer=/^(?:c|chamfer\s*)?(\d*\.?\d+)\s*(?:mm)?\s*(?:(?:x|×)\s*45\s*(?:°|deg(?:rees)?))?$/.exec(v);
    if (!plain && !(chamfer && Number(chamfer[1])>0 && Number(chamfer[1])<=2 && (!r.unit || clean(r.unit)==='mm'))) return null;
  } else {
    const size=mm({...r,value:String(r.value).replace(/^[Ø⌀]\s*/iu,'')});
    if (size===null || size>50) return null;
    // An OD or axial length must not bypass a cited constraint for the same operation.
    const turn=claims.filter(c=>doesOperation(c,'turning'));
    const sameAxis=od ? ['min_shaft_diameter_mm','max_shaft_diameter_mm','max_turning_diameter_mm','max_bar_diameter_mm']
      : ['max_shaft_length_mm','max_turning_length_mm','max_part_length_mm'];
    if(turn.some(c=>sameAxis.some(key=>Number.isFinite(c.limits[key]) && (key.startsWith('min_')?size<c.limits[key]:size>c.limits[key]))))return null;
  }
  return {requirementId:r.id,status:'likely',reason:'Routine for the machining process listed by this workshop. This is a prototype assumption for the nominal feature. Tolerances and inspection are assessed separately.',evidence:cite(supplier,claims),questionEn:'',questionTh:''};
}

function inspectRequirement(r, scope, supplier) {
  const result = (status,reason,claims=[],questions=confirmQuestion(r)) => ({
    requirementId:r.id,status,reason,evidence:cite(supplier,claims),
    questionEn:status === 'supported' ? '' : questions[0],questionTh:status === 'supported' ? '' : questions[1]
  });
  if (r.kind === 'bend_length') {
    const bend = opClaims(supplier, scope, 'bending');
    const numeric = bend.filter(c => Number.isFinite(c.limits.max_bend_length_mm));
    const requested = mm(r);
    if (requested !== null && numeric.length) {
      const best = numeric.reduce((a,b) => a.limits.max_bend_length_mm >= b.limits.max_bend_length_mm ? a : b);
      const ceiling = best.limits.max_bend_length_mm;
      return requested <= ceiling ?
        result('supported',`The ${fmt(requested)} mm bend is within the published ${fmt(ceiling)} mm press-brake length. Grade, tooling and geometry still require confirmation.`,[best]) :
        result('outside',`The ${fmt(requested)} mm bend exceeds the published ${fmt(ceiling)} mm in-house limit by ${fmt(requested-ceiling)} mm.`,[best],
          [`Your published press brake covers ${fmt(ceiling)} mm. Can you propose a separately identified alternative route for the ${fmt(requested)} mm bend?`,`เครื่องพับที่ระบุรองรับ ${fmt(ceiling)} mm สำหรับแนวพับยาว ${fmt(requested)} mm มีแนวทางผลิตอื่นให้ผู้ซื้อพิจารณาแยกต่างหากหรือไม่`]);
    }
    const table = supplier.claims.find(c => doesOperation(c,'laser cutting') && Number.isFinite(c.limits.max_sheet_length_mm));
    if (bend.length && table) return result('ask',`Bending is listed. The ${fmt(table.limits.max_sheet_length_mm)} mm dimension belongs to the laser-cutting table. Ask for the usable bend length.`,[...bend,table]);
    return result('ask',bend.length ? 'Bending is listed. The usable bend length for this material and geometry needs confirmation.' : 'The profile provides no compatible published bend length.',bend);
  }
  if (r.kind === 'thickness') {
    const requested = mm(r);
    // Check every required operation separately. A cutting thickness cannot
    // clear a bending thickness, even within the same supplier profile.
    const checked = scope.requiredOps.map(op => {
      const claims = opClaims(supplier, scope, op);
      const scoped = claims.filter(c => c.materials.some(m => family(m) === scope.family) &&
        Number.isFinite(c.limits.max_thickness_mm));
      const covering = scoped.find(c => requested >= (c.limits.min_thickness_mm ?? 0) && requested <= c.limits.max_thickness_mm);
      return {op,claims,scoped,covering};
    });
    if (requested !== null) {
      const outside = checked.find(op => op.scoped.length && !op.covering);
      if (outside) {
        const ranges = outside.scoped.map(c => thicknessRange(c.limits)).join(' or ');
        return result('outside',`The ${fmt(requested)} mm thickness is outside the published ${scope.family} ${outside.op} range (${ranges}).`,outside.scoped);
      }
      if (checked.length && checked.every(op => op.covering)) {
        const details = checked.map(({op,covering}) => `${op} ${thicknessRange(covering.limits)}`).join(', ');
        return result('supported',`The ${fmt(requested)} mm sheet is within the published ${scope.family} range for ${details}.`,checked.map(op => op.covering));
      }
    }
    const missing = checked.filter(op => !op.covering).map(op => op.op);
    return result('ask',`The profile does not establish a compatible thickness range for ${missing.join(' and ') || 'the specified operation'} in ${scope.mat || 'the requested material'}.`,checked.flatMap(op => op.claims));
  }
  if (r.kind === 'process') {
    const asked = processNames(r.value);
    const claims = asked.flatMap(op => opClaims(supplier,scope,op));
    if (asked.length && asked.every(op => opClaims(supplier,scope,op).length)) {
      return result('supported',`The supplier lists ${asked.join(' and ')}. The listed service establishes an operation, subject to the part-specific checks.`,claims);
    }
    return result('ask','The profile does not establish every requested operation at a compatible material scope.',claims);
  }
  if (r.kind === 'material') {
    const same = supplier.claims.filter(c => c.materials.some(m => family(m) === scope.family));
    const routes = scope.requiredOps.length ? scope.requiredOps : scope.suggestedOps.slice(0,1);
    const exact = same.filter(c => c.materials.some(m => requestedMaterialListed(m,r.value)));
    if (routes.length && routes.every(op => exact.some(c => doesOperation(c,op)))) {
      const relevant = exact.filter(c => routes.some(op => doesOperation(c,op)));
      const bareAluminium = /^(?:aluminium|aluminum)(?: alloy)?$/i.test(r.value.trim());
      const caveat = bareAluminium ? 'The drawing leaves alloy and temper open. The buyer needs to specify them before stock is confirmed.' : 'Stock for this order needs confirmation.';
      return result('supported',`The supplier lists ${r.value} for ${routes.join(' and ')}. ${caveat}`,relevant);
    }
    if (same.length) return result('ask',`The profile lists ${unique(same.flatMap(c => c.materials.filter(m => family(m) === scope.family))).join(', ')}. Confirm ${r.value} for this operation and batch.`,same);
    return result('ask',`Use of ${r.value} for this job is unconfirmed.`,[]);
  }
  if (dimensionalChecks.has(r.kind)) {
    const checks = inspectionClaims(supplier,r.kind);
    const reason = checks.length
      ? 'The profile lists ' + unique(checks.flatMap(c => c.processes)).join(', ') + '. ' + askReasons[r.kind]
      : askReasons[r.kind];
    return result('ask',reason,checks);
  }
  const machiningRoute = scope.requiredOps.length ? scope.requiredOps : scope.suggestedOps.slice(0,1);
  if (r.kind === 'diameter' && /outside|outer|^diameter$|^od$/i.test(r.label.trim()) &&
      machiningRoute.some(op => op === 'CNC turning' || op === 'turning')) {
    const diameter = mm(r);
    const turners = opClaims(supplier,scope,'turning');
    const capacities = turners.map(c => c.limits.max_bar_diameter_mm).filter(Number.isFinite);
    const max = Math.max(...capacities);
    if (diameter !== null && capacities.length && diameter > max) {
      const reason = `The ${fmt(diameter)} mm finished outside diameter exceeds the cited machine’s ${fmt(max)} mm bar feed. Confirm another machine and stock size for this part.`;
      return {...result('ask',reason,turners,
        [`Which lathe and stock size would accommodate the ${fmt(diameter)} mm finished diameter beyond the ${fmt(max)} mm bar feed?`,
         `ขนาดภายนอกสำเร็จ ${fmt(diameter)} mm เกินขนาดป้อนแท่ง ${fmt(max)} mm ของเครื่องที่ระบุ จะใช้เครื่องกลึงใดและแท่งวัตถุดิบขนาดเท่าใด`]),
        reasonCode:'bar_feed_review',machineLimit:{valueMm:max,requestedMm:diameter,process:'bar-fed turning'}};
    }
  }
  if ((r.kind === 'length' || r.kind === 'width') && scope.requiredOps.includes('laser cutting')) {
    // The blank can rotate on the bed. Compare both axes together, and use a
    // generic bed only when the same process is documented for this material.
    const cutting = opClaims(supplier,scope,'laser cutting');
    const knownMaterial = cutting.some(c => c.materials.some(m => family(m) === scope.family));
    const beds = cutting.filter(c => Number.isFinite(c.limits.max_sheet_length_mm) && Number.isFinite(c.limits.max_sheet_width_mm));
    const length = mm(scope.get('length')), width = mm(scope.get('width'));
    if (knownMaterial && beds.length && length !== null && width !== null) {
      const [long,short] = [length,width].sort((a,b) => b-a);
      const fits = beds.find(({limits:l}) => long <= Math.max(l.max_sheet_length_mm,l.max_sheet_width_mm) && short <= Math.min(l.max_sheet_length_mm,l.max_sheet_width_mm));
      return result(fits ? 'supported' : 'outside',`The ${fmt(length)} × ${fmt(width)} mm profile ${fits ? 'fits within' : 'exceeds'} the published laser bed envelope, allowing 90° rotation.`,fits ? [fits] : beds);
    }
  }
  if (r.kind === 'length' && scope.requiredOps.some(op => op.endsWith('coating'))) {
    const coating = opClaims(supplier,scope,'coating').filter(c => Number.isFinite(c.limits.max_part_length_mm));
    const requested = mm(r);
    if (coating.length && requested !== null) {
      const max = Math.max(...coating.map(c => c.limits.max_part_length_mm));
      return result(requested <= max ? 'supported' : 'outside',`Requested coating length ${fmt(requested)} mm. Published coating-line limit ${fmt(max)} mm.`,coating);
    }
  }
  if (r.kind === 'other' && /^(drawing (no\.?|number|id)|part (no\.?|number|id)|revision|drawing revision)$/i.test(r.label.trim())) {
    return {requirementId:r.id,status:'reference',reason:'Included on the drawing for identification.',evidence:[],questionEn:'',questionTh:''};
  }
  const routine = routineMachining(r,scope,supplier);
  if (routine) return routine;
  return result('ask',askReasons[r.kind] || 'The available profile provides no order-specific evidence for this requirement.');
}

function thicknessRange(limits) {
  return Number.isFinite(limits.min_thickness_mm)
    ? fmt(limits.min_thickness_mm) + '–' + fmt(limits.max_thickness_mm) + ' mm'
    : 'up to ' + fmt(limits.max_thickness_mm) + ' mm';
}

function draftEnquiry(part, scope, supplier, findings) {
  const en = [], th = [], used = new Set();
  const get = scope.get;
  const revisionKnown = part.revision && !/unspecified|unknown|not stated/i.test(part.revision);
  const reference = revisionKnown ? `${part.id} Rev ${part.revision}` : part.id;
  function add(english,thai) { en.push(english); th.push(thai); }
  function take(...kinds) { for (const kind of kinds) used.add(get(kind)?.id); }
  function paired(a,b) {
    return a.unit === b.unit ? `${a.value} × ${display(b)}` : `${display(a)} × ${display(b)}`;
  }

  const quantity = get('quantity'), mat = get('material'), thickness = get('thickness');
  const unitCount = get('units_per_set'), sets = get('sets');
  let lineEn = `Please quote ${part.name}, ${reference}`, lineTh = `รบกวนเสนอราคา ${part.name} ${reference}`;
  if (quantity) {
    lineEn += ', ' + display(quantity);
    lineTh += ' จำนวน ' + displayTh(quantity);
    take('quantity');
  }
  if (sets && unitCount) {
    lineEn += ` (${unitCount.value} per set × ${display(sets)})`;
    lineTh += ` (${unitCount.value} ชิ้นต่อชุด × ${displayTh(sets)})`;
    take('sets','units_per_set');
  }
  if (mat && thickness) {
    lineEn += `, in ${display(thickness)} ${display(mat)}`;
    lineTh += ` วัสดุ${displayTh(mat)}หนา ${displayTh(thickness)}`;
    take('material','thickness');
  } else if (mat) {
    lineEn += ', in ' + display(mat);
    lineTh += ' วัสดุ' + displayTh(mat);
    take('material');
  }
  add(`Hello ${supplier.name},\n${lineEn}.`, `เรียน ${supplier.name}\n${lineTh}`);

  const bend = get('bend_length'), count = get('bend_count'), angle = get('bend_angle');
  const w = get('section_width'), h = get('section_height');
  const l = get('length'), width = get('width'), process = get('process');
  const tol = get('tolerance'), finish = get('finish'), radius = get('radius');
  const rail = bend && count && angle && w && h && clean(process?.value) === 'bending';
  const cover = l && width && clean(process?.value) === 'laser cutting';
  const geometryEn = [], geometryTh = [];
  if (rail) {
    const angleText = ['deg','degrees','°'].includes(clean(angle.unit)) ? angle.value + '°' : display(angle);
    const parallel = /parallel/i.test(count.label);
    geometryEn.push(`${count.value} ${parallel ? 'parallel ' : ''}${angleText} bends, each ${display(bend)} long. Outer section ${paired(w,h)}.`);
    geometryTh.push(`พับ ${count.value} แนว${parallel ? 'ขนานกัน' : ''} มุม ${angleText} ยาวแนวละ ${displayTh(bend)} ขนาดหน้าตัดภายนอก ${paired(w,h)}`);
    take('bend_count','bend_angle','bend_length','section_width','section_height','process');
  } else if (cover) {
    geometryEn.push(`Laser cut to ${paired(l,width)}.`);
    geometryTh.push(`ตัดด้วยเลเซอร์ให้ได้ขนาด ${paired(l,width)}`);
    take('length','width','process');
  }
  if (finish) {
    geometryEn.push(display(finish).replace(/[.]$/,'') + '.');
    geometryTh.push(displayTh(finish));
    take('finish');
  }
  if (tol) {
    geometryEn.push('Dimensional tolerance ' + display(tol) + '.');
    geometryTh.push('ค่าความคลาดเคลื่อน ' + displayTh(tol));
    take('tolerance');
  }
  if (geometryEn.length) add(geometryEn.join(' '),geometryTh.join(' '));

  const openEn = [], openTh = [];
  if (!revisionKnown) { openEn.push('drawing revision'); openTh.push('ฉบับแก้ไขของแบบ'); }
  if (!quantity) { openEn.push('order quantity'); openTh.push('จำนวนสั่งผลิต'); }
  if (/^(?:aluminium|aluminum)(?: alloy)?$/i.test(scope.mat)) {
    openEn.push('aluminium alloy and temper'); openTh.push('เกรดและสภาพอบชุบของอะลูมิเนียม');
  }
  if (openEn.length) add('Pending buyer confirmation: ' + openEn.join(', ') + '. Please flag any assumptions or minimum order quantity.',
    'รายละเอียดที่ผู้ซื้อจะยืนยันเพิ่มเติม: ' + openTh.join(', ') + ' โปรดแจ้งสมมติฐานหรือจำนวนสั่งผลิตขั้นต่ำ');

  for (const r of part.requirements.filter(r => r.originalValue != null && String(r.originalValue) !== String(r.value))) {
    const old = {...r, value:r.originalValue, unit:r.originalUnit ?? r.unit};
    add(`Amendment to ${reference}: ${r.label} changes from ${display(old)} to ${display(r)}.`,
      `ผู้ซื้อแก้ไข ${reference}: ${labelTh(r)} จาก ${displayTh(old)} เป็น ${displayTh(r)}`);
  }

  const queriesEn = [], queriesTh = [];
  if (rail) {
    const bendState = findings.find(f => f.requirementId === bend.id);
    if (bendState.status !== 'supported') {
      queriesEn.push(bendState.questionEn);
      queriesTh.push(bendState.questionTh);
    }
    if (clean(radius?.value) === 'supplier to propose') {
      queriesEn.push('Can you source this grade and hold the tolerance? Which inside radius and tooling would you use?');
      queriesTh.push('มีวัสดุเกรดนี้และพับได้ตามค่าความคลาดเคลื่อนหรือไม่ ขอทราบรัศมีพับด้านในและเครื่องมือที่จะใช้');
      take('radius');
    } else {
      queriesEn.push('Can you source the material and form this section to the specified tolerance?');
      queriesTh.push('สามารถจัดหาวัสดุและพับหน้าตัดตามค่าความคลาดเคลื่อนที่กำหนดได้หรือไม่');
    }
  } else if (cover) {
    queriesEn.push('Do you have this stock and thickness? What edge finish can you achieve?');
    queriesTh.push('มีวัสดุชนิดนี้ตามความหนาที่ระบุหรือไม่ และสามารถเก็บผิวขอบได้อย่างไร');
  } else {
    const addressed = new Set();
    for (const [i,r] of part.requirements.entries()) {
      const f = findings[i];
      if (f.status !== 'ask' || addressed.has(r.kind)) continue;
      if (dimensionalChecks.has(r.kind) || f.reasonCode === 'bar_feed_review') {
        queriesEn.push(f.questionEn); queriesTh.push(f.questionTh); addressed.add(r.kind);
      }
    }
  }
  for (const f of findings.filter(f => f.status === 'outside' && f.requirementId !== bend?.id)) {
    queriesEn.push(f.questionEn); queriesTh.push(f.questionTh);
  }
  if (queriesEn.length) add(queriesEn.join(' '),queriesTh.join(' '));

  const city = get('delivery_city'), date = get('delivery_date');
  let closingEn = `Can you deliver${city ? ' to ' + display(city) : ''}${date ? ' by ' + display(date) : ''}? Please confirm your earliest date.`;
  let closingTh = `สามารถส่งมอบ${city ? 'ที่' + displayTh(city) : ''}${date ? 'ภายในวันที่ ' + displayTh(date) : ''}ได้หรือไม่ โปรดยืนยันวันที่ส่งได้เร็วที่สุด`;
  if (!city && !date) {
    closingEn = 'Please advise lead time, setup and inspection costs under your stated assumptions.';
    closingTh = 'โปรดระบุระยะเวลาผลิต ค่าเตรียมงาน และค่าตรวจสอบตามสมมติฐานที่ใช้ในการเสนอราคา';
  }
  take('delivery_city','delivery_date');
  if (clean(get('commercial')?.value) === 'earliest delivery, unit price, setup fees, currency, freight, tax basis and quote validity.') {
    closingEn += ' Itemise unit price, currency, setup, freight, tax basis and quote validity.';
    closingTh += ' โปรดแยกราคาต่อชิ้น สกุลเงิน ค่าเตรียมงาน ค่าขนส่ง ฐานภาษี และระยะเวลายืนราคา';
    take('commercial');
  }
  if (clean(get('assembly')?.value) === 'buyer will assemble. either line may be quoted individually.') {
    closingEn += ' We will assemble and accept separate quotes.';
    closingTh += ' ผู้ซื้อประกอบเองและรับใบเสนอราคาแยกรายการ';
    take('assembly');
  }
  if (clean(get('substitution')?.value) === 'identify any proposed substitution before quoting.') {
    closingEn += ' Flag substitutions before quoting.';
    closingTh += ' หากเสนอวัสดุทดแทน โปรดแจ้งก่อนเสนอราคา';
    take('substitution');
  }
  // Preserve additional or modified constraints and repeated requirement kinds.
  const remaining = part.requirements.filter(r => !used.has(r.id));
  if (remaining.length) add(remaining.map(r => r.label + ': ' + display(r)).join('\n'),
    remaining.map(r => labelTh(r) + ': ' + displayTh(r)).join('\n'));
  add(closingEn,closingTh);
  return {enquiryEn:en.join('\n\n'),enquiryTh:th.join('\n\n')};
}

const numericKinds = new Set(['bend_length','thickness','length','width']);

// Rank enquiries on progressively weaker signals without upgrading any requirement finding.
function enquiryFit(scope, supplier, applicable) {
  const signals = [
    [5, applicable, true, 'Confirm the remaining requirements for this part.'],
    [4, scope.suggestedOps, true, 'Confirm whether this proposed route can meet the drawing.'],
    [3, [...scope.requiredOps, ...scope.suggestedOps], false, 'Confirm that the workshop can use the specified material for this operation.'],
    [2, scope.geometryOps, true, 'Ask which operations and inspection setup the workshop would use for the drawn features.'],
  ];
  for (const [tier, ops, scoped, question] of signals) {
    const matches = unique(ops).filter(op => supplier.claims.some(c => doesOperation(c,op) && (!scoped || allowedMaterial(c,scope))));
    if (!matches.length) continue;
    const claims = supplier.claims.filter(c => matches.some(op => doesOperation(c,op)) && (!scoped || allowedMaterial(c,scope)));
    return {tier, breadth:matches.length, reason:'The profile lists ' + matches.join(' and ') + '. ' + question, claims};
  }
  const claims = supplier.claims.filter(c => scope.mat && c.materials.some(m => family(m) === scope.family));
  if (claims.length) return {tier:1,breadth:0,reason:'The profile lists the ' + scope.family + ' material family. Confirm the manufacturing route and exact specification.',claims};
  return {tier:0,breadth:0,reason:'General enquiry only. The published profile does not establish a capability specific to this part.',claims:[]};
}

function evaluate(part,scope,supplier) {
  const findings = part.requirements.map(r => inspectRequirement(r,scope,supplier));
  const conflict = findings.find(f => f.status === 'outside');
  const opList = scope.requiredOps.length ? scope.requiredOps : scope.suggestedOps;
  const applicable = opList.filter(op => opClaims(supplier,scope,op).length);
  const knownFamily = supplier.claims.some(c => c.materials.some(m => family(m) === scope.family));
  const operationFamily = applicable.some(op => opClaims(supplier,scope,op).some(c => c.materials.some(m => family(m) === scope.family)));
  const numericFits = findings.filter((f,i) => f.status === 'supported' && numericKinds.has(part.requirements[i].kind)).length;
  const bends = opClaims(supplier,scope,'bending');
  const bendLengths = bends.map(c => c.limits.max_bend_length_mm).filter(Number.isFinite);
  const tables = supplier.claims.filter(c => doesOperation(c,'laser cutting')).map(c => c.limits.max_sheet_length_mm).filter(Number.isFinite);
  const bendLimitMm = bendLengths.length ? Math.max(...bendLengths) : null;
  const laserTableLengthMm = tables.length ? Math.max(...tables) : null;
  // A folded blank also needs a cutting route. Evidence for that route is a
  // tiebreaker only; it never changes the finding on the bend itself.
  const blankThickness = mm(scope.get('thickness'));
  const documentedBlank = applicable.includes('bending') && blankThickness !== null && supplier.claims.some(c =>
    doesOperation(c,'laser cutting') && c.materials.some(m => family(m) === scope.family) &&
    Number.isFinite(c.limits.max_thickness_mm) && blankThickness <= c.limits.max_thickness_mm &&
    blankThickness >= (c.limits.min_thickness_mm ?? 0)
  );
  const relevant = applicable.length > 0;
  const inferred = !scope.requiredOps.length && scope.suggestedOps.length > 0;
  const primary = opList[0];
  const primaryClaims = primary ? opClaims(supplier,scope,primary) : [];
  const scopedMaterial = primaryClaims.some(c => c.materials.some(m => requestedMaterialListed(m,scope.mat)));
  const routeEvidence = applicable.flatMap(op => opClaims(supplier,scope,op));
  const inspection = part.requirements.some(r => inspectionClaims(supplier,r.kind).length);
  const barConstraint = findings.find(f => f.reasonCode === 'bar_feed_review');
  const requiredProcessesSupported = part.requirements.every((r,i) => r.kind !== 'process' || findings[i].status === 'supported');
  const credible = requiredProcessesSupported && (inferred ? primaryClaims.length > 0
    : relevant && applicable.length === opList.length && (numericFits > 0 || knownFamily || !scope.mat));
  const score = inferred
    ? 100 * Number(credible) + 30 * Number(scopedMaterial) + 6 * applicable.length + 3 * Number(inspection) - 12 * Number(Boolean(barConstraint))
    : 100 * numericFits + 10 * applicable.length + (documentedBlank ? 4 : 0) + (operationFamily ? 2 : 0) + (knownFamily ? 1 : 0);
  const governing = scope.get('bend_length') || scope.get('thickness') || scope.get('process');
  const focal = governing && findings.find(f => f.requirementId === governing.id);
  let summary;
  if (conflict) summary = conflict.reason;
  else if (!relevant) summary = 'The profile provides no compatible evidence for the ' + (inferred ? 'suggested' : 'requested') + ' manufacturing route.';
  else if (inferred) {
    if (primaryClaims.length) {
      const materialText = scopedMaterial ? ' for ' + scope.mat : '';
      const followUps = applicable.slice(1);
      summary = 'The profile lists ' + primary + materialText + ', a possible route for the ' + part.name.toLowerCase() + '.';
      if (followUps.length) summary += ' It also lists ' + followUps.join(' and ') + '.';
      if (barConstraint) summary += ' ' + barConstraint.reason;
      else {
        const feature = part.requirements.find(r => dimensionalChecks.has(r.kind));
        if (feature) summary += ' Confirm ' + feature.label.charAt(0).toLowerCase() + feature.label.slice(1) + ' (' + display(feature) + ') and the inspection method.';
      }
      if (scope.mat && !scopedMaterial) summary += ' Confirm the material for this operation.';
    } else {
      summary = 'The profile lists ' + applicable.join(' and ') + ' for a possible secondary operation. Confirm a route for ' + primary + '.';
    }
  }
  else if (focal) summary = focal.reason;
  else summary = `Published services include ${applicable.join(' and ')}. Send the specific drawing and batch questions for review.`;
  const candidate = {
    supplierId:supplier.supplier_id,name:supplier.name,province:supplier.province,sourceUrl:supplier.source_url,reviewedOn:supplier.reviewed_on,
    relevance:technicalRelevance(part,findings),
    bendLimitMm,laserTableLengthMm,classification:conflict ? 'outside' : relevant ? 'alternative' : 'unlisted',summary,
    summaryEvidence:conflict?.evidence || (inferred && relevant ? cite(supplier,routeEvidence) : (focal?.evidence || cite(supplier,[]))),findings,
    ...draftEnquiry(part,scope,supplier,findings)
  };
  const lead = !credible && !conflict ? enquiryFit(scope,supplier,applicable) : null;
  return {candidate,conflict:Boolean(conflict),relevant,credible,score,lead,
    leadEvidence:lead ? cite(supplier,lead.claims) : []};
}

export function reviewLocal(report,suppliers,onStage) {
  const evaluations = report.parts.map(part => {
    const scope = scopeFor(part);
    const rows = suppliers.map(supplier => evaluate(part,scope,supplier))
      .sort((a,b) => b.score-a.score || a.candidate.supplierId.localeCompare(b.candidate.supplierId));
    return {part, rows};
  });
  onStage?.(3);
  return {parts:evaluations.map(({part, rows}) => {
    const eligible = rows.filter(row => !row.conflict);
    // Keep documented matches first. A missing capability becomes an enquiry,
    // while a published limit violation remains outside the five options.
    const shortlist = eligible.sort((a,b) => Number(b.credible)-Number(a.credible)
      || (b.lead?.tier ?? 0)-(a.lead?.tier ?? 0) || (b.lead?.breadth ?? 0)-(a.lead?.breadth ?? 0)
      || b.score-a.score || a.candidate.supplierId.localeCompare(b.candidate.supplierId)).slice(0,5);
    const selected = new Set(shortlist);
    const others = rows.filter(row => !selected.has(row));
    const position = row => row.conflict ? 0 : row.relevant ? 1 : 2;
    others.sort((a,b) => position(a)-position(b) || b.score-a.score);
    return {
      partId:part.id,candidates:shortlist.map(({candidate,lead,leadEvidence}) => lead
        ? {...candidate,classification:'enquiry',selectionReason:lead.reason,summary:lead.reason,summaryEvidence:leadEvidence}
        : {...candidate,classification:'candidate'}),
      others:others.map(row => row.candidate)
    };
  })};
}
