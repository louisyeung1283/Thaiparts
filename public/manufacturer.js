const match=/^#(TH-\d{2})\.([a-f0-9]{64})$/.exec(location.hash);
const form=document.querySelector('form'), status=document.querySelector('[role=status]'), picture=document.querySelector('#picture');
if(!match) status.textContent='Open the private profile link supplied to your company.';
else {
  const [,id,key]=match, endpoint='/api/manufacturers/'+id+'/picture';
  const {suppliers}=await (await fetch('/api/manufacturers')).json();
  const company=suppliers.find(s=>s.supplier_id===id);
  if(company) {
    document.querySelector('#company').textContent=company.name;
    picture.src=endpoint; form.hidden=false;
    async function update(remove) {
      const controls=[...form.elements]; controls.forEach(c=>c.disabled=true);
      try {
        let body='{"remove":true}',type='application/json';
        if(!remove) {
          const file=form.querySelector('input').files[0];
          if(!file || !['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>8*1024*1024) throw new Error('Choose a PNG, JPEG or WebP under 8 MB.');
          const image=await createImageBitmap(file);
          const canvas=document.createElement('canvas'); canvas.width=canvas.height=256;
          const scale=256/Math.max(image.width,image.height), w=image.width*scale,h=image.height*scale;
          canvas.getContext('2d').drawImage(image,(256-w)/2,(256-h)/2,w,h);image.close();
          body=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));type='image/png';
        }
        const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':type},body});
        if(!response.ok) throw new Error((await response.json()).error);
        picture.src=endpoint+'?v='+Date.now();form.reset();status.textContent='Profile picture updated.';
      } catch(e){status.textContent=e.message;} finally{controls.forEach(c=>c.disabled=false);}
    }
    form.onsubmit=e=>{e.preventDefault();update(false);};
    document.querySelector('#remove').onclick=()=>update(true);
  } else status.textContent='Manufacturer not found.';
}
