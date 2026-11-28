import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {checkRegistration,registerManufacturer,validateRegistration} from '../src/registration.mjs';

const company={legalName:'บริษัท ตัวอย่าง จำกัด',registrationNumber:'0123456789012',address:'Example industrial estate',province:'Bangkok',postcode:'10110',contact:'Test contact',role:'Sales',email:'sales@example.test',phone:'+66 2000 0000'};
const input={requestId:randomUUID(),company,records:[{process:'CNC turning'}]};
const fixture=(name,status='ยังดำเนินกิจการอยู่')=>async url=>{
  assert.ok(url.endsWith('/'+company.registrationNumber));
  return Response.json({status:{code:'1000'},data:[{'cd:OrganizationJuristicPerson':{
    'cd:OrganizationJuristicID':company.registrationNumber,'cd:OrganizationJuristicNameTH':name,'cd:OrganizationJuristicStatus':status
  }}]});
};

test('registration check distinguishes identity match, mismatch and missing evidence',async()=>{
  assert.equal((await checkRegistration(company,fixture(company.legalName))).status,'matched');
  assert.equal((await checkRegistration(company,fixture('Another company'))).status,'review');
  assert.equal((await checkRegistration(company,fixture(company.legalName,'เลิก'))).status,'review');
  assert.equal((await checkRegistration(company,async()=>new Response('',{status:403}))).status,'unavailable');
  assert.equal((await checkRegistration({...company,registrationNumber:''})).status,'manual');
  assert.throws(()=>validateRegistration({...input,company:{...company,postcode:'x'}}));
});

test('submission persists privately, remains pending and retries return the original receipt',async()=>{
  const temp=await mkdtemp(path.join(tmpdir(),'thaiparts-reg-')),before=process.env.THAIPARTS_PROFILE_DIR;
  process.env.THAIPARTS_PROFILE_DIR=temp;
  try{
    const [a,b]=await Promise.all([registerManufacturer(input,fixture(company.legalName)),registerManufacturer(input,fixture(company.legalName))]);
    assert.deepEqual(a,b);assert.equal(a.status,'pending_review');assert.equal(a.check.status,'matched');
    assert.deepEqual(await registerManufacturer(input,async()=>{throw Error('unexpected lookup');}),a);
    const stored=JSON.parse(await readFile(path.join(temp,'applications',input.requestId+'.json'),'utf8'));
    assert.equal(stored.company.email,company.email);assert.ok(!('company' in a));
  }finally{if(before===undefined)delete process.env.THAIPARTS_PROFILE_DIR;else process.env.THAIPARTS_PROFILE_DIR=before;await rm(temp,{recursive:true,force:true});}
});

test('certificates stay with the private application and retries preserve the exact file',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'thaiparts-certificate-')),before=process.env.THAIPARTS_PROFILE_DIR;
  process.env.THAIPARTS_PROFILE_DIR=dir;
  try{
    const pdf=await readFile(new URL('../outputs/thai-sourcing/buyer-upload/drawings-rev-a.pdf',import.meta.url));
    const cert={name:'Quality certificate.pdf',data:pdf.toString('base64')};
    const request={...input,requestId:randomUUID(),certificates:[cert]};
    const saved=await registerManufacturer(request,fixture(company.legalName));
    const old=JSON.parse(await readFile(path.join(dir,'applications',request.requestId+'.json'),'utf8'));
    assert.deepEqual(Buffer.from(old.certificates[0].data,'base64'),pdf);
    assert.equal(old.certificates[0].status,'pending_review');
    assert.ok(!('certificates' in saved));
    assert.deepEqual(await registerManufacturer(request),saved);
    await assert.rejects(registerManufacturer({...request,certificates:[]}),/different company details/);
    assert.throws(()=>validateRegistration({...request,certificates:[{...cert,name:'machine.png'}]}),/file type/);
    assert.throws(()=>validateRegistration({...request,certificates:Array(6).fill(cert)}),/up to 5/);
    assert.throws(()=>validateRegistration({...request,certificates:[{...cert,name:'../x.pdf'}]}),/filename/);
  }finally{
    if(before===undefined)delete process.env.THAIPARTS_PROFILE_DIR;else process.env.THAIPARTS_PROFILE_DIR=before;
    await rm(dir,{recursive:true,force:true});
  }
});
