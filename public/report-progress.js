function item(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function showReportProgress(root, {screen, stage, files = [], parts = [], factories, mode, brief}) {
  let section = root.querySelector('.work-loading');
  if (!section || section.dataset.screen !== screen) {
    section = document.createElement('section');
    section.className = 'work-loading';
    section.dataset.screen = screen;
    const eyebrow = item('p', mode === 'sample' ? 'Sample project · Built with Codex' : 'Live analysis · Built with Codex');
    eyebrow.className = 'u-eyebrow';
    const bar = document.createElement('div');
    bar.className = 'loading-bar';
    bar.setAttribute('aria-hidden', 'true');
    bar.append(document.createElement('i'));
    const list = document.createElement('ol');
    for (let i = 0; i < 5; i++) {
      const line = document.createElement('li');
      const marker = item('span', '');
      marker.setAttribute('aria-hidden', 'true');
      const text = document.createElement('div');
      text.append(item('strong',''), item('small',''));
      line.append(marker, text);
      list.append(line);
    }
    section.setAttribute('role','status');
    section.append(eyebrow, item('h1', screen === 'analysing' ? 'Preparing your report.' : 'Preparing your shortlist.'), bar, list);
    root.replaceChildren(section);
  }
  const end = screen === 'analysing' ? 2 : 5;
  section.querySelector('.loading-bar').style.setProperty('--progress', (100 * stage / end) + '%');
  section.dataset.complete = String(stage >= end);
  const names = values => values.map(x => x.name).filter(Boolean).join(' · ');
  const fileCount = files.length;
  const fileLabel = fileCount ? (stage > 0 ? 'Read ' : 'Reading ') + fileCount + (fileCount === 1 ? ' file' : ' files')
    : brief ? (stage > 0 ? 'Read project brief' : 'Reading project brief') : 'Opening sample files';
  const rows = [
    [fileLabel, names(files)],
    [stage > 1 ? 'Found ' + parts.length + (parts.length === 1 ? ' part' : ' parts') : 'Identify the parts', names(parts)],
    [factories ? 'Checking ' + factories + ' Thai factories' : 'Checking Thai factories', 'Published processes, materials and capabilities'],
    ['Ranking the best matches', ''],
    ['Writing your shortlist', '']
  ];
  for (const [i, [label, detail]] of rows.entries()) {
    const line = section.querySelector('ol').children[i];
    const active = i === stage && stage < end;
    line.dataset.state = i < stage ? 'done' : active ? 'active' : 'pending';
    if (active) line.setAttribute('aria-current', 'step');
    else line.removeAttribute('aria-current');
    line.firstElementChild.textContent = i < stage ? '✓' : '';
    line.querySelector('strong').textContent = label;
    line.querySelector('small').textContent = detail;
  }
}

export async function readMatchResponse(response, onStage) {
  if (!response.headers.get('content-type')?.includes('application/x-ndjson')) return response.json();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      let end;
      while ((end = pending.indexOf('\n')) >= 0) {
        const event = JSON.parse(pending.slice(0, end));
        pending = pending.slice(end+1);
        if (event.error) throw new Error(event.error);
        if (event.project) return event.project;
        if (Number.isInteger(event.stage)) onStage(event.stage);
      }
    }
    throw new Error('The connection closed before the shortlist was ready. Please retry.');
  } finally {
    reader.releaseLock();
  }
}
