export const certificateRules = {count:5, fileBytes:5*1024*1024, totalBytes:15*1024*1024};
export const certificateTypes = {pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'};

export function certificatePicker() {
  const box=document.createElement('fieldset');
  const legend=document.createElement('legend');legend.textContent='Certifications (optional)';
  const hint=document.createElement('p');hint.textContent='Attach quality, inspection or factory certificates, such as ISO 9001. Choose up to 5 PDFs, PNGs or JPEGs, 5 MiB per file and 15 MiB altogether.';
  const privacy=document.createElement('small');privacy.textContent='Certificates are private review documents. A reviewer must confirm the issuer, scope and validity.';
  const label=document.createElement('label');label.textContent='Add certificate files';
  const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='.pdf,.png,.jpg,.jpeg';label.append(input);
  const list=document.createElement('ul'),error=document.createElement('p');error.setAttribute('role','alert');
  const files=[];box.className='cap-certificates';box.append(legend,hint,privacy,label,list,error);
  function draw(){
    list.replaceChildren();
    for(const file of files){
      const row=document.createElement('li'), name=document.createElement('span'),remove=document.createElement('button');
      name.textContent=file.name;name.translate=false;
      remove.type='button';remove.textContent='Remove';remove.className='cap-remove';
      remove.onclick=()=>{files.splice(files.indexOf(file),1);error.textContent='';draw();input.focus();};
      row.append(name,remove);list.append(row);
    }
  }
  input.onchange=()=>{
    const batch=Array.from(input.files);input.value='';error.textContent='';
    if(batch.some(f=>!Object.hasOwn(certificateTypes,f.name.split('.').pop().toLowerCase())||!f.size||f.size>certificateRules.fileBytes)){
      error.textContent='Choose a non-empty PDF, PNG or JPEG up to 5 MiB.';return;
    }
    const combined=[...files,...batch];
    if(combined.length>certificateRules.count||combined.reduce((n,f)=>n+f.size,0)>certificateRules.totalBytes){
      error.textContent='Attach up to 5 certificates, totalling at most 15 MiB.';return;
    }
    files.push(...batch);draw();
  };
  return {box,files,async payload(){
    return Promise.all(files.map(file=>new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve({name:file.name,data:String(reader.result).split(',')[1]});
      reader.onerror=()=>reject(new Error('Could not read the certificate. Select the file again.'));
      reader.readAsDataURL(file);
    })));
  }};
}
