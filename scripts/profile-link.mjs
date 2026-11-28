import {readFile} from 'node:fs/promises';
import {issueProfileKey} from '../src/manufacturer-picture.mjs';
const [id,base='http://127.0.0.1:4173']=process.argv.slice(2);
const suppliers=JSON.parse(await readFile(new URL('../outputs/thai-sourcing/suppliers.json',import.meta.url)));
if(!suppliers.some(s=>s.supplier_id===id)) throw new Error('Use a directory ID such as TH-14.');
const url=new URL('/manufacturer.html',base);
url.hash=id+'.'+await issueProfileKey(id);
console.log(url.href);
