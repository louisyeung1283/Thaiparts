import test from 'node:test';
import assert from 'node:assert/strict';
import {technicalRelevance} from '../public/relevance.js';

test('technical relevance gives partial credit and excludes commercial and reference fields', () => {
  const requirements = ['process','diameter','fit','quantity','other','delivery_date'].map((kind,i) => ({kind,id:String(i)}));
  const findings = ['supported','likely','ask','ask','reference','ask'].map((status,i) => ({requirementId:String(i),status}));
  assert.deepEqual(technicalRelevance({requirements}, findings), {percent:50,total:3,supported:1,likely:1,ask:1,outside:0});
  assert.equal(technicalRelevance({requirements:[]}, []).percent, null);
  assert.equal(technicalRelevance({requirements}, []).percent, 0);
  findings[0].status = 'outside';
  assert.equal(technicalRelevance({requirements}, findings).percent, 17);
});

test('demo machining assumptions preserve the original findings and machine constraints', async () => {
  const {demoMachiningFit}=await import('../public/relevance.js');
  const part={requirements:[{id:'od',kind:'diameter',label:'Outside diameter',value:'50',unit:'mm'},
    {id:'b',kind:'fit',label:'Central bore',value:'14 H7',unit:'mm'},
    {id:'r',kind:'runout',label:'Total runout',value:'0.003',unit:'mm'}]};
  const original={classification:'candidate',summaryEvidence:[{label:'CNC milling and turning'}],
    findings:part.requirements.map(r=>({requirementId:r.id,status:'ask'}))};
  const scenario=demoMachiningFit(part,original);
  assert.equal(scenario.relevance.assumed,1);
  assert.equal(scenario.relevance.ask,2);
  assert.equal(scenario.findings[0].evidence.length,0);
  assert.equal(original.findings[0].status,'ask');
  original.findings[0].machineLimit={valueMm:16};
  assert.equal(demoMachiningFit(part,original),original);
});
