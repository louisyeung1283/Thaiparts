import {acceptedCertificates} from './certificates.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {companyFields} from '../public/business.js';

const registry='https://openapi.dbd.go.th/api/v1/juristic_person/';
const normal=name=>String(name||'').normalize('NFKC').replace(/[\s.,()]/gu,'').toLowerCase();
function invalid(message){throw Object.assign(new Error(message),{status:422});}

export function validateRegistration(input){
  const company={};
  for(const [key,label,,length,required] of companyFields){
    const value=input?.company?.[key]??'';
    if(typeof value!=='string'||value.length>length||(required&&!value.trim()))invalid('Check this field: '+label);
    company[key]=value.trim();
  }
  if(company.registrationNumber&&!/^\d{13}$/.test(company.registrationNumber))invalid('Enter a 13-digit company registration number.');
  if(!/^\d{5}$/.test(company.postcode)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(company.email)||!/^\+?[\d ()-]{7,39}$/.test(company.phone))invalid('Check the postal code, email and telephone.');
  if(company.website){let url;try{url=new URL(company.website);}catch{}if(!url||!['https:','http:'].includes(url.protocol))invalid('Enter the full company website address.');}
  if(!Array.isArray(input.records)||!input.records.length||input.records.length>20)invalid('Include at least one manufacturing process.');
  const fields={process:120,machine:160,materials:200,limits:240,tolerance:240,batch:120};
  const records=input.records.map(row=>{
    const record={};
    for(const [key,max] of Object.entries(fields)){
      const v=row?.[key]??'';if(typeof v!=='string'||v.length>max)invalid('Check the capability fields.');
      record[key]=v.trim();
    }
    if(!record.process)invalid('Include at least one manufacturing process.');
    return record;
  });
  return {company,records,certificates:acceptedCertificates(input.certificates)};
}

export async function checkRegistration(company,lookup=fetch){
  if(!company.registrationNumber)return {status:'manual'};
  const url=registry+company.registrationNumber, checkedAt=new Date().toISOString();
  const result={source:url,checkedAt,status:'unavailable'};
  try{
    const response=await lookup(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000),redirect:'error'});
    if(!response.ok)return result;
    const body=await response.json();
    if(String(body?.status?.code)!=='1000'||!Array.isArray(body.data))return result;
    const record=body.data.map(item=>item?.['cd:OrganizationJuristicPerson']).find(p=>p?.['cd:OrganizationJuristicID']===company.registrationNumber);
    const name=record?.['cd:OrganizationJuristicNameTH'],status=record?.['cd:OrganizationJuristicStatus'];
    if(!name||!status)return {...result,status:'review'};
    return {...result,status:normal(company.legalName)===normal(name)&&status.trim()==='ยังดำเนินกิจการอยู่'?'matched':'review',registryName:name,registryStatus:status};
  }catch{return result;}
}

const inflight=new Map();
export async function registerManufacturer(input,lookup=fetch){
  const data=validateRegistration(input);
  const id=input.requestId;
  if(typeof id!=='string'||!(/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)))invalid('Open the registration form and try again.');
  const fingerprint=JSON.stringify(data);
  if(inflight.has(id)){
    const running=inflight.get(id);
    if(running.fingerprint!==fingerprint)invalid('Reopen the form to submit different company details.');
    return running.promise;
  }
  const dir=path.join(process.env.THAIPARTS_PROFILE_DIR||fileURLToPath(new URL('../var/manufacturers/',import.meta.url)),'applications');
  const file=path.join(dir,id+'.json');
  const receipt=entry=>({reference:entry.reference,check:entry.check,status:'pending_review'});
  const submit=async()=>{
    try{
      const old=JSON.parse(await readFile(file,'utf8'));
      if(JSON.stringify({company:old.company,records:old.records,certificates:old.certificates||[]})!==fingerprint)invalid('Reopen the form to submit different company details.');
      return receipt(old);
    }catch(e){if(e.code!=='ENOENT')throw e;}
    const entry={...data,reference:'TP-'+randomUUID().slice(0,8).toUpperCase(),submittedAt:new Date().toISOString(),check:await checkRegistration(data.company,lookup),status:'pending_review'};
    await mkdir(dir,{recursive:true});
    await writeFile(file,JSON.stringify(entry),{flag:'wx',mode:0o600});
    return receipt(entry);
  };
  const promise=submit();inflight.set(id,{fingerprint,promise});
  try{return await promise;}finally{inflight.delete(id);}
}
