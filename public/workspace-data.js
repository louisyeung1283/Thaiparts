import {normalizeRecord,partScopeKey} from './quote-data.js';

export function mergeWorkspace(current, patch, report, review, sharedScope) {
  if (!patch || Array.isArray(patch) || typeof patch !== 'object' || !Object.keys(patch).length || Object.keys(patch).some(key=>!['quotations','capacity'].includes(key))) throw new Error('Send a quotation or a capacity update.');
  const result={quotations:[...(current?.quotations || [])],capacity:[...(current?.capacity || [])]};
  for (const [kind, rows] of Object.entries(patch)) {
    if (!Array.isArray(rows) || rows.length>25 || !rows.length) throw new Error('Save between one and 25 updates.');
    for (const input of rows) {
      const record=normalizeRecord(kind,input);
      const part=report?.parts.find(p=>p.id===record.partId);
      const checked=review?.parts.find(p=>p.partId===record.partId);
      if (!part || !checked || ![...checked.candidates,...checked.others].some(s=>s.supplierId===record.supplierId)) throw new Error('Choose a reviewed supplier and part.');
      record.scopeKey=sharedScope || partScopeKey(part);
      const existing=result[kind].findIndex(r=>r.partId===record.partId && r.supplierId===record.supplierId);
      if(existing<0)result[kind].push(record);
      else result[kind][existing]=record;
    }
  }
  return result;
}
