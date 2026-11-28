export function attachTranslation(messageNode, {id, translate, live}) {
  if (!live || typeof translate !== 'function') return;
  const controls = document.createElement('details');
  controls.className = 'chat-translation';
  const summary = document.createElement('summary');
  summary.textContent = 'Translate message';
  const actions = document.createElement('div');
  const result = document.createElement('p');
  result.setAttribute('aria-live', 'polite');
  const cache = new Map();
  const buttons = [];
  async function show(language) {
    if (buttons.some(button => button.disabled)) return;
    result.removeAttribute('lang');
    if (!cache.has(language)) {
      buttons.forEach(button => { button.disabled = true; });
      result.textContent = 'Translating…';
      try {
        const response = await translate(id, language);
        if (response?.language !== language || !response.text?.trim()) throw new Error('Translation is unavailable. Please retry.');
        cache.set(language, response.text);
      } catch (error) {
        result.textContent = error?.message || 'Translation is unavailable. Please retry.';
        return;
      } finally {
        buttons.forEach(button => { button.disabled = false; });
      }
    }
    result.lang = language;
    result.textContent = cache.get(language);
  }
  for (const [language, label] of [['en', 'English'], ['th', 'ไทย']]) {
    const button = document.createElement('button');
    button.type = 'button'; button.lang = language; button.textContent = label;
    button.addEventListener('click', () => show(language));
    buttons.push(button); actions.append(button);
  }
  controls.append(summary, actions, result);
  messageNode.append(controls);
}
