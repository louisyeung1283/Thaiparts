import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewLocal} from '../src/matching.mjs';

test('routine geometry is a process assumption and exceptional requirements stay open',()=>{
  const req=(id,kind,label,value,unit='')=>({id,kind,label,value,unit,source:{file:'part.pdf',location:'Page 1'}});
  const requirements=[
    req('route','process','Manufacturing process','CNC turning'),
    req('length','length','Overall length','40','mm'),req('od','diameter','Outside diameter','50','mm'),
    req('end','feature','End chamfer','0.6 mm × 45°'),req('edges','finish','Edge break','Deburr all sharp or hard-to-chamfer edges'),
    req('big','length','Overall length','400','mm'),req('precision','fit','Journal fit','Ø12 m5','mm'),
    req('deep','feature','Internal chamfer','0.6 mm × 45°'),req('id','other','Drawing number','ABC-123')
  ];
  const part={id:'X1',name:'Test connector',revision:'A',requirements,techniques:[],questions:[]};
  const make=(id,op,limits)=>({supplier_id:id,name:id,source_url:'https://example.test',source_type:'Supplier website',claims:[{processes:[op],materials:[],limits,note:''}]});
  const shops=[make('TH-01','CNC turning',{}),make('TH-02','CNC turning',{max_bar_diameter_mm:16}),make('TH-03','laser cutting',{})];
  const review=reviewLocal({parts:[part]},shops).parts[0];
  const findings=id=>Object.fromEntries([...review.candidates,...review.others].find(s=>s.supplierId===id).findings.map(f=>[f.requirementId,f]));
  const f=findings('TH-01');
  for(const key of ['length','od','end','edges']){
    assert.equal(f[key].status,'likely');assert.equal(f[key].questionEn,'');assert.ok(f[key].evidence.length);
  }
  for(const key of ['big','precision','deep'])assert.equal(f[key].status,'ask');
  assert.equal(f.id.status,'reference');
  assert.equal(findings('TH-02').od.reasonCode,'bar_feed_review');
  assert.equal(findings('TH-03').od.status,'ask');
});
