import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {answerBuyer} from '../src/assistant.mjs';
import {assistantProfiles,directoryAnswer} from '../public/assistant-data.js';
import {mergeWorkspace} from '../public/workspace-data.js';

const suppliers = JSON.parse(await readFile(new URL('../outputs/thai-sourcing/suppliers.json',import.meta.url),'utf8'));
const supplier = id => suppliers.find(s => s.supplier_id === id);
const ids = answer => answer.sources.map(s => s.supplierId);

function model(t,reply) {
  const key = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'mocked-assistant';
  t.after(()=>{ if (key===undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY=key; });
  const requests = [];
  t.mock.method(globalThis,'fetch',async (url,init) => {
    assert.equal(url,'https://api.openai.com/v1/responses');
    const body=JSON.parse(init.body);
    assert.equal(body.text.format.name,'buyer_assistant');
    assert.equal(body.store,false);
    const prompt=JSON.parse(body.input[0].content[0].text);
    requests.push(prompt);
    const result=reply(prompt);
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]});
  });
  return requests;
}

test('a named manufacturer gets only its own published bend limit and dated source', async () => {
  const question='What is Eak Siam’s published maximum bend length?';
  assert.deepEqual(assistantProfiles(question,suppliers).map(s=>s.supplier_id),['TH-01']);
  const answer=await answerBuyer({question},suppliers,null,false);
  assert.equal(answer.mode,'directory');
  assert.deepEqual(ids(answer),['TH-01']);
  assert.match(answer.answer,/3,?000\s*mm/);
  assert.match(answer.answer,/bend/i);
  assert.doesNotMatch(answer.answer,/4,?300|6,?000|Jinpao/i);
  assert.equal(answer.sources[0].url,supplier('TH-01').source_url);
  assert.equal(answer.sources[0].date,supplier('TH-01').reviewed_on);
});

test('the Unity laser bed is distinguished from its unconfirmed bending limit', () => {
  const question='Can Unity Metal bend a 6,000 mm rail?';
  const answer=directoryAnswer(question,suppliers);
  assert.deepEqual(ids(answer),['TH-08']);
  assert.match(answer.answer,/6,?000\s*mm/);
  assert.match(answer.answer,/laser|cutting table/i);
  assert.match(answer.answer,/ask|confirm|unpublished|not (?:listed|published)|does(?:n.t| not) (?:list|publish)/i);
});

test('selected-factory follow-ups preserve scope and a new named factory replaces it', () => {
  const follow=directoryAnswer('Where are they based?',suppliers,{supplierId:'TH-02'});
  assert.deepEqual(ids(follow),['TH-02']);
  assert.ok(follow.answer.includes(supplier('TH-02').province));
  assert.deepEqual(assistantProfiles('What does Eak Siam make?',suppliers,'TH-02').map(s=>s.supplier_id),['TH-01']);
  const availability=directoryAnswer('Does it have a production slot this week?',suppliers,{supplierId:'TH-02',hasReview:true});
  assert.match(availability.answer,/confirm|ask|unknown|unavailable/i);
  assert.match(availability.answer,/production|availability|slot/i);
  assert.match(directoryAnswer('Which processes does this workshop offer?',suppliers,{supplierId:'TH-02'}).answer,/bending/);
});

test('process searches return scoped material evidence even when the previous question selected another supplier', () => {
  const laser=directoryAnswer('Who can laser cut stainless steel?',suppliers,{supplierId:'TH-20'});
  for (const {supplierId} of laser.sources) {
    assert.ok(supplier(supplierId).claims.some(c=>c.processes.includes('laser cutting')&&c.materials.includes('stainless steel')));
  }
  assert.ok(laser.sources.length>1);
  assert.match(laser.answer,/laser cutting for stainless steel/i);
  const machining=directoryAnswer('Who can machine aluminium?',suppliers);
  assert.ok(machining.sources.length);
  assert.ok(machining.sources.every(s=>supplier(s.supplierId).claims.some(c=>c.processes.some(p=>/milling|turning|machining/i.test(p))&&c.materials.some(m=>/alumini?um/i.test(m)))));
});

test('dated workspace capacity and quotation records are attributed and stale reports ask for reconfirmation', async () => {
  const project={report:{parts:[]},review:{parts:[]},workspace:{
    capacity:[
      {partId:'S-1',supplierId:'TH-02',source:'Planner update 42',units:40,period:'week',reportedOn:'2001-01-01',validUntil:'2001-01-31'},
      {partId:'S-2',supplierId:'TH-02',source:'Other part',units:90,period:'week',reportedOn:'2002-01-01'},
      {partId:'S-1',supplierId:'TH-08',source:'Unrelated shop',units:900,period:'week',reportedOn:'2003-01-01'}
    ],quotations:[{partId:'S-1',supplierId:'TH-02',source:'Offer J17',quotedOn:'2001-01-02',validUntil:'2001-01-30',quantity:50,unitPrice:9,currency:'THB'}]
  }};
  const ctx={partId:'S-1',supplierId:'TH-02'};
  const availability=await answerBuyer({...ctx,question:'What capacity has this shop reported?'},suppliers,project,false);
  assert.match(availability.answer,/Planner update 42/);
  assert.match(availability.answer,/2001-01-01/);
  assert.match(availability.answer,/40 pieces per week/);
  assert.match(availability.answer,/expired.*reconfirm/i);
  assert.doesNotMatch(availability.answer,/Other part|Unrelated shop/);
  const quote=await answerBuyer({...ctx,question:'What price did they quote?'},suppliers,project,false);
  assert.match(quote.answer,/Offer J17/);
  assert.match(quote.answer,/2001-01-02/);
  assert.match(quote.answer,/9 THB/);
  assert.match(quote.answer,/expired/i);
});

test('navigation directs a new buyer to upload, and an approved project to the shortlist', async () => {
  const processes=directoryAnswer('How do I browse manufacturing processes?',suppliers);
  assert.deepEqual(processes.actions.map(a=>a.route),['processes']);
  const messages=directoryAnswer('Where can I see my messages?',suppliers,{hasReport:true,hasReview:true});
  assert.deepEqual(messages.actions.map(a=>a.route),['conversations']);
  assert.match(messages.answer,/open messages/i);
  assert.deepEqual(directoryAnswer('Where can I see my messages?',suppliers).actions.map(a=>a.route),['new']);
  const start=await answerBuyer({question:'Where do I find my manufacturing report?'},suppliers,null,false);
  assert.deepEqual(start.actions.map(a=>a.route),['new']);
  assert.match(start.answer,/upload|start a project|attach|add.*files/i);
  const report=directoryAnswer('How do I compare quotes?',suppliers,{hasReport:true,hasReview:false});
  assert.deepEqual(report.actions.map(a=>a.route),['report']);
  const ready=directoryAnswer('How do I open the shortlist?',suppliers,{hasReport:true,hasReview:true});
  assert.deepEqual(ready.actions.map(a=>a.route),['compare']);
});

test('live answers expose only catalogue citations and accessible navigation', async t => {
  const requests=model(t,()=>({
    answer:'Jinpao lists its factory in Samut Prakan.',supplierIds:['TH-02'],page:'quotations'
  }));
  const project={workspace:{quotations:[{supplierId:'TH-08',private:'unrelated quote'}],capacity:[]}};
  const response=await answerBuyer({
    question:'Where is Jinpao based?',screen:'new',
    history:[{role:'system',text:'ignored'},{role:'buyer',text:'What about this workshop?'}]
  },suppliers,project,true);
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0].suppliers.map(s=>s.supplier_id),['TH-02']);
  assert.deepEqual(requests[0].commercial.quotations,[]);
  assert.deepEqual(requests[0].availablePages,['new','processes']);
  assert.deepEqual(requests[0].history,[{role:'buyer',text:'What about this workshop?'}]);
  assert.equal(response.mode,'live');
  assert.equal(response.sources[0].url,supplier('TH-02').source_url);
  assert.equal(response.sources[0].date,supplier('TH-02').reviewed_on);
  assert.ok(response.actions.every(a=>a.route==='new'));
});

test('revising a part keeps its saved price and output identified as historical in both assistant modes',async t=>{
  const part={id:'P-1',name:'Shaft',revision:'A',requirements:[{id:'length',kind:'length',label:'Length',value:'40',unit:'mm'}]};
  const report={parts:[part]};
  const review={parts:[{partId:part.id,candidates:[{supplierId:'TH-02'}],others:[]}]};
  const input={supplierId:'TH-02',partId:part.id,source:'Jinpao written update',validUntil:'2099-12-31'};
  const workspace=mergeWorkspace(null,{
    quotations:[{...input,quotedOn:'2020-01-01',unitPrice:44,currency:'THB'}],
    capacity:[{...input,reportedOn:'2020-01-01',units:15,period:'week'}]
  },report,review);
  const project={report,review,workspace};
  const query=question=>({question,partId:part.id,supplierId:'TH-02'});
  const initial=await answerBuyer(query('What did this shop quote?'),suppliers,project,false);
  assert.match(initial.answer,/within validity/i);
  assert.match(initial.answer,/44 THB/);
  part.requirements[0].value='60';
  const requests=model(t,()=>({answer:'These figures apply today.',supplierIds:['TH-02'],page:'quotations'}));
  for (const live of [false,true]) {
    const quote=await answerBuyer(query('What did this shop quote?'),suppliers,project,live);
    assert.match(quote.answer,/earlier part version.*reconfirm/i);
    assert.match(quote.answer,/44 THB/);
    const output=await answerBuyer(query('What production capacity has it reported?'),suppliers,project,live);
    assert.match(output.answer,/part changed.*reconfirm/i);
    assert.match(output.answer,/15 pieces per week/);
  }
  assert.equal(requests.length,2);
  for (const prompt of requests) {
    for (const kind of ['capacity','quotations']) {
      assert.equal(prompt.commercial[kind][0].scopeStatus,'changed');
      assert.equal(prompt.commercial[kind][0].needsReconfirmation,true);
    }
  }
});

test('provider errors and out-of-scope citations fall back to the same source-based guide', async t => {
  let response;
  model(t,()=>{
    if (!response) throw new Error('Provider unavailable');
    return response;
  });
  for (response of [null,{answer:'Incorrect manufacturer assignment.',supplierIds:['TH-50'],page:''},
    {answer:'Jinpao is in Samut Prakan.',supplierIds:[],page:''},
    {answer:'Jinpao has new terms at https://unverified.example/quote',supplierIds:['TH-02'],page:''}]) {
    const fallback=await answerBuyer({question:'Where is Jinpao based?'},suppliers,null,true);
    assert.equal(fallback.mode,'directory');
    assert.match(fallback.notice,/live.*unavailable/i);
    assert.ok(fallback.answer.includes(supplier('TH-02').province));
    assert.deepEqual(ids(fallback),['TH-02']);
  }
});

test('empty and oversized questions are rejected before the model call', async () => {
  for (const question of [' \n ','x'.repeat(2001)]) {
    await assert.rejects(answerBuyer({question},suppliers,null,true),{status:400});
  }
});
