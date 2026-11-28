import { integerValue, quantityFields, quantityError } from './quantity.js'
import { openThaiSpecification } from './specification.js'

const groupNames = {
  specification: 'Drawing specification',
  batch: 'Batch and assembly',
  order: 'Delivery and commercial terms',
}

const batchKinds = new Set(['sets', 'units_per_set', 'quantity', 'assembly'])
const orderKinds = new Set(['delivery_city', 'delivery_date', 'lead_time', 'budget', 'unit_price', 'substitution', 'commercial'])
const fieldOrder = ['runout', 'fit', 'bend_length', 'length', 'width', 'material', 'thickness', 'bend_count', 'bend_angle', 'section_width', 'section_height', 'radius', 'process', 'finish', 'tolerance', 'sets', 'units_per_set', 'quantity']

export function revisionLabel(revision) {
  const value = String(revision ?? '').trim()
  return !value || /^unspecified$/i.test(value) ? 'Revision unspecified' : 'Rev ' + value
}

export function focalRequirement(part) {
  for (const kind of ['bend_length', 'runout', 'fit', 'thickness']) {
    const requirement = part.requirements.find(r => r.kind === kind)
    if (requirement) return requirement
  }
  return part.requirements.find(r => /\.pdf$/i.test(r.source?.file)) || part.requirements[0]
}

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function button(className, label, action) {
  const node = element('button', className, label)
  node.type = 'button'
  node.addEventListener('click', action)
  return node
}

function originalValue(requirement) {
  return requirement.originalValue ?? requirement.value
}

function setValue(requirement, value) {
  const original = originalValue(requirement)
  requirement.value = value
  if (value === original) delete requirement.originalValue
  else requirement.originalValue = original
}

function formatValue(value, unit) {
  return [value, unit].filter(Boolean).join(' ')
}

function sourceUrl(value) {
  if (!value) return null
  try {
    const url = new URL(value, document.baseURI)
    if (url.origin === location.origin && ['http:', 'https:', 'blob:'].includes(url.protocol)) return url
  } catch { /* Missing source or an invalid URL */ }
  return null
}

function parseCsv(text) {
  const rows = []
  let row = [], field = '', quoted = false
  text = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted && char === '"' && text[i + 1] === '"') { field += '"'; i++ }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(field); field = '' }
    else if ((char === '\r' || char === '\n') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []; field = ''
    } else field += char
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

function citationNumber(location, type) {
  return Number(String(location).match(new RegExp('(?:' + type + ')[.\\s:#-]*(\\d+)', 'i'))?.[1]) || 1
}

function csvPreview(text, rowNumber) {
  const rows = parseCsv(text)
  const wrap = element('div', 'pr-table-wrap')
  const table = element('table', 'pr-table')
  table.setAttribute('aria-label', 'Bill of materials')
  const header = element('tr')
  header.append(element('th', '', 'Row'))
  for (const name of rows[0] ?? []) header.append(element('th', '', name))
  const head = element('thead')
  head.append(header)
  table.append(head)
  const body = element('tbody')
  rows.forEach((cells, i) => {
    if (!i || Math.abs(i + 1 - rowNumber) > 8) return
    const row = element('tr', i + 1 === rowNumber ? 'pr-cited-row' : '')
    row.append(element('th', '', String(i + 1)))
    for (const cell of cells) row.append(element('td', '', cell))
    body.append(row)
  })
  table.append(body)
  wrap.append(table)
  return wrap
}

function textPreview(text, lineNumber) {
  const lines = text.split(/\r\n|\n|\r/)
  const view = element('div', 'pr-text-view')
  lines.forEach((line, i) => {
    if (Math.abs(i + 1 - lineNumber) > 12) return
    const row = element('div', i + 1 === lineNumber ? 'pr-line pr-cited-row' : 'pr-line')
    row.append(element('span', 'pr-line-number', String(i + 1)), element('span', '', line || ' '))
    view.append(row)
  })
  return view
}

export function mountReport(root, {report, files, mode, onApprove, onBack, onChange, fileUrl}) {
  const draft = structuredClone(report)
  let partIndex = 0, section = 'requirements', currentSource, selectedRequirement, requestNo = 0
  const cachedFiles = new Map()
  const controls = new Map()
  let approvalPending = false

  const screen = element('section', 'pr-screen')
  const header = element('div', 'pr-intro')
  const heading = element('div')
  const back = button('pr-back', '←  Back to uploads', onBack)
  const title = element('h1', 'pr-heading', 'Manufacturing report')
  const intro = element('p', 'pr-subtitle')
  intro.append(element('span', '', draft.title), element('span', 'pr-mode', mode === 'sample' ? 'Sample analysis' : 'Live analysis'))
  heading.append(back, title, intro)
  const approve = button('pr-primary', 'Approve & compare factories  →', approveReport)
  const actions = element('div', 'pr-document-actions')
  const specification = button('pr-spec-open', 'Thai specification', () => openThaiSpecification(draft, {fileUrl}))
  actions.append(specification, approve)
  header.append(heading, actions)
  const partNav = element('nav', 'pr-part-nav')
  partNav.setAttribute('aria-label', 'Choose a part')
  const switcher = element('div', 'pr-parts-switcher')
  const overview = element('details', 'pr-overview')
  const overviewTitle = element('summary', '', 'Project parts')
  overviewTitle.append(element('span', 'pr-part-count', String(draft.parts.length)))
  const table = element('table', 'pr-overview-table')
  table.setAttribute('aria-label', 'Part requirements overview')
  const columns = ['Part / drawing', 'Material', 'Quantity', 'Finish', 'Buyer review']
  const headings = table.createTHead().insertRow()
  for (const title of columns) {
    const th = element('th', '', title)
    th.scope = 'col'; headings.append(th)
  }
  const rows = table.createTBody()
  overview.append(overviewTitle, table)
  switcher.append(overview, partNav)
  const body = element('div', 'pr-body')
  const editor = element('div', 'pr-editor')
  const viewer = element('aside', 'pr-viewer')
  viewer.setAttribute('aria-label', 'Original source')
  body.append(editor, viewer)
  const feedback = element('p', 'pr-feedback')
  feedback.setAttribute('role', 'alert')
  const sourceNotice = element('aside', 'pr-brief-note')
  screen.append(header)
  const sampleBrief = mode === 'sample' && files.find(file => file.name === 'Buyer brief.txt')
  if (sampleBrief) {
    const note = element('aside', 'pr-brief-note')
    note.append(element('span', '', 'Your brief is attached. Apply any changes to the sample requirements before approval.'))
    note.append(button('pr-brief-open', 'Read your brief', () => {
      selectedRequirement = undefined
      currentSource = {file:sampleBrief.name, location:'Line 1'}
      highlight(); renderSource()
      viewer.scrollIntoView({block:'nearest'})
    }))
    screen.append(note)
  }
  screen.append(sourceNotice, feedback, switcher, body)
  root.replaceChildren(screen)

  function renderNav() {
    partNav.replaceChildren()
    draft.parts.forEach((part, i) => {
      const tab = button('pr-part', '', () => {
        partIndex = i
        currentSource = undefined
        selectedRequirement = undefined
        render()
      })
      tab.setAttribute('aria-pressed', String(i === partIndex))
      tab.append(element('span', 'pr-part-id', part.id), element('span', '', part.name), element('span', 'pr-revision', revisionLabel(part.revision)))
      partNav.append(tab)
    })
  }

  function openPartSetup(index, requirement, questionTopic = null) {
    partIndex = index
    const part = draft.parts[index]
    currentSource = undefined
    selectedRequirement = undefined
    section = requirement ? 'requirements' : 'questions'
    overview.open = false
    render()
    if (requirement) {
      const input = controls.get(requirement.id)?.input || editor.querySelector('[data-source-check="' + CSS.escape(requirement.id) + '"] select')
      input?.focus()
    } else {
      const match = questionTopic ? part.questions.findIndex(question => questionTopic.test(question)) : 0
      const notes = editor.querySelectorAll('.pr-note-input')
      const field = notes[match] || notes[0] || editor.querySelector('.pr-add')
      field?.focus()
    }
  }

  function renderOverview() {
    rows.replaceChildren()
    draft.parts.forEach((part, i) => {
      const material = part.requirements.filter(r => r.kind === 'material')
      const quantity = quantityFields(part).quantity
      const finishes = part.requirements.filter(r => r.kind === 'finish' || r.kind === 'roughness')
      const questions = part.questions.filter(q => q.trim()).length
      const empty = part.requirements.find(r => !r.value.trim())
      const badQuantity = quantityError(part)
      const missingTopic = !quantity ? /how many|quantit|batch size/i : !material.length ? /material|grade|alloy/i : !finishes.length ? /finish|surface|roughness/i : null
      function review() {
        const target = empty || (badQuantity && (quantity || quantityFields(part).sets))
        if (target) openPartSetup(i, target)
        else if (missingTopic || questions) openPartSetup(i, null, missingTopic)
        else openPartSetup(i, material[0] || focalRequirement(part))
      }
      const row = rows.insertRow()
      row.dataset.part = part.id
      row.classList.toggle('pr-current-part', i === partIndex)
      const name = button('pr-overview-name', part.name, review)
      const identity = row.insertCell()
      identity.append(name, element('small', '', part.id + ' · ' + revisionLabel(part.revision)))
      const fields = [
        [material, 'Ask buyer', /material|grade|alloy/i],
        [quantity ? [quantity] : [], 'Ask buyer', /how many|quantit|batch size/i],
        [finishes, 'Not specified', /finish|surface|roughness/i],
      ]
      fields.forEach(([requirements, fallback, topic], fieldIndex) => {
        const cell = row.insertCell()
        cell.dataset.label = columns[fieldIndex + 1]
        if (!requirements.length) {
          cell.append(button('pr-overview-gap', fallback, () => openPartSetup(i, null, topic)))
          return
        }
        for (const req of requirements) {
          const text = req.value.trim() ? formatValue(req.value, req.unit) : 'Enter value'
          const link = button('pr-overview-field', text, () => openPartSetup(i, req))
          link.title = req.label + ' · ' + text
          link.setAttribute('aria-label', 'Edit ' + req.label + ' for ' + part.name + ', ' + text)
          cell.append(link)
        }
      })
      const status = row.insertCell()
      status.dataset.label = 'Buyer review'
      const statusLabel = empty || badQuantity ? 'Check values' : questions ? questions + (questions === 1 ? ' question' : ' questions') : missingTopic ? 'Needs input' : 'Review part'
      status.append(button('pr-overview-review', statusLabel, review))
      row.addEventListener('click', event => { if (!event.target.closest('button')) review() })
    })
  }

  function notify() {
    feedback.textContent = ''
    renderOverview()
    onChange?.(structuredClone(draft))
  }

  function showSourceCheck(index) {
    partIndex = index
    section = 'requirements'
    currentSource = selectedRequirement = undefined
    render()
    editor.querySelector('.pr-source-check select')?.focus()
  }

  function renderSourceNotice() {
    const index = draft.parts.findIndex(part => part.requirements.some(r => !r.source))
    sourceNotice.replaceChildren()
    sourceNotice.hidden = index < 0
    specification.disabled = index >= 0
    if (index < 0) return
    const count = draft.parts.reduce((n, part) => n + part.requirements.filter(r => !r.source).length, 0)
    sourceNotice.append(element('span', '', count === 1 ? 'One requirement needs a source before approval.' : count + ' requirements need sources before approval.'),
      button('pr-brief-open', 'Review sources', () => showSourceCheck(index)))
  }

  async function approveReport() {
    if (approvalPending) return
    for (const [i, part] of draft.parts.entries()) {
      if (!part.requirements.length && part.deferredSources?.length) {
        showSourceCheck(i)
        feedback.textContent = part.id + ' needs at least one sourced requirement before comparison.'
        return
      }
      if (part.requirements.some(r => !r.source)) {
        showSourceCheck(i)
        feedback.textContent = 'Check the highlighted requirements against your files before comparing factories.'
        return
      }
      const empty = part.requirements.find(r => !r.value.trim())
      const incompleteNote = ['techniques', 'questions'].find(key => part[key].some(text => !text.trim()))
      if (incompleteNote) {
        partIndex = i; section = incompleteNote
        currentSource = undefined; selectedRequirement = undefined
        render()
        feedback.textContent = part.id + ' · Complete or remove the empty ' + (section === 'techniques' ? 'technique' : 'question') + '.'
        editor.querySelectorAll('.pr-note-input')[part[incompleteNote].findIndex(text => !text.trim())]?.focus()
        return
      }
      const error = empty ? 'Enter a value for ' + empty.label + ' before approval.' : quantityError(part)
      if (error) {
        partIndex = i; section = 'requirements'
        currentSource = undefined; selectedRequirement = undefined
        render()
        feedback.textContent = part.id + ' · ' + error
        const target = empty || quantityFields(part).quantity || quantityFields(part).sets
        controls.get(target?.id)?.input.focus()
        return
      }
    }
    approvalPending = true
    approve.disabled = true
    approve.textContent = 'Comparing factories…'
    try {
      await onApprove(structuredClone(draft))
    } catch (error) {
      feedback.textContent = error.message || 'Comparison could not be completed. Please try again.'
    } finally {
      approvalPending = false
      approve.disabled = false
      approve.textContent = 'Approve & compare factories  →'
    }
  }

  function renderSource() {
    const request = ++requestNo
    viewer.replaceChildren()
    const top = element('div', 'pr-view-head')
    top.append(element('h2', '', 'Source file'))
    if (currentSource?.location) top.append(element('span', 'pr-source-loc', currentSource.location))
    viewer.append(top)
    const part = draft.parts[partIndex]
    const file = files.find(f => f.name === currentSource?.file)
    const pick = element('select', 'pr-file-select')
    pick.setAttribute('aria-label', 'Choose source file')
    if (!file) {
      const placeholder = element('option', '', 'Select a file')
      placeholder.value = ''; pick.append(placeholder)
    }
    files.forEach(f => {
      const option = element('option', '', f.name)
      option.value = f.name; option.selected = f === file
      pick.append(option)
    })
    pick.addEventListener('change', () => {
      const req = part.requirements.find(r => r.source?.file === pick.value)
      if (req) inspect(req)
      else {
        selectedRequirement = undefined
        currentSource = {file:pick.value, location:''}
        highlight(); renderSource()
      }
    })
    viewer.append(pick)
    const url = file && sourceUrl(fileUrl(file.name))
    if (!url) {
      viewer.append(element('p', 'pr-unavailable', currentSource?.file ? 'The cited file is unavailable in this upload.' : 'Choose a source to inspect.'))
      return
    }
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    const csv = file.type === 'text/csv' || /\.csv$/i.test(file.name)
    const text = csv || file.type === 'text/plain' || /\.(txt|md)$/i.test(file.name)
    const image = /^image\/(png|jpeg|webp)$/.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name)
    const page = citationNumber(currentSource.location, 'page|sheet|p')
    if (pdf) url.hash = 'page=' + page + '&view=FitH'
    const sheet = element('div', 'pr-sheet')
    if (pdf || image) {
      const thumbnail = image ? url : sourceUrl(file.previewPages?.[page - 1])
      const openNative = () => {
        const frame = element('iframe', 'pr-pdf')
        frame.title = file.name + ' · Page ' + page
        frame.src = url.href
        sheet.replaceChildren(frame)
      }
      if (thumbnail) {
        const img = element('img', 'pr-page-image')
        img.alt = file.name + (pdf ? ', original drawing page ' + page : '')
        img.src = thumbnail.href
        if (pdf) img.addEventListener('error', openNative, {once:true})
        const link = element('a')
        link.href = url.href; link.target = '_blank'; link.rel = 'noopener'
        link.title = 'Open full-resolution source'
        link.append(img); sheet.append(link)
      } else openNative()
    } else if (text) {
      sheet.append(element('p', 'pr-unavailable', 'Loading source…'))
      if (!cachedFiles.has(file.name)) {
        cachedFiles.set(file.name, fetch(url).then(r => {
          if (!r.ok) throw new Error('Source unavailable')
          return r.text()
        }).catch(error => { cachedFiles.delete(file.name); throw error }))
      }
      cachedFiles.get(file.name).then(content => {
        if (request !== requestNo) return
        const n = citationNumber(currentSource.location, csv ? 'row' : 'line')
        sheet.replaceChildren(csv ? csvPreview(content, n) : textPreview(content, n))
      }).catch(() => {
        if (request === requestNo) sheet.replaceChildren(element('p', 'pr-unavailable', 'The inline preview could not be loaded. Open the source file below.'))
      })
    } else sheet.append(element('p', 'pr-unavailable', 'Open the original file to review this source.'))
    const footer = element('div', 'pr-source-footer')
    const original = element('a', 'pr-original-link', 'Open original file ↗')
    original.href = url.href; original.target = '_blank'; original.rel = 'noopener'
    footer.append(element('span', 'pr-source-format', (pdf ? 'PDF' : csv ? 'CSV' : text ? 'TXT' : 'FILE') + '  /  ' + (currentSource.location || 'Source')), original)
    viewer.append(sheet, footer)
    const match = part.requirements.find(r => r.id === selectedRequirement)
    if (match) {
      const citation = element('div', 'pr-citation-note')
      citation.append(element('span', '', match.label + ' in source'), element('strong', '', formatValue(originalValue(match), match.unit)))
      viewer.append(citation)
    }
  }

  function highlight() {
    for (const [id, control] of controls) {
      const active = id === selectedRequirement
      control.row.classList.toggle('is-selected', active)
      control.cite.setAttribute('aria-pressed', String(active))
    }
  }

  function inspect(requirement, scroll = false) {
    if (selectedRequirement !== requirement.id || !currentSource) {
      selectedRequirement = requirement.id
      currentSource = requirement.source
      highlight()
      renderSource()
    }
    if (scroll && window.matchMedia('(max-width: 900px)').matches) viewer.scrollIntoView({block:'start'})
  }

  function updateOverride(requirement) {
    const {note, row} = controls.get(requirement.id)
    row.classList.toggle('is-edited', requirement.originalValue != null && requirement.originalValue !== requirement.value)
    note.textContent = row.classList.contains('is-edited') ? 'Buyer override · Original ' + formatValue(requirement.originalValue, requirement.unit) : ''
  }

  function updateQuantity(part, edited) {
    const fields = quantityFields(part)
    if (edited.kind !== 'sets' && edited.kind !== 'units_per_set') return
    const sets = integerValue(fields.sets?.value)
    const units = integerValue(fields.units_per_set?.value)
    if (!sets || !units || !fields.quantity || !Number.isSafeInteger(sets * units)) return
    setValue(fields.quantity, String(sets * units))
    const qty = controls.get(fields.quantity.id)
    if (qty) { qty.input.value = fields.quantity.value; updateOverride(fields.quantity) }
  }

  function batchSummary(part, node) {
    const f = quantityFields(part)
    node.replaceChildren()
    if (f.sets && f.units_per_set && f.quantity) {
      const error = quantityError(part)
      node.append(element('span', 'pr-equation', f.sets.value + ' sets × ' + f.units_per_set.value + ' per set = ' + f.quantity.value + ' pieces'))
      if (error) node.append(element('span', 'pr-equation-error', error))
    }
  }

  function field(part, requirement, batch) {
    const row = element('div', 'pr-field')
    const label = element('label', 'pr-label', requirement.label)
    const input = element(requirement.value.length > 55 ? 'textarea' : 'input', 'pr-input')
    input.id = 'pr-field-' + partIndex + '-' + part.requirements.indexOf(requirement)
    input.name = requirement.id
    input.value = requirement.value
    input.required = true
    label.htmlFor = input.id
    if (input.tagName === 'TEXTAREA') input.rows = Math.min(5, Math.max(2, Math.ceil(input.value.length / 45)))
    const value = element('div', 'pr-value')
    value.append(input)
    if (requirement.unit) value.append(element('span', 'pr-unit', requirement.unit))
    const cite = button('pr-cite', '', () => inspect(requirement, true))
    cite.title = [requirement.source?.file, requirement.source?.location].filter(Boolean).join(' · ')
    cite.setAttribute('aria-label', 'View source for ' + requirement.label + ', ' + cite.title)
    cite.append(element('span', 'pr-paper-icon'), document.createTextNode(requirement.source?.location || 'Source'))
    const note = element('div', 'pr-override')
    row.append(label, value, cite, note)
    controls.set(requirement.id, {input, row, cite, note})
    updateOverride(requirement)
    input.addEventListener('focus', () => inspect(requirement))
    input.addEventListener('input', () => {
      setValue(requirement, input.value)
      updateOverride(requirement)
      updateQuantity(part, requirement)
      batchSummary(part, batch)
      notify()
    })
    return row
  }

  function sourceCheck(part, req) {
    const box = element('fieldset', 'pr-source-check')
    box.dataset.sourceCheck = req.id
    box.append(element('legend', '', req.label + ' · ' + formatValue(req.value, req.unit)))
    const pick = element('select', 'pr-file-select')
    pick.setAttribute('aria-label', 'Source file for ' + req.label)
    pick.append(new Option('Choose source file', ''))
    for (const {file} of draft.sources) pick.append(new Option(file, file))
    if (draft.sources.length === 1) pick.value = draft.sources[0].file
    const number = element('input', 'pr-input')
    number.type = 'number'; number.min = '1'; number.step = '1'
    const numberLabel = element('label', 'pr-location-number')
    const unitText = element('span')
    numberLabel.append(unitText, number)
    const message = element('span', 'pr-feedback')
    message.setAttribute('role', 'status')
    function sourceFile() { return draft.sources.find(s => s.file === pick.value) }
    function preview() {
      const anchor = sourceFile()
      unitText.textContent = anchor?.unit || 'Location'
      if (anchor?.count != null) number.max = String(anchor.count)
      else number.removeAttribute('max')
      number.disabled = !anchor
      message.textContent = ''
      if (!anchor) return
      selectedRequirement = undefined
      currentSource = {file:anchor.file, location:number.value && number.validity.valid ? anchor.unit + ' ' + number.valueAsNumber : ''}
      highlight(); renderSource()
    }
    pick.addEventListener('change', () => {number.value = ''; preview()})
    number.addEventListener('input', preview)
    unitText.textContent = sourceFile()?.unit || 'Location'
    number.disabled = !sourceFile()
    if (sourceFile()?.count != null) number.max = String(sourceFile().count)
    const link = button('pr-spec-open', 'Confirm source', () => {
      const anchor = sourceFile()
      if (!anchor) {message.textContent = 'Choose the file that contains this requirement.'; pick.focus(); return}
      if (!Number.isSafeInteger(number.valueAsNumber) || !number.validity.valid) {
        message.textContent = 'Enter a ' + anchor.unit.toLowerCase() + ' number' + (anchor.count != null ? ' from 1 to ' + anchor.count : ' of 1 or more') + '.'
        number.focus(); return
      }
      req.source = {file:anchor.file, location:anchor.unit + ' ' + number.valueAsNumber}
      selectedRequirement = req.id; currentSource = req.source
      notify(); render()
    })
    const question = button('pr-brief-open', 'Move to buyer questions', () => {
      const questionText = 'Does this part require ' + req.label + ' (' + formatValue(req.value, req.unit) + ')? Please confirm against the source document.'
      part.questions.push(questionText)
      part.deferredSources ??= []
      part.deferredSources.push({req, questionText})
      part.requirements.splice(part.requirements.indexOf(req), 1)
      notify(); render()
    })
    const actions = element('div', 'pr-document-actions')
    actions.append(link, question)
    box.append(pick, numberLabel, actions, message)
    return box
  }

  function annotationEditor(part, key) {
    const box = element('div', 'pr-annotations')
    const label = key === 'techniques' ? 'Plausible manufacturing technique' : 'Question for the buyer'
    const list = part[key]
    if (!list.length) box.append(element('p', 'pr-empty', key === 'techniques' ? 'No manufacturing route proposed.' : 'No open buyer questions.'))
    list.forEach((text, i) => {
      const row = element('div', 'pr-annotation')
      const input = element('textarea', 'pr-note-input')
      input.setAttribute('aria-label', label + ' ' + (i + 1))
      input.rows = 2; input.value = text
      input.addEventListener('input', () => {list[i] = input.value; notify()})
      const remove = button('pr-remove', 'Remove', () => {list.splice(i, 1); notify(); renderEditor()})
      remove.setAttribute('aria-label', 'Remove ' + label.toLowerCase() + ' ' + (i + 1))
      row.append(input, remove); box.append(row)
    })
    box.append(button('pr-add', key === 'techniques' ? '+ Add a technique' : '+ Add a question', () => {
      list.push(''); notify(); renderEditor()
      editor.querySelectorAll('.pr-note-input')[list.length - 1]?.focus()
    }))
    return box
  }

  function renderEditor() {
    controls.clear()
    const part = draft.parts[partIndex]
    const heading = element('div', 'pr-editor-head')
    const name = element('div')
    name.append(element('div', 'pr-drawing-number', part.id + '   /   ' + revisionLabel(part.revision)), element('h2', 'pr-part-heading', part.name))
    const batch = element('div', 'pr-batch')
    batchSummary(part, batch)
    heading.append(name, batch)
    const tabs = element('div', 'pr-tabs')
    tabs.setAttribute('role', 'group')
    tabs.setAttribute('aria-label', 'Report sections')
    for (const [key, name] of [['requirements','Requirements'], ['techniques','Plausible techniques'], ['questions','Buyer questions']]) {
      const tab = button('pr-tab', name, () => {section = key; renderEditor()})
      tab.setAttribute('aria-pressed', String(key === section))
      tabs.append(tab)
    }
    editor.replaceChildren(heading, tabs)
    if (section !== 'requirements') {editor.append(annotationEditor(part, section)); return}
    for (const item of part.deferredSources || []) {
      editor.append(button('pr-brief-open', 'Review source again for ' + item.req.label, () => {
        part.deferredSources.splice(part.deferredSources.indexOf(item), 1)
        const index = part.questions.indexOf(item.questionText)
        if (index >= 0) part.questions.splice(index, 1)
        part.requirements.push(item.req)
        notify(); render()
      }))
    }
    const unchecked = part.requirements.filter(r => !r.source)
    if (unchecked.length) {
      const group = element('section', 'pr-group')
      group.append(element('h3', 'pr-group-title', 'Check sources'),
        element('p', '', 'Find the value in your files, or move it to buyer questions if you can’t verify it.'))
      for (const req of unchecked) group.append(sourceCheck(part, req))
      editor.append(group)
    }
    for (const key of Object.keys(groupNames)) {
      const requirements = part.requirements.filter(r => r.source && (batchKinds.has(r.kind) ? 'batch' : orderKinds.has(r.kind) ? 'order' : 'specification') === key)
      if (!requirements.length) continue
      const rank = r => fieldOrder.includes(r.kind) ? fieldOrder.indexOf(r.kind) : 999
      requirements.sort((a,b) => rank(a) - rank(b))
      const group = element('section', 'pr-group')
      group.append(element('h3', 'pr-group-title', groupNames[key]))
      requirements.forEach(r => group.append(field(part, r, batch)))
      editor.append(group)
    }
    highlight()
  }

  function render() {
    const part = draft.parts[partIndex]
    if (!currentSource) {
      const req = focalRequirement({requirements:part.requirements.filter(r => r.source)})
      selectedRequirement = req?.id
      currentSource = req?.source || (files[0] && {file:files[0].name, location:''})
    }
    renderSourceNotice(); renderNav(); renderOverview(); renderEditor(); renderSource()
  }
  render()
}
