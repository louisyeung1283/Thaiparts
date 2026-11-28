import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {browseProcesses} from '../public/processes.js';

const suppliers = JSON.parse(await readFile(new URL('../outputs/thai-sourcing/suppliers.json', import.meta.url), 'utf8'));

test('bending results keep the material attached to the published bending claim', () => {
  const rows = browseProcesses(suppliers, {family:'fabrication', operation:'bending', material:'aluminium'});
  assert.ok(rows.some(r => r.supplier.supplier_id === 'TH-01'));
  assert.ok(rows.every(r => r.claims.every(c => c.materials.includes('aluminium') && c.processes.length === 1 && c.processes[0] === 'bending')));
  // These shops list the material on other operations or in a separate company-level claim.
  assert.ok(rows.every(r => !['TH-04','TH-07','TH-08'].includes(r.supplier.supplier_id)));
});

test('same workshop has different evidence for cutting and bending', () => {
  const name = {search:'  UniTY ', family:'fabrication'};
  const [cut] = browseProcesses(suppliers, {...name, operation:'laser cutting', material:'aluminium alloy'});
  assert.equal(cut.supplier.supplier_id, 'TH-08');
  assert.equal(cut.claims.length, 1);
  assert.equal(cut.claims[0].limits.max_thickness_mm, 15);
  assert.deepEqual(browseProcesses(suppliers, {...name, operation:'bending', material:'aluminium alloy'}), []);
  const [bend] = browseProcesses(suppliers, {...name, operation:'bending'});
  assert.deepEqual(bend.claims[0].materials, []);
});

test('process families include foundry and moulding shops and keep offered operations distinct', () => {
  const foundries = browseProcesses(suppliers, {family:'casting', material:'ductile cast iron'});
  assert.deepEqual(foundries.map(r => r.supplier.supplier_id).sort(), ['TH-42','TH-43']);
  assert.deepEqual(browseProcesses(suppliers, {family:'moulding', material:'natural rubber'}).map(r => r.supplier.supplier_id), ['TH-50']);
  assert.deepEqual(browseProcesses(suppliers, {family:'casting', operation:'CNC milling'}), []);
});
