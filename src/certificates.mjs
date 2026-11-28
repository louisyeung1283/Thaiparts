import {certificateRules,certificateTypes} from '../public/certificates.js';
function invalid(message){throw Object.assign(new Error(message),{status:422});}

export function acceptedCertificates(items=[]){
  if(!Array.isArray(items)||items.length>certificateRules.count)invalid('Attach up to 5 certificates.');
  let total=0;
  return items.map(item=>{
    const name=item?.name;
    if(typeof name!=='string'||name.length>220||/[\\/\u0000-\u001f]/.test(name))invalid('Choose a valid certificate filename.');
    const extension=name.split('.').pop().toLowerCase();
    if(!Object.hasOwn(certificateTypes,extension))invalid('Choose a PDF, PNG or JPEG certificate.');
    const encoded=item.data;
    if(typeof encoded!=='string'||!encoded.length||encoded.length>4*Math.ceil(certificateRules.fileBytes/3))invalid('Choose a certificate file up to 5 MiB.');
    const bytes=Buffer.from(encoded,'base64');
    total+=bytes.length;
    if(!bytes.length||bytes.length>certificateRules.fileBytes||total>certificateRules.totalBytes||bytes.toString('base64')!==encoded)invalid('Check the certificate contents and size.');
    const mime=certificateTypes[extension];
    const signature=mime==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':
      mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):
      bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
    if(!signature)invalid('The certificate contents do not match the file type.');
    return {name,mime,size:bytes.length,status:'pending_review',data:encoded};
  });
}
