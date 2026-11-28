// Capitals, rounded from the UK PCGN Thailand Toponymic Factfile (2024).
// The directory identifies provinces, so these are deliberately regional estimates.
const capitals = {
  Bangkok: [13.75, 100.52], 'Samut Prakan': [13.58, 100.58], Chonburi: [13.36, 100.98],
  'Samut Sakhon': [13.55, 100.27], 'Nakhon Pathom': [13.82, 100.05],
  'Phra Nakhon Si Ayutthaya': [14.35, 100.57], Rayong: [12.67, 101.27],
  'Pathum Thani': [14.05, 100.48], Chachoengsao: [13.68, 101.07]
};
// Bangkok (Khlong Toei), and Laem Chabang (NGA Sailing Directions, Pub. 161).
const containerPorts = [['Bangkok Port',13.70,100.58], ['Laem Chabang Port',13.0833,100.8833]];

export function nearestContainerPort(province) {
  if (!Object.hasOwn(capitals, province)) return null;
  const [lat, lon] = capitals[province];
  const rad = Math.PI / 180;
  const options = containerPorts.map(([name, y, x]) => {
    const a = Math.sin((y-lat)*rad/2)**2 + Math.cos(lat*rad)*Math.cos(y*rad)*Math.sin((x-lon)*rad/2)**2;
    return {name, km:12742*Math.asin(Math.sqrt(a))};
  }).sort((a,b) => a.km-b.km);
  return {name:options[0].name, km:5*Math.round(options[0].km/5)};
}

export function matchLabel(score, classification) {
  if (classification !== 'candidate' || score.outside || score.percent == null) return 'Possible match';
  if (score.percent >= 75) return 'Great match';
  return (score.supported >= 2 || score.percent >= 40) ? 'Good match' : 'Possible match';
}
