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
