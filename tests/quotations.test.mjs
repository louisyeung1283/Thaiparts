import test from 'node:test';
import assert from 'node:assert/strict';
import {capacityStatus, comparisonBasis, normalizeQuotation, normalizeRecord, partScopeKey, scopeStatus} from '../public/quote-data.js';

const today = '2026-11-28';
const quote = {partId:'housing', supplierId:'TH-02', quantity:10, unitPrice:'4', currency:'thb',
  tooling:10, freight:5, otherCosts:0, deliveryTerms:'DAP London', quotedOn:'2026-11-20',
  validUntil:'2026-12-15', source:'Supplier quotation Q-17'};
const availability = {partId:'housing', supplierId:'TH-02', units:20, period:'week', leadDays:7,
  reportedOn:'2026-11-26', validUntil:'2026-12-15', source:'Supplier production planner'};

test('one-time charges spread across actual order quantity and zero differs from an unpriced line', () => {
  const {total, effectiveUnitPrice, currency} = normalizeQuotation(quote);
  assert.equal(total,55);
  assert.equal(effectiveUnitPrice,5.5);
  assert.equal(currency,'THB');
  for (const freight of [undefined,null,'',' ','invalid',-1]) {
    const partial = normalizeQuotation({...quote,freight});
    assert.equal(partial.total,null);
    assert.ok(partial.missing.includes('freight'));
  }
  assert.equal(normalizeQuotation({...quote,quantity:0}).total,null);
});

test('comparison requires complete charges, same currency, quantity, named place and current terms', () => {
  const compare = patch => comparisonBasis([quote,{...quote,...patch}],today);
  assert.match(compare({currency:'USD'}),/Different currencies/);
  assert.match(compare({quantity:12}),/Different order quantities/);
  assert.match(compare({deliveryTerms:'FCA Bangkok'}),/same delivery terms/);
  assert.match(compare({validUntil:'2026-11-27'}),/validity/);
  assert.match(compare({quotedOn:'2026-11-29'}),/validity/);
  assert.match(compare({tooling:null}),/every cost line/);
  assert.match(compare({deliveryTerms:'  dap   london ',validUntil:today}),/Same quantity/);
  assert.match(comparisonBasis([null,quote],today),/Enter a quotation/);
});

test('capacity distinguishes dated output, zero available, stale evidence and incomplete updates', () => {
  const status = patch => capacityStatus({...availability,...patch},today).status;
  assert.equal(status({units:0}), 'reported');
  assert.equal(status({validUntil:today}), 'reported');
  assert.equal(status({validUntil:'2026-11-27'}), 'stale');
  assert.equal(status({reportedOn:'2026-10-28',validUntil:''}), 'stale');
  assert.equal(status({reportedOn:'2026-10-29',validUntil:''}), 'unbounded');
  assert.equal(status({reportedOn:'2026-11-29'}), 'unknown');
  assert.equal(status({source:'',units:999}), 'unknown');
  assert.equal(status({units:null,leadDays:7}), 'unknown');
  assert.equal(capacityStatus(null,today).status,'unknown');
});

test('shared quote validation bounds source data and never trusts price totals provided by a caller', () => {
  const clean = normalizeRecord('quotations',{...quote,total:2,shell:'untrusted'},today);
  assert.equal(clean.unitPrice,4);
  assert.equal(clean.currency,'THB');
  assert.equal(clean.leadDays,null);
  assert.equal(clean.total,undefined);
  assert.equal(clean.shell,undefined);
  for (const patch of [
    {quantity:1.5}, {currency:'FAKE'}, {currency:'ZZZ'}, {source:' '}, {source:'s'.repeat(301)}, {tooling:-1},
    {unitPrice:[1]}, {unitPrice:'0x80'}, {partId:{}}, {quotedOn:'2026-02-30'},
    {validUntil:'2026-11-19'}, {quotedOn:'2027-01-01'}
  ]) assert.throws(() => normalizeRecord('quotations',{...quote,...patch},today));
  const partial = normalizeRecord('quotations',{partId:'p',supplierId:'s',quotedOn:today,source:'Q-20',leadDays:10},today);
  assert.equal(partial.unitPrice,null);
  assert.equal(partial.currency,'');
});

test('capacity records require supplier evidence and support lead-time-only updates', () => {
  const clean = patch => normalizeRecord('capacity',{...availability,...patch},today);
  assert.equal(clean({units:0}).units,0);
  assert.equal(clean({units:'',period:'',leadDays:2}).units,null);
  assert.throws(() => clean({units:3,period:''}));
  assert.throws(() => clean({units:null,period:'week'}));
  assert.throws(() => clean({units:null,period:'',leadDays:''}));
  assert.throws(() => clean({period:'year'}));
  assert.throws(() => clean({leadDays:-1}));
  assert.throws(() => clean({source:null}));
});

test('submitted figures stay tied to the part revision and approved requirement values', () => {
  const a = {id:'r1',kind:'length',label:'Overall length',value:'50',unit:'mm'};
  const b = {id:'r2',kind:'quantity',label:'Pieces',value:'200'};
  const part = {id:'housing',name:'Housing',revision:'A',requirements:[a,b]};
  const basis = partScopeKey(part);
  assert.equal(basis,partScopeKey({...part,requirements:[b,a]}));
  assert.notEqual(basis,partScopeKey({...part,revision:'B'}));
  const revised = partScopeKey({...part,requirements:[{...a,value:'51'},b]});
  const savedQuote = {...quote,scopeKey:basis};
  assert.equal(scopeStatus(savedQuote,revised),'changed');
  assert.equal(scopeStatus(quote,revised),'unknown');
  assert.match(comparisonBasis([savedQuote,savedQuote],today,basis),/Same quantity/);
  assert.match(comparisonBasis([savedQuote,savedQuote],today,revised),/Reconfirm/);
  assert.match(comparisonBasis([quote,quote],today,revised),/Reconfirm/);
  assert.equal(capacityStatus({...availability,scopeKey:basis},today,basis).status,'reported');
  assert.equal(capacityStatus({...availability,scopeKey:basis},today,revised).status,'reconfirm');
  assert.equal(capacityStatus(availability,today,revised).status,'reconfirm');
  const forged = normalizeRecord('quotations',{...quote,scopeKey:revised},today);
  assert.equal(forged.scopeKey,undefined);
});
