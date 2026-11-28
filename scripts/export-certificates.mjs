import {readFile,readdir,mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const [reference,output]=process.argv.slice(2);
if(!/^TP-[0-9A-F]{8}$/.test(reference||'')||!output)throw new Error('Use: node scripts/export-certificates.mjs TP-XXXXXXXX PRIVATE_OUTPUT_FOLDER');
const root=process.env.THAIPARTS_PROFILE_DIR||fileURLToPath(new URL('../var/manufacturers/',import.meta.url));
const folder=path.join(root,'applications');
let submission;
for(const name of await readdir(folder)){
  if(!name.endsWith('.json'))continue;
  const item=JSON.parse(await readFile(path.join(folder,name),'utf8'));
  if(item.reference===reference){
    if(submission)throw new Error('More than one application has this reference. Inspect the private application records.');
    submission=item;
  }
}
if(!submission)throw new Error('Application not found.');
const certs=submission.certificates||[];
if(certs.length){
  await mkdir(output,{recursive:true,mode:0o700});
  const dest=await mkdtemp(path.join(output,reference+'-'));
  for(const [i,c] of certs.entries()){
    const extension={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[c.mime];
    if(!extension)throw new Error('Unrecognised stored certificate type.');
    await writeFile(path.join(dest,'certificate-'+(i+1)+'.'+extension),Buffer.from(c.data,'base64'),{flag:'wx',mode:0o600});
    console.log((i+1)+'. '+c.name+' ('+c.status+')');
  }
  console.log(dest);
}else console.log('No certificates attached.');
