import { sampleReport } from './sample-report.mjs';

export const briefLimit = 8000;
export const customBriefHint = 'A custom brief needs live analysis. Start the server with OPENAI_API_KEY to analyse your own job, or load a bundled example.';
export const customFilesHint = 'Sample mode recognises the three original kiosk files. Start the server with OPENAI_API_KEY for live analysis of new or changed drawings.';

export function buyerBriefName(names) {
  const used = new Set(Array.from(names, name => name.toLowerCase()));
  let name = 'Buyer brief.txt';
  for (let i = 2; used.has(name.toLowerCase()); i++) name = 'Buyer brief (' + i + ').txt';
  return name;
}

export function sampleWithBrief(fixture, briefName = '') {
  const report = fixture.makeReport();
  if (briefName) {
    report.parts[0].questions.unshift('Which requirements need updating for the notes in ' + briefName +
      '? Open that source and review any changes across the parts before approval. Sample mode has kept the original drawing requirements.');
  }
  return report;
}

export const fixtures = {
  kiosk: {
    folder: 'buyer-upload',
    makeReport: sampleReport,
    files: [
      {name:'drawings-rev-a.pdf'},
      {name:'bill-of-materials.csv'},
      {name:'enquiry.txt'}
    ]
  }
};
