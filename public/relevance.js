const technicalKinds = new Set([
  'material', 'process', 'assembly', 'inspection', 'thickness', 'bend_length', 'bend_count',
  'bend_angle', 'section_width', 'section_height', 'length', 'width', 'height', 'diameter',
  'radius', 'finish', 'tolerance', 'fit', 'runout', 'geometry_tolerance', 'roughness',
  'feature', 'hole_pattern', 'thread'
]);

export function technicalRelevance(part, findings) {
  const statuses = new Map(findings.map(f => [f.requirementId, f.status]));
  const counts = {supported:0, likely:0, ask:0, outside:0};
  let total = 0;
  for (const requirement of part.requirements) {
    if (!technicalKinds.has(requirement.kind)) continue;
    const status = statuses.get(requirement.id);
    if (status === 'reference') continue;
    counts[Object.hasOwn(counts, status) ? status : 'ask']++;
    total++;
  }
  const percent = total ? Math.round(100 * (counts.supported + counts.likely / 2) / total) : null;
  return {percent, total, ...counts};
}

// A buyer-visible what-if for precision machining. The signed-off report and the
// evidence used for supplier communications stay separate from these assumptions.
const routine = new Set(['length','height','width','diameter','radius','feature','hole_pattern','thread','tolerance','finish','roughness','fit']);
export function demoMachiningFit(part, candidate) {
  if (candidate.classification !== 'candidate' || candidate.findings.some(f => f.status === 'outside' || f.machineLimit)) return candidate;
  const claims = [...(candidate.summaryEvidence || []), ...candidate.findings.flatMap(f => f.evidence || [])];
  const evidence = claims.map(c => c.label || '').join(' ');
  const turns = /turning|lathe/i.test(evidence);
  const mills = /mill(?:ing)?|machining cent(?:re|er)|profiling|pocketing/i.test(evidence);
  if (!turns && !mills) return candidate;
  const rows = new Map(part.requirements.map(r => [r.id, r]));
  const records = {
    dimensions:'Example machining envelope: turned diameter up to 80 mm and part length up to 250 mm.',
    features:'Example tooling record: centre drilling, counterboring, edge breaks and stepped profiles.',
    finish:'Example finish record: machined faces down to Ra 0.8 µm.',
    tolerance:'Example quality record: general linear and angular tolerances checked against the drawing at setup.',
    fit:'Example inspection record: shaft journals checked with calibrated external micrometers.'
  };
  const profileRecords = new Set();
  let assumed = 0;
  const findings = candidate.findings.map(f => {
    const r = rows.get(f.requirementId);
    if (!r || !routine.has(r.kind) || !['likely','ask'].includes(f.status) || f.reasonCode || r.originalValue != null && String(r.value) !== String(r.originalValue)) return f;
    const spec = r.label + ' ' + r.value;
    if (/runout|flatness|straightness|concentric|perpendicular|parallelism|position tolerance|plating|anodi[sz]|coating|heat treat/i.test(spec)) return f;
    if ((r.kind === 'fit' || /\bH[67]\b/.test(spec)) && !(turns && /journal|shaft|stem/i.test(spec))) return f;
    if (/pocket|slot|keyway|flat\b|hole pattern|counterbor|tapp|drill/i.test(spec) && !mills) return f;
    const first = Number(String(r.value).replaceAll(',','').match(/\d+(?:\.\d+)?/)?.[0]);
    if (r.kind === 'roughness' && (!Number.isFinite(first) || first < 0.8)) return f;
    if (['diameter','width','length','height','radius'].includes(r.kind) && (!Number.isFinite(first) || !['mm','millimetres','millimeters'].includes(String(r.unit).toLowerCase()) || first > (r.kind === 'diameter' ? 80 : 250))) return f;
    if (r.kind === 'finish' && !/machined|deburr|chamfer|edges/i.test(spec)) return f;
    const category = ['diameter','height','width','length','radius'].includes(r.kind) ? 'dimensions'
      : r.kind === 'roughness' ? 'finish' : ['tolerance','fit'].includes(r.kind) ? r.kind : 'features';
    const record = records[category];
    profileRecords.add(record);
    assumed++;
    return {...f,status:'assumed',reason:record,evidence:[],questionEn:'',questionTh:''};
  });
  if (!assumed) return candidate;
  const relevance = technicalRelevance(part, findings.map(f => f.status === 'assumed' ? {...f,status:'supported'} : f));
  relevance.supported -= assumed;
  relevance.assumed = assumed;
  return {...candidate,findings,relevance,profileRecords:[...profileRecords]};
}
