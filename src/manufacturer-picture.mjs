import {mkdir,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const directory = process.env.THAIPARTS_PROFILE_DIR || fileURLToPath(new URL('../var/manufacturers/',import.meta.url));
const digest = token => createHash('sha256').update(token).digest();
async function save(file,bytes) {
  await mkdir(directory,{recursive:true});
  const dest=path.join(directory,file), temp=dest+'.'+randomUUID()+'.tmp';
  try { await writeFile(temp,bytes,{mode:0o600}); await rename(temp,dest); }
  finally { await rm(temp,{force:true}); }
}
export async function issueProfileKey(id) {
  if (!/^TH-\d{2}$/.test(id)) throw new Error('Invalid manufacturer ID.');
  const token=randomBytes(32).toString('hex');
  await save(id+'.key',digest(token));
  return token;
}
export async function manufacturerPicture(req,res,{id,suppliers,json,readBody}) {
  if (!suppliers.some(s=>s.supplier_id===id)) return json(res,404,{error:'Unknown manufacturer.'});
  const picture=path.join(directory,id+'.png');
  if (req.method==='GET') {
    let bytes;
    try {bytes=await readFile(picture);} catch(e) {
      if(e.code!=='ENOENT') throw e;
      if (new URL(req.url,'http://localhost').searchParams.get('card') === '1') {
        res.writeHead(204,{'Cache-Control':'no-store'});return res.end();
      }
      res.writeHead(302,{Location:'/assets/manufacturer-avatar.svg','Cache-Control':'no-store'});return res.end();
    }
    res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-cache'});return res.end(bytes);
  }
  if(req.method!=='POST') return json(res,405,{error:'Unsupported profile action.'});
  if(!await authorized(req,id)) return json(res,403,{error:'Use your current manufacturer profile link.'});
  if(req.headers['content-type']==='application/json') {
    const body=await readBody(req,128);
    if(body.toString()!=='{"remove":true}') return json(res,422,{error:'Unknown profile change.'});
    await rm(picture,{force:true});
  } else {
    const data=await readBody(req,512*1024);
    if(req.headers['content-type']!=='image/png' || data.length<45 || !data.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) ||
        data.toString('ascii',12,16)!=='IHDR' || data.readUInt32BE(16)!==256 || data.readUInt32BE(20)!==256 ||
        data.toString('ascii',data.length-8,data.length-4)!=='IEND') return json(res,422,{error:'Choose a valid profile image.'});
    await save(id+'.png',data);
  }
  return json(res,200,{saved:true});
}

async function authorized(req,id) {
  const token=/^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization||'')?.[1];
  const key=token && await readFile(path.join(directory,id+'.key')).catch(e=>{if(e.code!=='ENOENT')throw e;});
  return Boolean(key && timingSafeEqual(key,digest(token)));
}

const fieldSizes = {process:120,machine:160,materials:200,limits:240,tolerance:240,batch:120};
const updating = new Set();
const blankProfile = () => ({revision:0,updatedAt:null,records:[]});

export async function loadCapabilities(id) {
  try {return JSON.parse(await readFile(path.join(directory,id+'.capabilities.json'),'utf8'));}
  catch(error){if(error.code==='ENOENT')return blankProfile();throw error;}
}

export async function manufacturerCapabilities(req,res,{id,suppliers,json,readBody}) {
  const supplier=suppliers.find(s=>s.supplier_id===id);
  if(!supplier)return json(res,404,{error:'Unknown manufacturer.'});
  if(req.method==='GET') return json(res,200,await loadCapabilities(id));
  if(req.method!=='POST')return json(res,405,{error:'Unsupported profile action.'});
  if(!await authorized(req,id))return json(res,403,{error:'Use your current private workshop link.'});
  const raw=await readBody(req,100*1024);
  let input;
  try {input=JSON.parse(raw.toString('utf8'));} catch{return json(res,400,{error:'Invalid profile data.'});}
  if(!Array.isArray(input?.records)||input.records.length>20||!Number.isSafeInteger(input.revision))
    return json(res,422,{error:'Choose up to 20 processes per profile.'});
  const records=[];
  for(const row of input.records){
    const record={};
    for(const [key,max] of Object.entries(fieldSizes)){
      const value=row?.[key]??'';
      if(typeof value!=='string'||value.length>max)return json(res,422,{error:'Check the '+key+' field.'});
      record[key]=value.trim();
    }
    if(!record.process)return json(res,422,{error:'Each entry needs a process name.'});
    records.push(record);
  }
  if(updating.has(id))return json(res,409,{error:'Another edit is being saved. Reload before editing again.'});
  updating.add(id);
  try {
    const current=await loadCapabilities(id);
    if(current.revision!==input.revision)return json(res,409,{error:'This profile has changed. Reload to see the latest version.'});
    const profile={revision:current.revision+1,updatedAt:new Date().toISOString(),records};
    await save(id+'.capabilities.json',JSON.stringify(profile));
    supplier.workshopProfile=profile;
    return json(res,200,profile);
  } finally {updating.delete(id);}
}
