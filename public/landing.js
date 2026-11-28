function partStudy(variant, image) {
  return `<div class="pf-part-study pf-study-${variant}" aria-hidden="true">
    <img class="pf-part-outline" src="${image}" alt="" draggable="false">
    <img class="pf-part-solid" src="${image}" alt="" draggable="false">
    <img class="pf-part-glint" src="${image}" alt="" draggable="false">
  </div>`;
}

export function mountLanding(root, {onUpload, onStart, onDraft, live = false, offline = false, files = [], brief = ''}) {
  root.innerHTML = `
    <div class="pf-landing">
      <section class="pf-hero" aria-labelledby="pf-hero-title">
          <svg class="pf-filter-defs" aria-hidden="true" width="0" height="0" focusable="false">
            <defs><filter id="pf-drawing-edges" color-interpolation-filters="sRGB">
              <feConvolveMatrix order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true"/>
              <feColorMatrix type="matrix" values="0 0 0 0 .96  0 0 0 0 .84  0 0 0 0 .58  1.6 1.6 1.6 0 0"/>
              <feComposite in2="SourceAlpha" operator="in"/>
            </filter></defs>
          </svg>
        ${partStudy('housing', '/assets/flanged-housing.webp')}
        ${partStudy('coupling', '/assets/turned-coupling.webp')}
        <div class="pf-hero-lead">
          <h1 id="pf-hero-title">Find a Thai manufacturer for your part.</h1>
          <p class="pf-hero-intro">Upload your drawings, compare workshops and request a quote in Thai or English.</p>
        </div>
        <form class="pf-composer" id="project-composer" aria-labelledby="pf-hero-title">
          <label class="pf-sr" for="project-brief">Project brief</label>
          <textarea id="project-brief" name="brief" rows="2" maxlength="8000" placeholder="Describe the parts you need, or drop your drawings here…"></textarea>
          <ul class="pf-composer-files" aria-label="Attached files"></ul>
          <div class="pf-composer-tools">
            <input id="project-files" type="file" multiple accept=".pdf,.csv,.txt" aria-label="Attach drawings, parts lists or specifications" hidden>
            <button class="pf-attach" type="button" data-action="attach" title="Attach PDF drawings, CSV parts lists or TXT specifications">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m8 12 6.5-6.5a3 3 0 0 1 4.2 4.2l-8.2 8.2a5 5 0 0 1-7.1-7.1l8-8"/><path d="m6.9 13.2 7.3-7.3"/></svg>
              Attach files
            </button>
            <span class="pf-formats">PDF, CSV, TXT</span>
            <button class="pf-start" type="submit" data-action="start" aria-label="Start project" title="Start project" disabled>
              Start project
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>
            </button>
          </div>
        </form>
        <p id="composer-feedback" class="pf-feedback" role="alert" hidden></p>
        <div class="pf-composer-meta">
          <p id="composer-mode"></p>
          <button class="pf-text-action" type="button" data-action="upload">Upload workspace <span aria-hidden="true">↗</span></button>
        </div>
        <button class="pf-motion-toggle" type="button" data-paused="false" aria-label="Pause animation" title="Pause animation">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true"><path class="pf-pause" d="M5 4h3v12H5zm7 0h3v12h-3z"/><path class="pf-play" d="m6 3 10 7-10 7z"/></svg>
        </button>
      </section>
      <section class="pf-how" id="how-it-works" aria-labelledby="pf-how-title">
        <h2 id="pf-how-title">How it works</h2>
        <div class="pf-steps">
          <div><div class="pf-figure pf-fig-report" aria-hidden="true"><span class="pf-sheet"><i class="pf-part-face"></i><i class="pf-ticks"></i></span></div><h3>Check the part report</h3><p>Check materials, dimensions and quantities against your drawings and parts list.</p></div>
          <div><div class="pf-figure pf-fig-shortlist" aria-hidden="true"><span class="pf-stack"><i></i><i></i><i></i></span></div><h3>Compare workshops</h3><p>Open a workshop to see what it can make and what you still need to ask.</p></div>
          <div><div class="pf-figure pf-fig-enquiry" aria-hidden="true"><span class="pf-sheet">EN</span><span class="pf-sheet" lang="th">ไทย</span></div><h3>Request a quote</h3><p>Choose the drawings to send with your Thai and English enquiry. Compare prices and lead times when suppliers reply.</p></div>
        </div>
      </section>
    </div>`;
  const motion = root.querySelector('.pf-motion-toggle');
  motion.addEventListener('click', () => {
    const paused = motion.dataset.paused !== 'true';
    motion.dataset.paused = String(paused);
    root.querySelector('.pf-hero').dataset.paused = String(paused);
    const label = paused ? 'Play animation' : 'Pause animation';
    motion.setAttribute('aria-label', label);
    motion.title = label;
  });
  const form = root.querySelector('#project-composer');
  const notes = root.querySelector('#project-brief');
  const picker = root.querySelector('#project-files');
  const submit = form.querySelector('[type="submit"]');
  const list = form.querySelector('.pf-composer-files');
  const feedback = root.querySelector('#composer-feedback');
  const attach = form.querySelector('[data-action="attach"]');
  const selected = [...files];
  let submitting = false;
  notes.value = brief;
  const privacy = root.querySelector('#composer-mode');
  const label = document.createElement('strong');
  label.textContent = 'Confidentiality. ';
  privacy.append(label, offline
    ? 'This demo runs in your browser. No files are sent to OpenAI or to workshops.'
    : (live ? 'Our drawing agent reads your brief and files. ' : '') + 'Workshops see only what you choose to share.');

  function notice(message) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }
  function updateSubmit() {
    submit.disabled = submitting || (!notes.value.trim() && !selected.length);
  }
  function changed() {
    updateSubmit();
    onDraft?.({files:[...selected], brief:notes.value});
  }
  function drawFiles() {
    list.replaceChildren();
    selected.forEach((file, index) => {
      const item = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'pf-file-name';
      name.textContent = file.name;
      name.title = file.name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + file.name);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        selected.splice(index, 1);
        notice('');
        drawFiles();
        changed();
        (list.querySelectorAll('button')[index] || list.querySelector('li:last-child button') || attach).focus();
      });
      item.append(name, remove);
      list.append(item);
    });
  }
  function addFiles(incoming) {
    const batch = [...incoming];
    if (!batch.length) return;
    const unsupported = batch.find(f => !/\.(pdf|csv|txt)$/i.test(f.name));
    if (unsupported) return notice('Choose PDF, CSV or TXT files. ' + unsupported.name + ' has a different file type.');
    const byName = new Map(selected.map(f => [f.name.toLowerCase(), f]));
    const repeated = new Set();
    for (const file of batch) {
      const key = file.name.toLowerCase();
      if (repeated.has(key)) return notice('Give each file a unique name before adding it.');
      byName.set(key, file);
      repeated.add(key);
    }
    const next = [...byName.values()];
    if (next.length > 12 || next.reduce((sum, f) => sum + f.size, 0) > 25 * 1024 * 1024) {
      return notice('Choose up to 12 files, with a combined size of up to 25 MiB.');
    }
    selected.splice(0, selected.length, ...next);
    drawFiles();
    notice('');
    changed();
  }
  notes.addEventListener('input', () => {notice(''); changed();});
  notes.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!submit.disabled) form.requestSubmit();
    }
  });
  attach.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {addFiles(picker.files); picker.value = '';});
  form.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    form.classList.add('is-dragging');
  });
  form.addEventListener('dragleave', event => {
    if (!form.contains(event.relatedTarget)) form.classList.remove('is-dragging');
  });
  form.addEventListener('drop', event => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    form.classList.remove('is-dragging');
    addFiles(event.dataTransfer.files);
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submitting = true;
    updateSubmit();
    notice('');
    try { await onStart({files:[...selected], brief:notes.value}); }
    catch (error) { notice(error.message || 'Could not open the project. Please try again.'); }
    finally { submitting = false; updateSubmit(); }
  });
  root.querySelector('[data-action="upload"]').addEventListener('click', onUpload);
  drawFiles();
  updateSubmit();
}
