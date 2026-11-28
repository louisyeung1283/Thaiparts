export function integerValue(value) {
  const text = String(value ?? '').trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return null;
  const number = Number(text.replaceAll(',', ''));
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function quantityFields(part) {
  return Object.fromEntries(part.requirements
    .filter(r => ['sets', 'units_per_set', 'quantity'].includes(r.kind))
    .map(r => [r.kind, r]));
}

export function quantityError(part) {
  const fields = quantityFields(part);
  const values = Object.fromEntries(Object.entries(fields).map(([kind, req]) => [kind, integerValue(req.value)]));
  if (Object.values(values).includes(null)) return 'Use positive whole numbers for the batch quantities.';
  const {sets, units_per_set, quantity} = values;
  if (sets && units_per_set && quantity && sets * units_per_set !== quantity) {
    return 'Total units must equal sets × units per set. Adjust the batch quantities before approval.';
  }
  return '';
}
