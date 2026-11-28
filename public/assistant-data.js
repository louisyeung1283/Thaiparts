import {capacityStatus, quoteValidity, todayISO, partScopeKey, scopeStatus} from './quote-data.js';

const help = [
  {id:'processes', words:/\b(?:browse|explore|learn about|view|show me|open|find)\b.*\b(?:(?:manufacturing )?processes|process (?:guide|directory|library))\b|\b(?:process guide|process library)\b/i, text:'Open Processes to browse manufacturing methods and the workshops that publish each capability.', route:'processes', label:'Browse processes'},
  {id:'upload', words:/\b(upload|attach|start a project|add files|file types?|new project)\b/i, text:'Open the upload workspace to add PDF drawings, a CSV parts list, or TXT specifications. You can also type the brief there.', route:'new', label:'Open upload'},
  {id:'document', words:/\b(translate|thai document|thai specification|thai report|translation|download|manufacturing report)\b/i, text:'Open the manufacturing report and choose the Thai specification. Review the materials, dimensions, quantities and drawing references before sharing it.', route:'report', label:'Open manufacturing report'},
  {id:'quotes', words:/\b(quotations?|quotes?|compare prices|commercial terms)\b/i, text:'Open Quotations to enter supplier offers for the same part and compare quantities, currencies, costs and lead times. A missing cost stays open until a supplier confirms it.', route:'quotations', label:'Open quotations'},
  {id:'capacity', words:/\b(capacity|production slot|available|availability|lead time)\b/i, text:'In Quotations, check the date and source of the availability update for the part. A published machine size describes equipment. The workshop needs to confirm the production slot for your quantity and timing.', route:'quotations', label:'Check capacity'},
  {id:'messages', words:/\b(messages?|conversations?|chat|contact|enquir\w*|communicat\w*)\b/i, text:'Open Messages to find your workshop conversations. From a shortlisted workshop, preview its enquiry and choose what to share when starting a new conversation.', route:'conversations', label:'Open messages'},
  {id:'shortlist', words:/\b(match|shortlist|suggest|compare|find suppliers)\b/i, text:'Approve the manufacturing report to see up to five workshops per part. Inspect the evidence on a supplier card for the relevant processes, published limits and questions to ask.', route:'compare', label:'Open shortlist'}
];
const normalize = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9ก-๙]+/gu,' ').trim();
const ignored = new Set('the and you all are has for can does what who they with about make which supplier suppliers manufacturer manufacturers co ltd company limited thailand thai industrial factory precision workshop of in is their do me a an it a'.split(' '));
const genericName = new Set('metal metals metalwork steel stainless aluminium aluminum gear gears engineering industry technology part parts machinery group manufacturing plastics plastic casting design partnership tool works center products'.split(' '));
function terms(value) { return [...new Set(normalize(value).split(' ').filter(t => t.length > 1 && !ignored.has(t)))]; }
function source(s) { return {supplierId:s.supplier_id,label:s.name,url:s.source_url,date:s.reviewed_on}; }
const processTerms = {
  bending:/\b(?:bend(?:s|ing)?|bent|press brake)\b/i, laser:/\blaser\b/i,
  milling:/\b(?:mill(?:s|ing|ed)?|machining cent(?:er|re))\b/i, turning:/\b(?:turn(?:ing|ed)?|lathe)\b/i,
  casting:/\bcast(?:ing)?\b/i, grinding:/\bgrind(?:ing)?\b/i, welding:/\bweld(?:ing)?\b/i,
  coating:/\bcoat(?:ing)?\b/i, hobbing:/\bhob(?:bing)?\b/i, moulding:/\bmou?ld(?:ing)?\b/i,
  stamping:/\bstamp(?:ing)?\b/i, drilling:/\bdrill(?:ing)?\b/i,
  machining:/\b(?:machining|milling|turning|lathe)\b/i
};
function scopeWords(text) {
  const ops = Object.keys(processTerms).filter(key => key!=='machining' && processTerms[key].test(text));
  if (!ops.length && /\b(?:machining|machined|machine)\b/i.test(text)) ops.push('machining');
  const material = /stainless|sus\s*\d/i.test(text) ? /stainless|sus\s*\d/i :
    /alumini?um|6061|7075/i.test(text) ? /alumini?um|6061|7075/i :
    /acrylic|pmma/i.test(text) ? /acrylic|pmma/i :
    /\b(?:brass|copper|steel|nylon|rubber)\b/i.test(text) ? new RegExp('\\b'+text.match(/\b(?:brass|copper|steel|nylon|rubber)\b/i)[0]+'\\b','i') : null;
  return {ops,material,words:terms(text)};
}
function claimScore(claim,{ops,material,words}) {
  const operations=claim.processes.join(' '), materials=claim.materials.join(' ');
  const matches=ops.filter(op=>processTerms[op].test(operations)).length;
  if (ops.length && !matches) return -1;
  if (material && materials && !material.test(materials)) return -1;
  const keywords=terms([operations,materials,claim.note || ''].join(' '));
  return matches*20 + (material?.test(materials)?12:0) + words.filter(w=>keywords.includes(w)).length;
}
export function namedAssistantProfiles(question,suppliers) {
  const words = terms(question);
  const query = ' ' + normalize(question) + ' ';
  const nameTokens=suppliers.map(s=>terms(s.name));
  const distinctive=new Set(words.filter(w=>!genericName.has(w) && nameTokens.filter(n=>n.includes(w)).length===1));
  return suppliers.filter((s,i)=>[s.name,s.supplier_id].some(v=>query.includes(' '+normalize(v)+' ')) ||
    nameTokens[i].some(w=>distinctive.has(w)));
}
export function assistantProfiles(question, suppliers, preferredId) {
  const named=namedAssistantProfiles(question,suppliers);
  if (named.length) return named.slice(0,5);
  const preferred=suppliers.find(s=>s.supplier_id===preferredId);
  if (preferred && !/\b(who can|which (?:suppliers?|shops?|factories|manufacturers?|workshops?))\b/i.test(question)) return [preferred];
  const scope=scopeWords(question);
  const scored=suppliers.map(s=>({s,score:Math.max(0,...s.claims.map(c=>claimScore({...c,note:''},scope)),
    ...terms(s.province).map(w=>scope.words.includes(w)?1:0))}));
  return scored.filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,4).map(r=>r.s);
}
function limitText(limits) {
  return Object.entries(limits || {}).filter(([,v]) => Number.isFinite(v)).map(([key,v]) => {
    const mm = key.endsWith('_mm');
    return key.replace(/_mm$/,'').replaceAll('_',' ') + ' ' + v.toLocaleString('en-US') + (mm ? ' mm' : '');
  }).join(', ');
}

function technicalAnswer(s,question,count) {
  const scope=scopeWords(question);
  const scoped=s.claims.map(c=>({c,score:claimScore(c,scope)}))
    .filter(x=>x.score>=0).sort((a,b)=>b.score-a.score).map(x=>x.c);
  if (scope.ops.includes('bending') && /\blength|long|limit|max|\d|bend\b/i.test(question)) {
    const bend=scoped.find(c=>Number.isFinite(c.limits.max_bend_length_mm));
    if (bend) {
      const max=bend.limits.max_bend_length_mm;
      const requested=question.match(/(\d[\d,]*(?:\.\d+)?)\s*mm\b/i);
      let answer=s.name+' publishes a maximum bend length of '+max.toLocaleString('en-US')+' mm.';
      if (requested) answer+=' The '+requested[0]+' request '+(Number(requested[1].replaceAll(',',''))>max?'exceeds':'is within')+' that machine length.';
      return answer+' Ask the workshop to confirm the material, section and tooling for the part.';
    }
    const table=s.claims.find(c=>c.processes.some(p=>/laser/i.test(p)) && Number.isFinite(c.limits.max_sheet_length_mm));
    if (scoped.some(c=>c.processes.some(p=>/bending/i.test(p)))) {
      const reference=table?' Its '+table.limits.max_sheet_length_mm.toLocaleString('en-US')+' mm length is the laser-cutting table.':'';
      return s.name+' lists bending without a published bend length.'+reference+' Ask for the usable press-brake length on this part.';
    }
  }
  if (scope.ops.length && !scoped.length) return s.name+' has no published claim for that process and material combination. Ask the workshop to confirm its equipment and material range.';
  const bullets=scoped.slice(0,count>1?1:3).map(c=>{
    const limits=limitText(c.limits);
    const materials=c.materials.join(', ');
    const description=c.processes.length ? c.processes.join(', ')+(materials?' for '+materials:'') : 'materials including '+materials;
    return description+(limits?' ('+limits+')':'');
  });
  return s.name+' lists '+(bullets.join('. It also lists ')||s.sector)+'.';
}

export function commercialTopic(question) {
  if (/\b(bend(?:ing)?|mm|table|bar feed|tonnage)\b/i.test(question) && !/\b(price|quote|cost)\b/i.test(question)) return '';
  if (/\b(prices?|costs?|quotes?|quotations?|commercial offers?|how much)\b/i.test(question)) return 'quotations';
  return /\b(available|availability|lead time|capacity|(?:free|production) slots?)\b/i.test(question) ? 'capacity' : '';
}

export function commercialRecords(key,ids,context) {
  const today=todayISO();
  return (context.workspace?.[key]||[]).filter(r=>ids.has(r.supplierId) && (!context.partId||r.partId===context.partId))
    .map(r=>{
      const part=context.report?.parts?.find(p=>p.id===r.partId);
      const currentKey=part && partScopeKey(part);
      const scope=scopeStatus(r,currentKey);
      const needsReconfirmation=Boolean(currentKey && scope!=='current');
      const status=key==='capacity'?capacityStatus(r,today,currentKey).label:
        needsReconfirmation?(scope==='changed'?'Earlier part version · reconfirm quotation':'Part version unknown · reconfirm quotation'):quoteValidity(r,today);
      return {...r,scopeStatus:scope,needsReconfirmation,status};
    });
}
function commercialAnswer(key,profiles,context) {
  const price=key==='quotations';
  const dateKey=price?'quotedOn':'reportedOn';
  const records=commercialRecords(key,new Set(profiles.map(s=>s.supplier_id)),context)
    .sort((a,b)=>String(b[dateKey]).localeCompare(String(a[dateKey])));
  if (!records.length) return 'There is no recorded '+(price?'price':'availability update')+' for this supplier and part. Ask the workshop to confirm quantity, '+(price?'unit price, currency and quote validity.':'available production, earliest completion date and the validity of its update.');
  return records.slice(0,4).map(r=>{
    const name=profiles.find(s=>s.supplier_id===r.supplierId).name;
    const facts=[];
    if (price && r.unitPrice!=null) facts.push('unit price '+r.unitPrice+' '+(r.currency||'(currency unconfirmed)'));
    if (price && r.quantity!=null) facts.push('quantity '+r.quantity);
    if (!price && r.units!=null && r.period) facts.push(r.units+' pieces per '+r.period);
    if (r.leadDays!=null) facts.push(r.leadDays+' calendar days lead time');
    if (r.validUntil) facts.push('valid through '+r.validUntil);
    return name+' · '+r.partId+' · '+(r.source||'Source unconfirmed')+' ('+(r[dateKey]||'date unconfirmed')+'). '+r.status+'. '+facts.join(', ')+'.';
  }).join('\n');
}
export function directoryAnswer(question, suppliers, context = {}) {
  const profiles = assistantProfiles(question, suppliers, context.supplierId);
  const topic = help.find(t => t.words.test(question));
  const route = topic && ((topic.route==='report' && !context.hasReport) || (['compare','quotations','conversations'].includes(topic.route) && !context.hasReview)
    ? (context.hasReport ? {route:'report',label:'Review report'} : {route:'new',label:'Start a project'}) : {route:topic.route,label:topic.label});
  const actions = route ? [route] : [];
  let answer;
  let cited = [];
  const navigation = topic && (['processes','messages'].includes(topic.id) || /\b(how do i|navigate|where do i|where can i|how to|go to|open the|show me the)\b/i.test(question) || !profiles.length);
  if (navigation) {
    const next = topic.route==='conversations'?'open Messages for workshop conversations':'open the shortlist and quotations';
    if (route.route==='new' && topic.route!=='new') answer='Start a project by uploading the drawings or typing a job brief. '+(topic.route==='report'?'Then open the manufacturing report to review it and download the Thai specification.':'Review and approve the manufacturing report to '+next+'.');
    else if (route.route==='report' && topic.route!=='report') answer='Review and approve the manufacturing report to '+next+'.';
    else answer=topic.text;
  }
  else if (profiles.length) {
    cited = profiles;
    const commercial= commercialTopic(question);
    if (commercial) {
      answer = commercialAnswer(commercial,profiles,context);
      if (!actions.length && context.hasReview) actions.push({route:'quotations',label:'See quotes and capacity'});
    } else if (/\b(where|location|province|based|located)\b/i.test(question)) {
      answer = profiles.map(s => s.province?s.name+' is listed in '+s.province+', Thailand.':s.name+' has no province listed. Ask the workshop for its manufacturing-site address.').join('\n');
    } else {
      answer = profiles.map(s=>technicalAnswer(s,question,profiles.length)).join('\n\n');
    }
  } else answer = 'I can look up a workshop by name, process or material, or help you find a page. Try “Where is Jinpao based?” or “How do I compare quotations?”';
  return {answer,sources:cited.map(source),actions,mode:'directory'};
}
