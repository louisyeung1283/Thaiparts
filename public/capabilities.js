import {certificatePicker} from './certificates.js';
import {businessFields,checkLabels} from './business.js';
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

export function mountCapabilities(root,profile,onSave,registration) {
  const preview=!onSave;
  const companyBox=registration?businessFields():null;
  const certificates=registration?certificatePicker():null;
  let requestId=registration && !preview?crypto.randomUUID():null;
  const form=node('form'), rows=node('div'), actions=node('div'), notice=node('p'), result=node('div');
  const add=node('button','Add a process'), submit=node('button',registration ? (preview?'Preview application':'Submit for review') : (preview?'Preview profile':'Save capabilities'));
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
  if(companyBox)form.append(companyBox,node('p','Registry number is optional. Leave it blank to request manual review.'),node('h2','Factory capabilities'));
  form.append(rows);
  if(certificates)form.append(certificates.box);
  form.append(actions,notice,result);root.replaceChildren(form);
  form.onsubmit=async event=>{
    event.preventDefault();if(submit.disabled)return;
    const records=[...rows.children].map(row=>Object.fromEntries([...row.querySelectorAll('input')].map(i=>[i.name,i.value.trim()])));
    if(records.some(x=>!x.process)){notice.textContent='Enter a process name for each row.';return;}
    if(registration && !records.length){notice.textContent='Include at least one manufacturing process.';return;}
    submit.disabled=true;
    try{
      if(registration){
        const company=Object.fromEntries([...companyBox.querySelectorAll('input')].map(i=>[i.name,i.value.trim()]));
        if(!preview)notice.textContent='Checking registration…';
        const names=certificates.files.map(file=>file.name);
        certificates.box.disabled=true;
        const receipt=preview?null:await onSave({requestId,company,records,certificates:await certificates.payload()});
        result.replaceChildren(node('h2',preview?'Application preview':'Application received'),node('p',company.legalName));
        if(receipt){
          const ref=node('p');ref.append(node('strong','Application reference'),document.createTextNode(' · '+receipt.reference));
          result.append(ref,node('h3','Company registration check'),node('p',checkLabels[receipt.check.status]),node('p','Pending review before listing'));
          if(receipt.check.source){const link=node('a','Registry source');link.href=receipt.check.source;link.target='_blank';link.rel='noopener noreferrer';result.append(link);}
          for(const el of [companyBox,rows,certificates.box,actions])el.hidden=true;
          const restart=node('button','Start another application');restart.type='button';restart.className='cap-secondary';
          restart.onclick=()=>manufacturerStart(root.closest('.cap-page').parentElement,registration.submit);result.append(restart);
        }else{
          result.append(node('p','No registry check was run in this preview.'),capabilitySummary({records}));
        }
        if(names.length){
          result.append(node('h3',preview?'Selected certificates':'Certificates awaiting review'));
          const list=node('ul');for(const name of names){const item=node('li',name);item.translate=false;list.append(item);}result.append(list);
        }
        notice.textContent='';result.tabIndex=-1;result.focus();return;
      }
      const saved=preview?{records}:await onSave({revision,records});
      revision=saved.revision;result.replaceChildren();
      if(preview && records.length)result.append(capabilitySummary(saved));
      notice.textContent=preview?'Preview only. Use your private workshop link to publish.':'Capabilities saved to your workshop profile.';
    }catch(error){notice.textContent=error.message;}
    finally{submit.disabled=false;if(certificates)certificates.box.disabled=false;}
  };
}

export function manufacturerStart(root,submit) {
  const main=node('section');main.className='cap-page';
  const intro=node('p','Register your business and tell international buyers what your factory can make.');
  const checks=node('aside');checks.className='cap-check-info';
  checks.append(node('strong','Company registration check'),node('p','We check the registration number and Thai legal name against the Department of Business Development register. Representative authority and factory capabilities need separate review before listing.'));
  const box=node('div');
  main.append(node('h1','Register your Thai factory'),intro,checks,
    node('p',submit?'Application details are private during review. Only the registration number is sent to the registry.':'The offline demo previews your application in this tab. Use the server edition to submit it for review.'),
    node('p','Required fields are marked with an asterisk.'),box);
  root.replaceChildren(main);
  mountCapabilities(box,{revision:0,records:[]},submit,{submit});
}
