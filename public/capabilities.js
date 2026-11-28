const fields = [
  ['process','Process','e.g. CNC turning',120],
  ['machine','Machine or equipment','e.g. CNC lathe with a bar feeder',160],
  ['materials','Materials and grades','e.g. aluminium 6061-T6, brass',200],
  ['limits','Working limits','e.g. bar diameter up to 32 mm',240],
  ['tolerance','Tolerance and inspection','e.g. ±0.02 mm on turned diameters',240],
  ['batch','Typical batch size','e.g. 20–500 pieces per order',120]
];

function node(tag,text) {
  const el=document.createElement(tag);
  if(text) el.textContent=text;
  return el;
}

export function capabilitySummary(profile) {
  const section=node('section');
  section.className='cap-summary';
  section.append(node('h3','Workshop-reported capabilities'));
  if(profile.updatedAt) section.append(node('small','Updated '+profile.updatedAt.slice(0,10)));
  for(const record of profile.records){
    const entry=node('details'), summary=node('summary',record.process), list=node('dl');
    for(const [key,label] of fields.slice(1)) {
      if(record[key]) list.append(node('dt',label),node('dd',record[key]));
    }
    entry.append(summary,list); section.append(entry);
  }
  return section;
}

export function mountCapabilities(root,profile,onSave) {
  const preview=!onSave;
  const form=node('form'), rows=node('div'), actions=node('div'), notice=node('p'), result=node('div');
  const add=node('button','Add a process'), submit=node('button',preview?'Preview profile':'Save capabilities');
  add.type='button';submit.type='submit';actions.className='cap-actions';
  add.className='cap-secondary';submit.className='cap-primary';notice.setAttribute('role','status');
  form.className='cap-editor';actions.append(add,submit);
  function refresh(){
    add.disabled=rows.children.length>=20;
    [...rows.children].forEach((row,i)=>row.querySelector('legend').textContent='Process '+(i+1));
  }
  function addRecord(record={}){
    const row=node('fieldset'),grid=node('div'),remove=node('button','Remove process');
    grid.className='cap-fields';remove.type='button';remove.className='cap-remove';
    remove.onclick=()=>{row.remove();refresh();add.focus();};
    for(const [key,title,placeholder,limit] of fields){
      const label=node('label',title), input=node('input');input.name=key;
      input.maxLength=limit;input.placeholder=placeholder;input.value=record[key]||'';input.required=key==='process';
      label.append(input);grid.append(label);
    }
    row.append(node('legend'),grid,remove);rows.append(row);refresh();
    return row;
  }
  add.onclick=()=>addRecord().querySelector('input').focus();
  for(const record of profile.records) addRecord(record);
  if(!profile.records.length)addRecord();
  let revision=profile.revision;
  form.append(rows,actions,notice,result);root.replaceChildren(form);
  form.onsubmit=async event=>{
    event.preventDefault();if(submit.disabled)return;
    const records=[...rows.children].map(row=>Object.fromEntries([...row.querySelectorAll('input')].map(i=>[i.name,i.value.trim()])));
    if(records.some(x=>!x.process)){notice.textContent='Enter a process name for each row.';return;}
    submit.disabled=true;
    try{
      const saved=preview?{records}:await onSave({revision,records});
      revision=saved.revision;result.replaceChildren();
      if(preview && records.length)result.append(capabilitySummary(saved));
      notice.textContent=preview?'Preview only. Use your private workshop link to publish.':'Capabilities saved to your workshop profile.';
    }catch(error){notice.textContent=error.message;}
    finally{submit.disabled=false;}
  };
}

export function manufacturerStart(root) {
  const main=node('section'); main.className='cap-page';
  const title=node('h1','Your workshop profile');
  const intro=node('p','Use your private profile link to publish your equipment, materials and working limits. Try the editor below to see what buyers will see.');
  const box=node('div');main.append(title,intro,node('h2','Try the profile editor'),box);root.replaceChildren(main);
  mountCapabilities(box,{revision:0,records:[]});
}
