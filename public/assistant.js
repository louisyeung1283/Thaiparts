import {showDrawer, closeDrawer} from './drawer.js';

export function openAssistant({ask, navigate, live, thread, supplier, host}) {
  const previous=document.querySelector('#buyer-assistant');
  if (!host && previous?.isConnected) {
    previous.querySelector('textarea')?.focus();
    return;
  }
  const trigger=document.activeElement;
  const modal=host || document.createElement('dialog');
  modal.id='buyer-assistant';
  modal.setAttribute('aria-labelledby','assistant-title');
  modal.innerHTML='<header class="as-head"><div><h2 id="assistant-title">Ask thaiparts</h2><p></p></div><button type="button" aria-label="Close assistant">×</button></header><div class="as-log" aria-label="Questions and answers" aria-live="polite"></div><form class="as-form"><label for="as-question">Your question</label><div><textarea id="as-question" rows="2" maxlength="2000" placeholder="Ask about a workshop or your next step"></textarea><button type="submit">Ask</button></div></form>';
  const log=modal.querySelector('.as-log'), form=modal.querySelector('form'), field=form.querySelector('textarea');
  let supplierId=supplier?.supplierId || thread.supplierId || '';
  modal.querySelector('.as-head p').textContent=(live?'AI assistant':'Directory guide')+(supplier?' · '+supplier.name:'');
  function add(role,text,extra={}) {
    const row=document.createElement('section');row.className='as-'+role;
    const title=document.createElement('strong');title.textContent=role==='buyer'?'You':'thaiparts';
    const body=document.createElement('p');body.textContent=text;row.append(title,body);
    for(const s of extra.sources || []) {
      let url; try{url=new URL(s.url);}catch{continue;}
      if(!['http:','https:'].includes(url.protocol))continue;
      const a=document.createElement('a');a.href=url.href;a.rel='noopener noreferrer';a.target='_blank';a.textContent=s.label+' ↗';row.append(a);
    }
    for(const item of extra.actions||[]) {
      const button=document.createElement('button');button.type='button';button.textContent=item.label;
      button.onclick=()=>{closeDrawer(false);navigate(item.route)};row.append(button);
    }
    if(extra.notice){const note=document.createElement('small');note.textContent=extra.notice;row.append(note);}
    log.append(row);log.scrollTop=log.scrollHeight;
  }
  const messages=thread.messages;
  function suggestions() {
    const box=document.createElement('div');box.className='as-prompts';
    const prompts=supplier?['Which processes does this workshop offer?','Where are they based?','Is production capacity confirmed?']:['How do I prepare a Thai document?','Where is Jinpao based?','How do I compare quotes?'];
    for(const q of prompts){const b=document.createElement('button');b.type='button';b.textContent=q;b.onclick=()=>{field.value=live?b.textContent:q;form.requestSubmit()};box.append(b);}log.append(box);
  }
  for(const m of messages) add(m.role,m.text,m);
  if(!messages.length) suggestions();
  const button=form.querySelector('button');
  form.onsubmit=async event=>{
    event.preventDefault(); const question=field.value.trim();
    if(!question || button.disabled)return;
    log.querySelector('.as-prompts')?.remove();
    const history=messages.slice(-6).map(({role,text})=>({role,text}));
    add('buyer',question);messages.push({role:'buyer',text:question});field.value='';button.disabled=true;button.textContent='…';
    try{
      const result=await ask({question,supplierId,history});
      if(result.sources?.length===1){supplierId=result.sources[0].supplierId;thread.supplierId=supplierId;}
      add('assistant',result.answer,result); messages.push({role:'assistant',text:result.answer,...result});
    }catch(error){add('assistant',error.message);field.value=question;}
    finally{if(messages.length>30)messages.splice(0,messages.length-30);button.disabled=false;button.textContent='Ask';if(modal.isConnected && modal.contains(document.activeElement))field.focus();}
  };
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit();}};
  if(host){
    modal.classList.add('as-inline');
    modal.querySelector('.as-head button').remove();
    return;
  }
  modal.querySelector('.as-head button').onclick=()=>closeDrawer();
  modal.addEventListener('close',()=>modal.remove(),{once:true});
  document.body.append(modal);showDrawer(modal,trigger);field.focus();
}
