const quoteNumbers = ['quantity', 'unitPrice', 'tooling', 'freight', 'otherCosts', 'leadDays'];
export const costLabels = {unitPrice: 'unit price', tooling: 'tooling', freight: 'freight', otherCosts: 'other charges'};
const dayMillis = 86400000;
export const todayISO = () => new Date().toISOString().slice(0, 10);

export function partScopeKey(part) {
  if (!part?.id) throw new Error('A part is required to identify the approved scope.');
  const text = x => String(x ?? '').trim();
  const fields = (part.requirements || []).map(r => [r.id,r.kind,r.label,r.value,r.unit].map(text));
  fields.sort((a,b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const scope = JSON.stringify([text(part.id),text(part.name),text(part.revision),fields]);
  // FNV-1a 64-bit identifies edits without copying the buyer's requirements into every quote.
  let hash = 14695981039346656037n;
  for (const byte of new TextEncoder().encode(scope)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 1099511628211n);
  return 'q1-' + hash.toString(16).padStart(16,'0');
}

export function scopeStatus(record, currentKey) {
  if (!record) return 'missing';
  if (!currentKey || !record.scopeKey) return 'unknown';
  return record.scopeKey === currentKey ? 'current' : 'changed';
}

function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

export function amount(value, whole = false) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || (whole && !Number.isSafeInteger(n))) return null;
  return n;
}

function currencyCode(value) {
  const code = String(value || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) && (!Intl.supportedValuesOf || Intl.supportedValuesOf('currency').includes(code)) ? code : '';
}

function textField(record, key, maxLength, required = false) {
  const raw = record[key];
  if (raw == null && !required) return '';
  if (typeof raw !== 'string' || raw.trim().length > maxLength || (required && !raw.trim())) {
    throw new Error('Enter a valid ' + key + ' (up to ' + maxLength + ' characters).');
  }
  return raw.trim();
}

export function normalizeRecord(kind, record, today = todayISO()) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error('Invalid supplier record.');
  const isQuote = kind === 'quotations';
  if (!isQuote && kind !== 'capacity') throw new Error('Unknown supplier record type.');
  const fields = isQuote ? quoteNumbers : ['units','leadDays'];
  const start = isQuote ? 'quotedOn' : 'reportedOn';
  const cleaned = {
    partId:textField(record,'partId',240,true), supplierId:textField(record,'supplierId',120,true),
    source:textField(record,'source',300,true), [start]:textField(record,start,10,true),
    validUntil:textField(record,'validUntil',10)
  };
  if (!validDay(cleaned[start]) || cleaned[start] > today) throw new Error('Enter the supplier’s date today or earlier.');
  if (cleaned.validUntil && (!validDay(cleaned.validUntil) || cleaned.validUntil < cleaned[start])) {
    throw new Error('The end date must be on or after the supplier’s date.');
  }
  for (const field of fields) {
    const raw = record[field];
    cleaned[field] = amount(raw, ['units','leadDays','quantity'].includes(field));
    if ((raw != null && raw !== '' && cleaned[field] === null) || (field === 'quantity' && cleaned[field] === 0)) {
      throw new Error('Enter a valid value for ' + field + '.');
    }
  }
  if (isQuote) {
    const currency = textField(record,'currency',3);
    cleaned.currency = currencyCode(currency);
    if (currency && !cleaned.currency) throw new Error('Enter a recognised three-letter currency code.');
    cleaned.deliveryTerms = textField(record,'deliveryTerms',180);
    if (quoteNumbers.every(k => cleaned[k] === null)) throw new Error('Enter at least one quoted number, such as a price or lead time.');
  } else {
    cleaned.period = textField(record,'period',10);
    if (cleaned.period && !['week','month'].includes(cleaned.period)) throw new Error('Choose a weekly or monthly production period.');
    if ((cleaned.units === null) !== !cleaned.period) throw new Error('Enter both available pieces and the production period.');
    if (cleaned.units === null && cleaned.leadDays === null) throw new Error('Enter available output or a supplier lead time.');
  }
  return cleaned;
}

export function normalizeQuotation(record = {}) {
  const quote = {...record, currency: currencyCode(record.currency)};
  for (const key of quoteNumbers) quote[key] = amount(record[key], key === 'quantity' || key === 'leadDays');
  if (quote.quantity === 0) quote.quantity = null;
  const missing = Object.keys(costLabels).filter(key => quote[key] === null);
  if (!quote.quantity) missing.push('quantity');
  if (!quote.currency) missing.push('currency');
  const calculated = missing.length ? null : quote.quantity * quote.unitPrice + quote.tooling + quote.freight + quote.otherCosts;
  const total = Number.isFinite(calculated) ? calculated : null;
  return {...quote, missing, total, effectiveUnitPrice: total == null ? null : total / quote.quantity};
}

export function quoteValidity(record, today) {
  if (!validDay(record.quotedOn) || record.quotedOn > today) return 'Quote date unconfirmed';
  if (!validDay(record.validUntil)) return 'Expiry unconfirmed';
  if (record.validUntil < record.quotedOn) return 'Check quote dates';
  return record.validUntil < today ? 'Expired' : 'Within validity';
}

export function comparisonBasis(records, today = todayISO(), currentKey) {
  if (currentKey && records.some(r => r && scopeStatus(r,currentKey) !== 'current')) {
    return 'Reconfirm the quoted figures against the current part before comparing order totals.';
  }
  if (records.length < 2 || records.some(r => !r)) return 'Enter a quotation for each supplier to compare this order.';
  const normalized = records.map(normalizeQuotation);
  if (normalized.some(q => q.total === null)) return 'An order total needs a quantity, currency and every cost line.';
  if (new Set(normalized.map(q => q.currency)).size > 1) return 'Different currencies. Request quotes in a common currency.';
  if (new Set(normalized.map(q => q.quantity)).size > 1) return 'Different order quantities. Ask for the same price break.';
  const terms = normalized.map(q => String(q.deliveryTerms || '').trim().toLowerCase().replace(/\s+/g, ' '));
  if (terms.some(t => !t) || new Set(terms).size > 1) return 'Confirm the same delivery terms and named place for every quote.';
  if (normalized.some(q => quoteValidity(q, today) !== 'Within validity')) return 'Confirm quotation dates and validity before comparing totals.';
  return 'Same quantity, currency and delivery terms. The order totals include all recorded charges.';
}

export function capacityStatus(record, today = todayISO(), currentKey) {
  if (!record) return {status:'unknown', label:'Awaiting supplier update'};
  if (currentKey && scopeStatus(record,currentKey) !== 'current') {
    return {status:'reconfirm', label:record.scopeKey ? 'Part changed · reconfirm output' : 'Part version unknown · reconfirm output'};
  }
  if (!validDay(record.reportedOn) || record.reportedOn > today || !String(record.source || '').trim()) {
    return {status:'unknown', label:'Date or source unconfirmed'};
  }
  if (record.validUntil && (!validDay(record.validUntil) || record.validUntil < record.reportedOn)) {
    return {status:'unknown', label:'Check availability dates'};
  }
  if (record.validUntil && record.validUntil < today) return {status:'stale', label:'Expired · reconfirm'};
  const age = (Date.parse(today) - Date.parse(record.reportedOn)) / dayMillis;
  if (!record.validUntil && age > 30) return {status:'stale', label:'Over 30 days old · reconfirm'};
  if (amount(record.units, true) === null || !['week', 'month'].includes(record.period)) {
    return {status:'unknown', label:'Available output unconfirmed'};
  }
  if (!record.validUntil) return {status:'unbounded', label:'Reported · end date unknown'};
  return {status:'reported', label:'Within reported window'};
}
