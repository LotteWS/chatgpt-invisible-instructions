(() => {
  'use strict';
  const core = globalThis.__responseAnnotationsCore;
  delete globalThis.__responseAnnotationsCore;
  if (!core || document.querySelector('[data-response-instructions-host]')) return;
  const KEY = 'response-instructions-v1';
  const SEARCH = 'button[data-initial-home-action="search"],button[aria-label="搜索"],button[aria-label="搜索聊天"],button[aria-label="Search"],button[aria-label="Search chats"]';
  const EDITOR = '#prompt-textarea,textarea[data-startup-reply],textarea[data-conversation-id],form[data-chatgpt-composer] textarea,[data-composer-input] textarea,form[data-chatgpt-composer] [contenteditable="true"],[data-composer-input] [contenteditable="true"],[data-composer-input-layout] [contenteditable="true"],form[data-type="unified-composer"] [contenteditable="true"]';
  let state = core.normalize(null);
  let ready = false;
  let panelOpen = false;
  let composing = false;
  let inserting = false;
  let saveTimer;
  let saveRevision = 0;
  let writeChain = Promise.resolve();
  const pendingSaves = new Map();
  let storageError = false;
  let launcher;
  let anchorParent;
  let sidebarRoot;
  let mountQueued = false;
  let anchorObserver;
  const host = document.createElement('div');
  host.dataset.responseInstructionsHost = '';
  host.id = 'response-instructions-panel';
  host.hidden = true;
  const root = host.attachShadow({mode: 'open'});
  const icons = {
    list: '<path d="M9 6h11M9 12h11M9 18h11M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    up: '<path d="m6 14 6-6 6 6"/>',
    down: '<path d="m6 10 6 6 6-6"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  root.innerHTML = `<style>
    :host{--ri-bg:var(--color-surface-elevated,var(--main-surface-primary,Canvas));--ri-fg:var(--color-text-primary,var(--text-primary,CanvasText));--ri-muted:var(--color-text-secondary,var(--text-secondary,GrayText));--ri-border:var(--color-token-border-default,var(--border-light,ButtonBorder));--ri-hover:var(--color-token-interactive-bg-secondary-hover,var(--sidebar-surface-secondary,ButtonFace));position:fixed;z-index:10000;display:block;width:min(380px,calc(100vw - 24px));font-family:var(--font-sans,inherit);color:var(--ri-fg);color-scheme:inherit}
    :host([hidden]){display:none!important}*{box-sizing:border-box}button,input,textarea{font:inherit}button{color:inherit;cursor:pointer}button:disabled{opacity:.3;cursor:default}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--color-text-primary,var(--text-primary,Highlight));outline-offset:2px}button svg{display:block;flex:none;pointer-events:none}
    section{background:var(--ri-bg);border:1px solid var(--ri-border);border-radius:var(--menu-radius,16px);box-shadow:var(--shadow-viewer-surface,0 4px 24px #0000001a);overflow:hidden;max-height:calc(100dvh - 24px);display:flex;flex-direction:column;font-size:14px;line-height:1.5}
    header{display:flex;align-items:center;justify-content:space-between;padding:14px 14px 8px 18px;gap:16px}h2{margin:0;font-size:15px;font-weight:600}button.icon{display:grid;place-items:center;width:30px;height:30px;padding:4px;border:0;border-radius:8px;background:transparent}button:not(:disabled):hover{background:var(--ri-hover)}
    .settings{padding:0 18px 14px;border-bottom:1px solid var(--ri-border)}.check{display:flex;gap:9px;align-items:center;cursor:pointer;min-height:28px}.check input{margin:0;width:15px;height:15px;accent-color:var(--ri-fg);flex:none}.hint{margin:7px 0 0;color:var(--ri-muted);font-size:12px;line-height:1.65}
    #list{overflow-y:auto;min-height:0;padding:0 18px;overscroll-behavior:contain}.item{padding:14px 0;border-bottom:1px solid var(--ri-border)}.item:last-child{border-bottom:0}.item-header{display:flex;gap:6px;align-items:center;margin-bottom:8px}.item-header .check{flex:1;min-width:0;font-size:13px}.order{color:var(--ri-muted);font-variant-numeric:tabular-nums}.tools{display:flex;gap:2px}.tools .icon{width:28px;height:28px}.tools svg{width:17px;height:17px}
    textarea{display:block;width:100%;min-height:94px;max-height:320px;resize:vertical;padding:10px 12px;background:transparent;color:var(--ri-fg);border:1px solid var(--ri-border);border-radius:var(--control-radius-xl,12px);font-size:13px;line-height:1.65;white-space:pre-wrap}textarea::placeholder{color:var(--ri-muted)}
    #empty{padding:20px 0 6px;color:var(--ri-muted);font-size:13px}footer{padding:10px 14px 14px;border-top:1px solid var(--ri-border)}#add{display:flex;justify-content:center;align-items:center;gap:7px;background:transparent;border:1px solid var(--ri-border);border-radius:var(--radius-button-action,999px);padding:8px 12px;width:100%;font-size:13px}#status{color:var(--ri-muted);font-size:12px;margin:9px 4px 0;min-height:18px}
  </style><section role="dialog" aria-label="输入框指令" aria-modal="false"><header><h2>输入框指令</h2><button class="icon" id="close" type="button" aria-label="关闭面板">${icon('close')}</button></header><div class="settings"><label class="check"><input id="enabled" type="checkbox" disabled>启用自动插入</label><p class="hint">仅在聚焦空输入框时插入。勾选的指令按从上到下排列，已有内容保持原样。</p></div><div id="list"></div><footer><button id="add" type="button" disabled>${icon('plus')}添加指令</button><p id="status" role="status" aria-live="polite">正在读取配置…</p></footer></section>`;
  const $ = id => root.getElementById(id);
  document.documentElement.append(host);
  const prefixStyle = document.createElement('style');
  document.documentElement.append(prefixStyle);
  const badge = document.createElement('span');
  badge.dataset.responseInstructionsBadge = '';
  badge.hidden = true;
  badge.setAttribute('role', 'img'); badge.setAttribute('aria-label', '附加指令已提前插入');
  badge.title = '附加指令已提前插入';
  badge.style.cssText = 'position:fixed;z-index:999;pointer-events:none;color:var(--color-text-primary,var(--text-primary,CanvasText));width:24px;height:24px;';
  badge.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
  document.documentElement.append(badge);
  let foldedEditor = null, hiddenCount = 0, editorObserver = null, resizeObserver = null;
  const textareaViews = new WeakMap();
  function foldTextarea(editor) {
    let view = textareaViews.get(editor);
    if (view) return;
    const end = editor.value.indexOf('\n## My request:\n');
    if (!editor.value.startsWith('# Response annotations:\n') || end < 0) return;
    const prefix = editor.value.slice(0, end + '\n## My request:\n'.length);
    const visible = document.createElement('textarea');
    visible.dataset.riProxy = '';
    visible.className = editor.className;
    visible.placeholder = editor.placeholder;
    visible.setAttribute('aria-label', editor.getAttribute('aria-label') || '输入问题');
    visible.style.cssText = editor.style.cssText;
    visible.value = editor.value.slice(prefix.length);
    view = {visible, prefix}; textareaViews.set(editor, view);
    editor.style.setProperty('position', 'absolute', 'important');
    editor.style.setProperty('opacity', '0', 'important');
    editor.style.setProperty('pointer-events', 'none', 'important');
    editor.style.setProperty('height', '1px', 'important');
    editor.tabIndex = -1;
    editor.after(visible);
    const sync = () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(editor, prefix + visible.value);
      editor.dispatchEvent(new InputEvent('input', {bubbles:true, composed:true, inputType:'insertText'}));
      editor.setSelectionRange(prefix.length + visible.selectionStart, prefix.length + visible.selectionEnd);
    };
    visible.addEventListener('input', sync);
    visible.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
      const forwarded = new KeyboardEvent('keydown', {key:event.key, code:event.code, ctrlKey:event.ctrlKey, metaKey:event.metaKey, altKey:event.altKey, bubbles:true, cancelable:true});
      if (!editor.dispatchEvent(forwarded)) event.preventDefault();
    });
    editor.addEventListener('focus', () => visible.focus());
    foldedEditor = visible; hiddenCount = 0; badge.hidden = false;
    resizeObserver?.disconnect(); resizeObserver = new ResizeObserver(positionBadge);
    resizeObserver.observe(editor.closest('form') || visible);
    positionBadge();
    if (document.activeElement === editor) {visible.focus(); visible.setSelectionRange(visible.value.length, visible.value.length);}
  }
  let foldQueued = false;
  function positionBadge() {
    if (badge.hidden || !foldedEditor?.isConnected) {badge.hidden = true; return;}
    const box = (foldedEditor.closest('form,[data-composer-layout]') || foldedEditor).getBoundingClientRect();
    badge.style.left = `${Math.max(2, box.left - 36)}px`;
    badge.style.top = `${Math.min(innerHeight - 26, box.bottom - 42)}px`;
  }
  function foldPrefix(editor) {
    if (!editor?.isConnected) return;
    if (editor instanceof HTMLTextAreaElement) {foldTextarea(editor); return;}
    if (editor !== foldedEditor) {
      foldedEditor?.removeAttribute('data-ri-folded');
      foldedEditor = editor;
      editorObserver?.disconnect(); resizeObserver?.disconnect();
      editorObserver = new MutationObserver(() => {
        if (foldQueued) return;
        foldQueued = true; queueMicrotask(() => {foldQueued = false; foldPrefix(editor);});
      });
      editorObserver.observe(editor, {childList:true, characterData:true, subtree:true});
      resizeObserver = new ResizeObserver(positionBadge);
      resizeObserver.observe(editor.closest('form') || editor);
    }
    const children = [...editor.children];
    const end = children.findIndex(child => child.textContent === '## My request:');
    const count = children[0]?.textContent === '# Response annotations:' && end >= 0 && children[end + 1] && children.slice(0, end).some(child => child.textContent === '</response-annotations>') ? end + 1 : 0;
    hiddenCount = count;
    editor.toggleAttribute('data-ri-folded', !!count);
    const css = count ? `[data-ri-folded] > :nth-child(-n+${count}){display:none!important}` : '';
    if (prefixStyle.textContent !== css) prefixStyle.textContent = css;
    badge.hidden = !count;
    positionBadge();
  }
  function firstVisible() {return foldedEditor?.children[hiddenCount];}
  function caretInHidden(node) {
    if (!node || !foldedEditor?.contains(node)) return false;
    let child = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    while (child && child.parentElement !== foldedEditor) child = child.parentElement;
    return child && [...foldedEditor.children].indexOf(child) < hiddenCount;
  }
  function visibleStart() {
    const first = firstVisible(); if (!first) return;
    const range = document.createRange(); range.selectNodeContents(first); range.collapse(true);
    const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(range);
  }
  document.addEventListener('selectionchange', () => {
    if (!hiddenCount || document.activeElement !== foldedEditor) return;
    const selection = document.getSelection();
    if (caretInHidden(selection?.anchorNode) || caretInHidden(selection?.focusNode)) visibleStart();
  });
  document.addEventListener('keydown', event => {
    if (!hiddenCount || document.activeElement !== foldedEditor) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault(); event.stopImmediatePropagation();
      const range = document.createRange(); range.selectNodeContents(foldedEditor); range.setStartBefore(firstVisible());
      const selection = document.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    } else if ((event.ctrlKey || event.metaKey) && event.key === 'Home') {
      event.preventDefault(); event.stopImmediatePropagation(); visibleStart();
    } else if (event.key === 'Backspace') {
      const selection = document.getSelection(), first = firstVisible();
      if (selection?.isCollapsed && first?.contains(selection.anchorNode)) {
        const range = document.createRange(); range.selectNodeContents(first); range.setEnd(selection.anchorNode, selection.anchorOffset);
        if (range.toString().length === 0) {event.preventDefault(); event.stopImmediatePropagation();}
      }
    }
  }, true);
  window.addEventListener('resize', positionBadge, {passive:true});
  document.addEventListener('scroll', positionBadge, {passive:true, capture:true});

  function status() {
    if (!ready) return;
    const count = core.selected(state).length;
    $('status').textContent = storageError ? '保存失败，请检查扩展存储空间。' : `${saveTimer || pendingSaves.size ? '正在保存…' : '已保存'} · ${state.enabled ? `已启用 ${count} 条指令` : '自动插入已关闭'}`;
  }
  function persist(delay = 0) {
    clearTimeout(saveTimer);
    saveTimer = null;
    const revision = ++saveRevision;
    const write = () => {
      saveTimer = null;
      const snapshot = structuredClone(state);
      const signature = JSON.stringify(snapshot);
      pendingSaves.set(signature, (pendingSaves.get(signature) || 0) + 1);
      writeChain = writeChain.catch(() => {}).then(async () => {
        try { await chrome.storage.local.set({[KEY]: snapshot}); storageError = false; }
        catch { storageError = true; }
        const remaining = pendingSaves.get(signature) - 1;
        if (remaining) pendingSaves.set(signature, remaining);
        else pendingSaves.delete(signature);
        if (revision === saveRevision) status();
      });
    };
    if (delay) saveTimer = setTimeout(write, delay);
    else write();
    status();
  }
  function iconButton(name, label, action, disabled = false) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'icon'; button.innerHTML = icon(name);
    button.title = label; button.setAttribute('aria-label', label); button.disabled = disabled;
    button.addEventListener('click', action);
    return button;
  }
  function renderList(focusId, focusAction) {
    const list = $('list');
    list.replaceChildren();
    if (!state.items.length) {
      const empty = document.createElement('p'); empty.id = 'empty'; empty.textContent = '添加指令后，勾选需要插入的条目。'; list.append(empty);
    }
    state.items.forEach((item, index) => {
      const row = document.createElement('div'); row.className = 'item'; row.dataset.id = item.id;
      const header = document.createElement('div'); header.className = 'item-header';
      const label = document.createElement('label'); label.className = 'check';
      const checked = document.createElement('input'); checked.type = 'checkbox'; checked.checked = item.checked; checked.setAttribute('aria-label', `启用指令 ${index + 1}`);
      checked.addEventListener('change', () => {item.checked = checked.checked; persist();});
      const number = document.createElement('span'); number.className = 'order'; number.textContent = `指令 ${index + 1}`;
      label.append(checked, number);
      const tools = document.createElement('div'); tools.className = 'tools';
      const move = offset => {
        const next = index + offset;
        [state.items[index], state.items[next]] = [state.items[next], state.items[index]];
        persist(); renderList(item.id, offset < 0 ? 'up' : 'down');
      };
      const up = iconButton('up', `上移指令 ${index + 1}`, () => move(-1), index === 0); up.dataset.action = 'up';
      const down = iconButton('down', `下移指令 ${index + 1}`, () => move(1), index === state.items.length - 1); down.dataset.action = 'down';
      const remove = iconButton('trash', `删除指令 ${index + 1}`, () => {
        state.items.splice(index, 1); persist(); renderList();
        const rows = [...list.querySelectorAll('.item')]; (rows[Math.min(index, rows.length - 1)]?.querySelector('textarea') || $('add')).focus();
      });
      tools.append(up, down, remove); header.append(label, tools);
      const input = document.createElement('textarea'); input.value = item.text; input.placeholder = '填写这条指令'; input.setAttribute('aria-label', `指令 ${index + 1} 的内容`); input.spellcheck = false;
      input.addEventListener('input', () => {item.text = input.value; persist(300);});
      input.addEventListener('blur', () => {if (saveTimer) persist();});
      row.append(header, input); list.append(row);
      if (focusId === item.id) {
        const target = focusAction ? row.querySelector(`[data-action="${focusAction}"]`) : input;
        (target?.disabled ? input : target)?.focus();
      }
    });
    status();
  }
  $('enabled').addEventListener('change', () => {state.enabled = $('enabled').checked; persist();});
  $('add').addEventListener('click', () => {
    const item = {id: core.createId(), checked: true, text: ''};
    state.items.push(item); persist(); renderList(item.id);
  });
  function position() {
    if (!panelOpen || !launcher?.isConnected) return;
    const rect = launcher.getBoundingClientRect();
    const width = Math.min(380, innerWidth - 24);
    host.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - width - 12))}px`;
    const top = Math.max(12, Math.min(rect.bottom + 8, innerHeight - 100));
    host.style.top = `${top}px`;
    root.querySelector('section').style.maxHeight = `${Math.max(80, innerHeight - top - 12)}px`;
  }
  function open(value, restore = false) {
    panelOpen = value; host.hidden = !value;
    launcher?.setAttribute('aria-expanded', String(value));
    if (value) {position(); $('enabled').focus();}
    else if (restore) launcher?.focus();
  }
  $('close').addEventListener('click', () => open(false, true));
  document.addEventListener('pointerdown', event => {
    if (panelOpen && !event.composedPath().includes(host) && !event.composedPath().includes(launcher)) open(false);
  }, true);
  document.addEventListener('keydown', event => {
    if (panelOpen && event.key === 'Escape') {event.preventDefault(); open(false, true);}
  }, true);
  window.addEventListener('resize', position, {passive: true});

  function findEditor(target) {
    if (!(target instanceof Element) || target.closest('[data-response-instructions-host],[data-ri-proxy]')) return null;
    const editor = target.closest(EDITOR);
    if (!editor || !editor.isConnected || editor.closest('[inert],[aria-hidden="true"]') || editor.getClientRects().length === 0) return null;
    if (editor instanceof HTMLTextAreaElement) return editor.disabled || editor.readOnly ? null : editor;
    return editor.isContentEditable ? editor : null;
  }
  function empty(editor) {
    if (editor instanceof HTMLTextAreaElement) return editor.value.length === 0;
    if ((editor.textContent || '').length !== 0) return false;
    if (editor.querySelector('img,video,audio,canvas,iframe,hr,[contenteditable="false"]')) return false;
    return editor.querySelectorAll('p,div,li,pre,blockquote,h1,h2,h3,h4,h5,h6').length <= 1 && editor.querySelectorAll('br').length <= 1;
  }
  function focused(editor) {
    return document.activeElement === editor || editor.contains(document.activeElement);
  }
  function maybeInsert(target) {
    const editor = findEditor(target);
    if (!ready || !state.enabled || inserting || composing || !editor || !focused(editor) || !empty(editor)) return;
    const text = core.format(state);
    inserting = true;
    try {
      if (editor instanceof HTMLTextAreaElement) {
        const before = new InputEvent('beforeinput', {bubbles: true, cancelable: true, composed: true, inputType: 'insertText', data: text});
        if (!editor.dispatchEvent(before) || !focused(editor) || !empty(editor)) return;
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(editor, text);
        editor.dispatchEvent(new InputEvent('input', {bubbles: true, composed: true, inputType: 'insertText', data: text}));
        editor.setSelectionRange(editor.value.length, editor.value.length);
      } else {
        const selection = document.getSelection();
        const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false);
        selection.removeAllRanges(); selection.addRange(range);
        document.execCommand('insertText', false, text);
      }
    } catch {
    } finally {inserting = false; queueMicrotask(() => foldPrefix(editor));}
  }
  document.addEventListener('focusin', event => {
    const target = event.target;
    if (findEditor(target)) queueMicrotask(() => {maybeInsert(target); foldPrefix(findEditor(target));});
  }, true);
  document.addEventListener('compositionstart', event => {if (findEditor(event.target)) composing = true;}, true);
  document.addEventListener('compositionend', () => {composing = false;}, true);

  function queueMount() {
    if (mountQueued) return;
    mountQueued = true;
    queueMicrotask(() => {mountQueued = false; mount();});
  }
  function mount() {
    const search = [...document.querySelectorAll(SEARCH)].find(button => button.getClientRects().length && !button.closest('[inert],[aria-hidden="true"]'));
    if (!search) {
      if (launcher && !launcher.isConnected) open(false);
      return;
    }
    const parent = search.parentElement;
    if (!launcher || !launcher.isConnected) {
      launcher = document.createElement('button');
      launcher.type = 'button'; launcher.className = search.className;
      launcher.dataset.responseInstructionsLauncher = '';
      launcher.setAttribute('aria-label', '输入框指令'); launcher.setAttribute('aria-controls', host.id);
      launcher.setAttribute('aria-haspopup', 'dialog'); launcher.setAttribute('aria-expanded', String(panelOpen));
      launcher.title = '输入框指令'; launcher.innerHTML = icon('list');
      launcher.addEventListener('click', () => open(!panelOpen));
    }
    if (launcher.nextElementSibling !== search) parent.insertBefore(launcher, search);
    const region = search.closest('aside,[data-sidebar],#stage-slideover-sidebar,[data-testid="sidebar"]') || parent.parentElement || parent;
    if (region !== sidebarRoot || anchorParent !== region.parentElement) {
      sidebarRoot = region; anchorParent = region.parentElement;
      anchorObserver?.disconnect();
      anchorObserver = new MutationObserver(queueMount);
      anchorObserver.observe(region, {childList: true, subtree: true});
      if (anchorParent) anchorObserver.observe(anchorParent, {childList: true});
    }
    position();
  }
  const discovery = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node instanceof Element && (node.matches(SEARCH) || node.querySelector(SEARCH))) {queueMount(); return;}
    }
  });
  mount();
  discovery.observe(document.documentElement, {childList: true, subtree: true});

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[KEY] || saveTimer) return;
    const next = core.normalize(changes[KEY].newValue);
    if (pendingSaves.has(JSON.stringify(next))) return;
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next; $('enabled').checked = state.enabled; renderList();
  });
  chrome.storage.local.get(KEY).then(saved => {
    state = core.normalize(saved[KEY]); ready = true;
    $('enabled').checked = state.enabled; $('enabled').disabled = false; $('add').disabled = false;
    renderList(); maybeInsert(document.activeElement);
  }).catch(() => {
    ready = true; storageError = true;
    $('enabled').disabled = false; $('add').disabled = false;
    renderList();
  });
})();
