export const companyFields = [
  ['legalName','Registered company name (Thai)','text',200,true],
  ['englishName','Company or trading name (English)','text',200,false],
  ['registrationNumber','Thai company registration number','text',13,false],
  ['website','Company website','url',300,false],
  ['address','Factory street address','text',300,true],
  ['province','Province','text',80,true],
  ['postcode','Postal code','text',5,true],
  ['contact','Contact person','text',120,true],
  ['role','Role at the company','text',100,true],
  ['email','Business email','email',254,true],
  ['phone','Business telephone','tel',40,true]
];

export function businessFields(values={}) {
  const box=document.createElement('fieldset'), title=document.createElement('legend'), grid=document.createElement('div');
  title.textContent='Company details';grid.className='cap-fields';
  box.append(title,grid);
  for(const [key,name,type,length,required] of companyFields){
    const label=document.createElement('label'), input=document.createElement('input');
    label.append(document.createTextNode(name),document.createTextNode(required?' *':''));
    input.name=key;input.type=type;input.maxLength=length;input.required=required;input.value=values[key]||'';
    if(key==='postcode'||key==='registrationNumber'){input.inputMode='numeric';input.pattern=key==='postcode'?'[0-9]{5}':'[0-9]{13}';}
    if(key==='website')input.placeholder='https://';
    label.append(input);grid.append(label);
  }
  return box;
}

export const checkLabels={
  matched:'Active registration and company name matched',
  review:'Company record needs review',
  unavailable:'Registry unavailable · manual review pending',
  manual:'Registration evidence required'
};
