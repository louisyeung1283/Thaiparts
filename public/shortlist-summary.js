export function matchLabel(score, classification) {
  if (classification !== 'candidate' || score.outside || score.percent == null) return 'Possible match';
  if (score.percent >= 75) return 'Great match';
  return (score.supported >= 2 || score.percent >= 40) ? 'Good match' : 'Possible match';
}
