import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {sampleReport} from '../src/sample-report.mjs';
import {reviewLocal} from '../src/matching.mjs';

const suppliers = JSON.parse(readFileSync(new URL('../outputs/thai-sourcing/suppliers.json', import.meta.url)));
function candidate(part,id) {
  return [...part.candidates,...part.others].find(row => row.supplierId === id);
}
function finding(part,supplier,kind) {
  return candidate(part,supplier).findings.find(f => f.requirementId === part.partId + '-' + kind);
}

test('all directory suppliers receive a dated, traceable review per requirement without a price or date commitment', () => {
  const report = sampleReport();
  const result = reviewLocal(report,suppliers);
  for (const [i,part] of result.parts.entries()) {
    const rows = [...part.candidates,...part.others];
    assert.equal(new Set(rows.map(r => r.supplierId)).size,suppliers.length);
    for (const row of rows) {
      assert.equal(row.findings.length, report.parts[i].requirements.length);
      const supplier = suppliers.find(s => s.supplier_id === row.supplierId);
      const evidenceUrls = new Set([row.sourceUrl,...supplier.claims.map(c => c.source_url).filter(Boolean)]);
      assert.ok(row.findings.every(f => f.evidence.length && f.evidence.every(e => evidenceUrls.has(e.url))));
      assert.ok(row.findings.every(f => f.status !== 'ask' || (f.questionEn && /[ก-๙]/.test(f.questionTh))));
      assert.equal(finding(part,row.supplierId,'commercial').status,'ask');
      assert.equal(finding(part,row.supplierId,'delivery_date').status,'ask');
    }
  }
});

test('rail edit recomputes scoped limits, including the boundary and equivalent units', () => {
  for (const [value,unit,expected] of [['2800','mm','supported'],['3000','mm','supported'],['3.2','m','outside'],['320','cm','outside']]) {
    const report = sampleReport();
    const req = report.parts[0].requirements.find(r => r.kind === 'bend_length');
    Object.assign(req,{value,unit,originalValue:req.value});
    const part = reviewLocal(report,suppliers).parts[0];
    assert.equal(finding(part,'TH-01','bend_length').status,expected);
    assert.equal(part.candidates.some(c => c.supplierId === 'TH-01'),expected === 'supported');
    const ids = part.candidates.map(c => c.supplierId);
    assert.deepEqual(ids,expected === 'supported' ? ['TH-01','TH-02','TH-08','TH-09','TH-03'] : ['TH-02','TH-08','TH-09','TH-03','TH-04']);
    assert.equal(finding(part,'TH-02','bend_length').status,'supported');
    assert.equal(finding(part,'TH-08','bend_length').status,'ask');
    assert.match(finding(part,'TH-08','bend_length').reason,/6,000 mm.*laser-cutting table/);
    assert.equal(candidate(part,'TH-08').bendLimitMm,null);
    assert.equal(candidate(part,'TH-08').laserTableLengthMm,6000);
  }
});

test('actual sample differentiates metal grades, equipment scope and acrylic cutting', () => {
  const [rail,cover] = reviewLocal(sampleReport(),suppliers).parts;
  assert.deepEqual(rail.candidates.map(r=>r.supplierId),['TH-01','TH-02','TH-08','TH-09','TH-03']);
  assert.equal(cover.candidates.length,5);
  assert.deepEqual(cover.candidates.filter(r=>r.classification === 'candidate').map(r=>r.supplierId),['TH-12','TH-13']);
  assert.ok(cover.candidates.slice(2).every(r => r.classification === 'enquiry' && r.selectionReason));
  assert.equal(finding(rail,'TH-01','thickness').status,'supported');
  assert.equal(finding(rail,'TH-01','material').status,'ask');
  assert.equal(finding(rail,'TH-02','thickness').status,'ask');
  assert.equal(finding(rail,'TH-08','thickness').status,'ask');
  assert.equal(finding(rail,'TH-04','bend_length').status,'ask');
  assert.equal(candidate(rail,'TH-04').classification,'alternative');
  assert.equal(candidate(rail,'TH-15').classification,'unlisted');
  assert.equal(finding(cover,'TH-12','thickness').status,'supported');
  assert.equal(finding(cover,'TH-13','thickness').status,'ask');
  assert.equal(finding(cover,'TH-12','material').status,'ask');
  assert.match(candidate(cover,'TH-12').enquiryEn,/100 pcs/);
  assert.match(candidate(cover,'TH-12').enquiryTh,/100 ชิ้น/);
});

test('an acrylic range cannot borrow the separate stainless range on the same machine profile', () => {
  const report = sampleReport();
  report.parts[1].requirements.find(r => r.kind === 'thickness').value = '20';
  const cover = reviewLocal(report,suppliers).parts[1];
  assert.equal(finding(cover,'TH-12','thickness').status,'outside');
  assert.equal(candidate(cover,'TH-12').classification,'outside');
  assert.equal(cover.candidates.length,5);
  assert.deepEqual(cover.candidates.filter(c=>c.classification === 'candidate').map(c=>c.supplierId),['TH-13']);
  assert.ok(!cover.candidates.some(c => c.supplierId === 'TH-12'));
  assert.deepEqual(reviewLocal(report,suppliers.filter(s=>s.supplier_id === 'TH-12')).parts[1].candidates,[]);
});

test('enquiries preserve amendments and extra buyer terms without disclosing private filenames', () => {
  const report = sampleReport();
  const rail = report.parts[0];
  const amend = rail.requirements.find(r => r.kind === 'bend_length');
  Object.assign(amend,{value:'3200',originalValue:'2800',source:{file:'private-project.pdf',location:'Page 1'}});
  rail.requirements.find(r => r.kind === 'commercial').value = 'Quote in NOK.';
  rail.requirements.push({...amend,id:'inspection-extra',kind:'inspection',value:'FAI-123',label:'Inspection',unit:'',originalValue:undefined});
  const shop = reviewLocal(report,suppliers).parts[0].candidates[0];
  for (const message of [shop.enquiryEn,shop.enquiryTh]) {
    for (const text of ['K-101 Rev A','2800 mm','3200 mm','100 × 30 mm','90°','SUS304','2 mm','±1 mm','2027-02-01','NOK','FAI-123']) {
      assert.ok(message.includes(text),'missing '+text);
    }
    assert.ok(!message.includes('private-project.pdf'));
  }
});
