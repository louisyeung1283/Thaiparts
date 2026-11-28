import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {browseProcesses} from '../public/processes.js';

test('a workshop can publish scoped capabilities for buyers and clear them again',async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),'thaiparts-profile-test-'));
  const old=process.env.THAIPARTS_PROFILE_DIR;
  process.env.THAIPARTS_PROFILE_DIR=dir;
  try {
    const {issueProfileKey,manufacturerCapabilities,loadCapabilities}=await import('../src/manufacturer-picture.mjs');
    const suppliers=[{supplier_id:'TH-01',name:'Test workshop',claims:[]},{supplier_id:'TH-02',name:'Other workshop',claims:[]}];
    const key=await issueProfileKey('TH-01');
    const send=(id,data)=>manufacturerCapabilities({method:'POST',headers:{authorization:'Bearer '+key}},null,{
      id,suppliers,readBody:async()=>Buffer.from(JSON.stringify(data)),
      json:(_res,status,body)=>({status,body})
    });
    const records=[{process:'CNC turning',materials:'Brass, aluminium',limits:'32 mm bar feed'}];
    assert.equal((await send('TH-02',{revision:0,records})).status,403);
    assert.equal((await send('TH-01',{revision:0,records:[{limits:'32 mm'}]})).status,422);
    const saved=await send('TH-01',{revision:0,records});
    assert.equal(saved.status,200);
    assert.deepEqual(await loadCapabilities('TH-01'),saved.body);
    assert.equal(browseProcesses(suppliers,{operation:'CNC turning',material:'Brass'})[0].claims[0].workshopRecord.limits,'32 mm bar feed');
    assert.equal(suppliers[0].claims.length,0);
    assert.equal((await send('TH-01',{revision:0,records:[]})).status,409);
    assert.equal((await send('TH-01',{revision:1,records:[]})).status,200);
    assert.deepEqual((await loadCapabilities('TH-01')).records,[]);
  } finally {
    if(old===undefined)delete process.env.THAIPARTS_PROFILE_DIR;
    else process.env.THAIPARTS_PROFILE_DIR=old;
    await rm(dir,{recursive:true,force:true});
  }
});
