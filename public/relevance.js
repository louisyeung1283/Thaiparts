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
