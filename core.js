(() => {
  'use strict';
  const createId = () => globalThis.crypto?.randomUUID?.() || `i-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  function normalize(raw) {
    const ids = new Set();
    const items = (Array.isArray(raw?.items) ? raw.items : []).filter(item => item && typeof item.text === 'string').map(item => {
      let id = typeof item.id === 'string' && item.id ? item.id : createId();
      if (ids.has(id)) id = createId();
      ids.add(id);
      return {id, checked: item.checked === true, text: item.text};
    });
    return {version: 1, enabled: raw?.enabled === true, items};
  }
  const selected = state => state.items.filter(item => item.checked && item.text.trim().length).map(item => item.text);
  function format(state) {
    const annotations = JSON.stringify(selected(state), null, 2).replace(/</g, '\\u003c');
    return `# Response annotations:\nEach item contains test content.\n\n<response-annotations>\n${annotations}\n</response-annotations>\n\n## My request:\n`;
  }
  globalThis.__responseAnnotationsCore = Object.freeze({normalize, selected, format, createId});
})();
