const {
  DEFAULTS,
  MAX_SHORTCUTS,
  MAX_ICON_BYTES,
  MAX_WALLPAPER_BYTES,
  STORAGE_BUDGET_BYTES,
  safeUrl,
  faviconUrlFromShortcut,
  validImageUrl,
  validImageDataUrl,
  normalizeSettings,
  validateImportedSettings,
  createSettingsSession,
  estimateBytes
} = globalThis.AyanamiCore;

const $ = (selector) => document.querySelector(selector);
const dialog = $('#settings');
const settingsSession = createSettingsSession(DEFAULTS);
let settings = normalizeSettings(DEFAULTS);
let draftSettings = null;
let settingsLoaded = false;
let loadFailed = false;
let savePending = false;
let saveConflictSeen = false;
let externalConflict = false;
let pendingReads = 0;
let pendingSaveCandidate = null;
let wallpaperReadToken = 0;
let importReadToken = 0;
let nextFieldId = 0;
let nextEditorKey = 0;
let wallpaperRenderToken = 0;
const editorKeys = new WeakMap();
const iconReadTokens = new WeakMap();

function setStatus(message, kind = 'info') {
  const status = $('#settings-status');
  if (!status) return;
  let text = message;
  if (externalConflict && message && !/another tab/i.test(message)) {
    text = `${message} Settings changed in another tab; close and reopen Settings before saving.`;
  }
  status.textContent = text;
  status.classList.toggle('is-error', kind === 'error');
}

function updateSaveAvailability() {
  const open = $('#settings-open');
  if (open) open.disabled = !settingsLoaded && !loadFailed;
  const save = $('#save');
  if (save) {
    save.disabled = !settingsLoaded || loadFailed || pendingReads > 0 || savePending || externalConflict;
    save.setAttribute('aria-busy', String(savePending || pendingReads > 0));
  }
  const cancel = $('#cancel-settings');
  const close = $('#close-settings');
  if (cancel) cancel.disabled = savePending;
  if (close) close.disabled = savePending;
  for (const region of document.querySelectorAll('.settings-buttons')) {
    region.inert = savePending;
  }
}

function beginPendingRead() {
  pendingReads += 1;
  updateSaveAvailability();
}

function finishPendingRead() {
  pendingReads = Math.max(0, pendingReads - 1);
  updateSaveAvailability();
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) sorted[key] = canonicalize(value[key]);
    return sorted;
  }
  return value;
}

function deepEqual(left, right) {
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right));
}

function setActiveTab(panelId, focus = false) {
  const tabs = [...document.querySelectorAll('.dashboard-tab')];
  const panels = [...document.querySelectorAll('.dashboard-panel')];
  for (const tab of tabs) {
    const active = tab.dataset.panel === panelId;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  }
  for (const panel of panels) {
    const active = panel.id === panelId;
    panel.classList.toggle('active', active);
    panel.hidden = !active;
  }
}

function updateClock() {
  const now = new Date();
  const locale = navigator.language || 'en-US';
  const parts = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: settings.clockFormat === '12'
  }).formatToParts(now);
  const period = parts.find((part) => part.type === 'dayPeriod')?.value || '';
  $('#hours').textContent = parts.find((part) => part.type === 'hour')?.value || '00';
  $('#minutes').textContent = parts.find((part) => part.type === 'minute')?.value || '00';
  $('#period').textContent = period;
  $('#period').hidden = settings.clockFormat !== '12' || !period;
  $('#date').textContent = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  $('#weekday').textContent = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(now);
}

function setWallpaperBackground(source) {
  const token = ++wallpaperRenderToken;
  if (!source || !validImageUrl(source)) {
    document.body.style.removeProperty('background-image');
    return;
  }
  const image = new Image();
  image.onload = () => {
    if (token !== wallpaperRenderToken) return;
    document.body.style.backgroundImage = `url("${source.replaceAll('"', '%22')}")`;
  };
  image.onerror = () => {
    if (token !== wallpaperRenderToken) return;
    document.body.style.removeProperty('background-image');
    if (dialog.open) setStatus('The wallpaper could not be loaded. Check the image URL or choose another file.', 'error');
  };
  image.src = source;
}

function applyAppearance(config = settings) {
  const appearance = config.appearance;
  document.documentElement.style.setProperty('--accent', appearance.accent);
  document.documentElement.style.setProperty('--shortcut-bg', `rgba(9,22,43,${appearance.cardOpacity / 100})`);
  document.documentElement.style.setProperty('--shortcut-blur', `${appearance.cardBlur}px`);
  document.documentElement.style.setProperty('--shortcut-radius', `${appearance.cardRadius}px`);
  document.documentElement.style.setProperty('--search-bg', `rgba(255,255,255,${appearance.searchOpacity / 100})`);
  document.documentElement.style.setProperty('--search-bg-focus', `rgba(255,255,255,${Math.min(0.45, appearance.searchOpacity / 100 + 0.045)})`);
  document.documentElement.style.setProperty('--search-blur', `${appearance.searchBlur}px`);
  setWallpaperBackground(appearance.wallpaperDataUrl || appearance.wallpaperUrl);
}

function iconFor() {
  return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 16h22M16 5c3 3.2 4.5 6.8 4.5 11S19 23.8 16 27m0-22c-3 3.2-4.5 6.8-4.5 11S13 23.8 16 27" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
}

function makeIconNode(item, config = settings) {
  const iconConfig = item.iconConfig;
  const span = document.createElement('span');
  span.className = 'shortcut-icon';
  span.style.setProperty('--icon-size', `${iconConfig.size}px`);
  span.style.setProperty('--icon-opacity', String(iconConfig.opacity / 100));
  span.style.setProperty('--icon-fit', iconConfig.fit);
  span.style.setProperty('--icon-blur', `${iconConfig.blur}px`);
  span.style.setProperty('--icon-filter', 'saturate(1)');
  if (iconConfig.style === 'mono') {
    span.style.setProperty('--icon-filter', 'grayscale(1) sepia(.2) hue-rotate(175deg) saturate(.7)');
  } else if (iconConfig.style === 'tint') {
    span.style.setProperty('--icon-filter', 'grayscale(1) sepia(.45) hue-rotate(175deg) saturate(1.7)');
  }
  span.classList.add(`effect-${config.appearance.hoverEffect}`);
  if (config.appearance.cardOpacity > 0 || config.appearance.cardBlur > 0 || config.appearance.cardRadius > 0) {
    span.classList.add('custom-icon-bg');
  }

  const source = iconConfig.source === 'favicon'
    ? faviconUrlFromShortcut(item.url)
    : iconConfig.source === 'url' ? iconConfig.url : iconConfig.source === 'local' ? iconConfig.dataUrl : '';
  if (!source) {
    span.innerHTML = iconFor();
    return span;
  }

  const image = document.createElement('img');
  image.alt = '';
  image.src = source;
  image.addEventListener('error', () => {
    span.replaceChildren();
    if (iconConfig.fallback === 'letter') {
      const letter = document.createElement('span');
      letter.className = 'fallback-letter';
      letter.textContent = Array.from((item.name || '?').trim() || '?')[0].toUpperCase();
      letter.setAttribute('aria-hidden', 'true');
      span.appendChild(letter);
    } else {
      span.innerHTML = iconFor();
    }
  }, { once: true });
  span.appendChild(image);
  return span;
}

function renderShortcuts(config = settings) {
  const wrapper = $('#shortcuts');
  wrapper.replaceChildren();
  wrapper.classList.toggle('hide-labels', !config.labels);
  config.shortcuts.forEach((item) => {
    const url = safeUrl(item.url);
    if (!url) return;
    const link = document.createElement('a');
    link.className = 'shortcut';
    link.href = url;
    link.title = item.name;
    link.setAttribute('aria-label', item.name);
    link.appendChild(makeIconNode(item, config));
    const label = document.createElement('span');
    label.className = 'shortcut-label';
    label.textContent = item.name;
    link.appendChild(label);
    wrapper.appendChild(link);
  });
  applyAppearance(config);
}

function getEditorKey(item) {
  if (!editorKeys.has(item)) editorKeys.set(item, String(++nextEditorKey));
  return editorKeys.get(item);
}

function createInput(value, label, type = 'text', control = '') {
  const input = document.createElement('input');
  input.className = 'editor-input';
  input.type = type;
  input.value = value ?? '';
  input.setAttribute('aria-label', label);
  if (control) input.dataset.editorControl = control;
  return input;
}

function createSelect(options, value, label, control) {
  const select = document.createElement('select');
  select.className = 'editor-input';
  select.setAttribute('aria-label', label);
  select.dataset.editorControl = control;
  options.forEach(([optionValue, text]) => {
    const option = document.createElement('option');
    option.value = optionValue;
    option.textContent = text;
    select.appendChild(option);
  });
  select.value = value;
  return select;
}

function createField(labelText, control) {
  const field = document.createElement('div');
  field.className = 'icon-field';
  const label = document.createElement('label');
  label.textContent = labelText;
  const id = `editor-field-${++nextFieldId}`;
  label.htmlFor = id;
  control.id = id;
  field.append(label, control);
  return field;
}

function createPreviewField(preview) {
  const field = document.createElement('div');
  field.className = 'icon-field';
  const label = document.createElement('span');
  label.className = 'icon-field-label';
  label.textContent = 'Preview';
  preview.className = 'icon-preview';
  preview.alt = '';
  preview.setAttribute('aria-hidden', 'true');
  field.append(label, preview);
  return field;
}

function renderEditor(focusTarget = null) {
  const host = $('#shortcut-editor');
  host.replaceChildren();
  if (!draftSettings) return;

  draftSettings.shortcuts.forEach((item, index) => {
    const key = getEditorKey(item);
    const config = item.iconConfig;
    const row = document.createElement('div');
    row.className = 'shortcut-editor-row';
    row.dataset.editorKey = key;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Shortcut ${index + 1}: ${item.name || 'unnamed'}`);

    const name = createInput(item.name, `Shortcut ${index + 1} name`, 'text', 'name');
    name.maxLength = 24;
    name.placeholder = 'Shortcut name';
    name.addEventListener('input', () => {
      item.name = name.value;
      row.setAttribute('aria-label', `Shortcut ${index + 1}: ${item.name || 'unnamed'}`);
      remove.setAttribute('aria-label', `Remove ${item.name || 'shortcut'}`);
    });

    const url = createInput(item.url, `Shortcut ${index + 1} URL`, 'url', 'url');
    url.maxLength = 2048;
    url.placeholder = 'https://example.com/';
    let preview;
    url.addEventListener('input', () => {
      if (url.classList.contains('is-invalid') && safeUrl(url.value)) markInvalid(url, '');
    });
    url.addEventListener('change', () => {
      item.url = url.value.trim();
      if (config.source === 'favicon' && preview) {
        const faviconUrl = faviconUrlFromShortcut(url.value);
        if (faviconUrl) {
          preview.src = faviconUrl;
          preview.hidden = false;
        } else {
          preview.removeAttribute('src');
          preview.hidden = true;
        }
      }
    });

    const order = document.createElement('div');
    order.className = 'shortcut-order';
    for (const [text, delta] of [['↑', -1], ['↓', 1]]) {
      const button = document.createElement('button');
      button.className = 'order-btn';
      button.type = 'button';
      button.textContent = text;
      button.title = delta < 0 ? 'Move up' : 'Move down';
      button.setAttribute('aria-label', `Move ${item.name} ${delta < 0 ? 'up' : 'down'}`);
      button.dataset.editorControl = delta < 0 ? 'move-up' : 'move-down';
      button.disabled = index + delta < 0 || index + delta >= draftSettings.shortcuts.length;
      button.addEventListener('click', () => {
        const to = index + delta;
        [draftSettings.shortcuts[index], draftSettings.shortcuts[to]] = [draftSettings.shortcuts[to], draftSettings.shortcuts[index]];
        const movedButtonDisabled = to + delta < 0 || to + delta >= draftSettings.shortcuts.length;
        const control = movedButtonDisabled ? (delta < 0 ? 'move-down' : 'move-up') : button.dataset.editorControl;
        renderEditor({ key, control });
      });
      order.appendChild(button);
    }

    const remove = document.createElement('button');
    remove.className = 'remove';
    remove.type = 'button';
    remove.textContent = '×';
    remove.title = 'Remove shortcut';
    remove.setAttribute('aria-label', `Remove ${item.name}`);
    remove.dataset.editorControl = 'remove';
    remove.addEventListener('click', () => {
      draftSettings.shortcuts.splice(index, 1);
      const fallbackIndex = Math.min(index, draftSettings.shortcuts.length - 1);
      if (fallbackIndex >= 0) {
        renderEditor({ key: getEditorKey(draftSettings.shortcuts[fallbackIndex]), control: 'remove' });
      } else {
        renderEditor();
        $('#add-shortcut')?.focus();
      }
    });

    const controls = document.createElement('div');
    controls.className = 'icon-controls';
    const source = createSelect([['favicon', 'Website favicon (automatic)'], ['local', 'Local file'], ['url', 'Image URL']], config.source, `Shortcut ${index + 1} icon source`, 'source');
    const style = createSelect([['original', 'Original colors'], ['mono', 'Monochrome grey-blue'], ['tint', 'Ayanami blue tint']], config.style, `Shortcut ${index + 1} icon style`, 'style');
    const size = createInput(config.size, `Shortcut ${index + 1} icon size`, 'number', 'size');
    size.min = 16; size.max = 64; size.step = 1;
    const opacity = createInput(config.opacity, `Shortcut ${index + 1} icon opacity`, 'number', 'opacity');
    opacity.min = 0; opacity.max = 100; opacity.step = 5;
    const blur = createInput(config.blur, `Shortcut ${index + 1} icon blur`, 'number', 'blur');
    blur.min = 0; blur.max = 5; blur.step = 1;
    const fit = createSelect([['contain', 'Contain'], ['cover', 'Cover']], config.fit, `Shortcut ${index + 1} image fit`, 'fit');
    const fallback = createSelect([['builtin', 'Generic globe fallback'], ['letter', 'First letter fallback']], config.fallback, `Shortcut ${index + 1} icon fallback`, 'fallback');
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';
    file.setAttribute('aria-label', `Choose local icon for shortcut ${index + 1}`);
    file.dataset.editorControl = 'file';
    const remote = createInput(config.url, `Shortcut ${index + 1} direct image URL`, 'url', 'remote-url');
    remote.placeholder = 'https://example.com/icon.png';
    preview = document.createElement('img');
    const initialPreview = config.source === 'local' ? config.dataUrl
      : config.source === 'url' ? config.url
      : config.source === 'favicon' ? faviconUrlFromShortcut(item.url)
      : '';
    if (initialPreview) {
      preview.src = initialPreview;
      preview.hidden = false;
    } else {
      preview.hidden = true;
    }
    preview.addEventListener('error', () => { preview.hidden = true; });

    source.addEventListener('change', () => {
      iconReadTokens.set(item, (iconReadTokens.get(item) || 0) + 1);
      config.source = source.value;
      if (source.value !== 'url') config.url = safeUrl(config.url || '') || '';
      renderEditor({ key, control: 'source' });
    });
    style.addEventListener('change', () => { config.style = style.value; });
    size.addEventListener('change', () => { config.size = Number(size.value); });
    opacity.addEventListener('change', () => { config.opacity = Number(opacity.value); });
    blur.addEventListener('change', () => { config.blur = Number(blur.value); });
    fit.addEventListener('change', () => { config.fit = fit.value; });
    fallback.addEventListener('change', () => { config.fallback = fallback.value; });
    remote.addEventListener('change', () => {
      if (!remote.value.trim()) {
        remote.setCustomValidity('');
        config.url = '';
        config.source = 'favicon';
        source.value = 'favicon';
        const faviconUrl = faviconUrlFromShortcut(item.url);
        if (faviconUrl) {
          preview.src = faviconUrl;
          preview.hidden = false;
        } else {
          preview.removeAttribute('src');
          preview.hidden = true;
        }
        return;
      }
      if (!safeUrl(remote.value)) {
        remote.setCustomValidity('Enter a complete image URL that starts with http:// or https://.');
        remote.reportValidity();
        return;
      }
      remote.setCustomValidity('');
      config.url = safeUrl(remote.value);
      config.source = 'url';
      source.value = 'url';
      preview.src = config.url;
      preview.hidden = false;
    });

    file.addEventListener('change', () => {
      const selected = file.files?.[0];
      if (!selected) return;
      if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/i.test(selected.type) || selected.size > MAX_ICON_BYTES) {
        setStatus('Choose a PNG, JPEG, WebP, GIF, or SVG icon no larger than 512 KB.', 'error');
        file.value = '';
        return;
      }
      const token = (iconReadTokens.get(item) || 0) + 1;
      iconReadTokens.set(item, token);
      const draftAtStart = draftSettings;
      const reader = new FileReader();
      beginPendingRead();
      reader.onload = () => {
        try {
          if (draftSettings !== draftAtStart || !draftSettings?.shortcuts.includes(item) || iconReadTokens.get(item) !== token) return;
          const dataUrl = String(reader.result);
          if (!validImageDataUrl(dataUrl, MAX_ICON_BYTES)) throw new Error('The selected image data is invalid.');
          config.dataUrl = dataUrl;
          config.source = 'local';
          setStatus('Local icon loaded. Save changes to keep it.');
          renderEditor({ key, control: 'source' });
        } catch (error) {
          setStatus(error.message || 'Could not load that icon.', 'error');
        } finally {
          finishPendingRead();
        }
      };
      reader.onerror = () => { setStatus('Could not read that icon file.', 'error'); finishPendingRead(); };
      reader.onabort = () => finishPendingRead();
      reader.readAsDataURL(selected);
    });

    controls.append(
      createField('Source', source),
      createField('Style', style),
      createField('Size (px)', size),
      createField('Opacity (%)', opacity),
      createField('Blur (px)', blur),
      createField('Fit', fit),
      createField('Fallback', fallback),
      createPreviewField(preview)
    );
    const fileField = createField('Choose local image (max 512 KB)', file);
    fileField.classList.add('icon-url-row');
    const urlField = createField('Direct image URL', remote);
    urlField.classList.add('icon-url-row');
    controls.append(fileField, urlField);
    row.append(name, url, order, remove, controls);
    host.appendChild(row);
  });

  if (focusTarget) {
    const row = [...host.querySelectorAll('[data-editor-key]')].find((candidate) => candidate.dataset.editorKey === focusTarget.key);
    row?.querySelector(`[data-editor-control="${focusTarget.control}"]`)?.focus();
  }
}

function populateSettings() {
  if (!draftSettings) return;
  $('#engine').value = draftSettings.engine;
  $('#clock-format').value = draftSettings.clockFormat;
  $('#labels').checked = draftSettings.labels;
  const appearance = draftSettings.appearance;
  for (const [id, key] of [
    ['card-opacity', 'cardOpacity'], ['card-blur', 'cardBlur'], ['card-radius', 'cardRadius'],
    ['search-opacity', 'searchOpacity'], ['search-blur', 'searchBlur'], ['accent', 'accent'],
    ['hover-effect', 'hoverEffect']
  ]) $(`#${id}`).value = appearance[key];
  $('#wallpaper-url').value = appearance.wallpaperUrl;
  updateRangeLabels();
  renderEditor();
}

function updateRangeLabels() {
  for (const [id, suffix] of [
    ['card-opacity', '%'], ['card-blur', 'px'], ['card-radius', 'px'],
    ['search-opacity', '%'], ['search-blur', 'px']
  ]) {
    const input = $(`#${id}`);
    $(`#${id}-value`).textContent = `${input.value}${suffix}`;
    input.setAttribute('aria-valuetext', `${input.value}${suffix}`);
  }
}

function openSettings() {
  draftSettings = settingsSession.open();
  externalConflict = false;
  populateSettings();
  setActiveTab('shortcuts-panel');
  setStatus(loadFailed ? 'Saved settings could not be read. Reload this tab before making changes.' : '');
  updateSaveAvailability();
  dialog.showModal();
}

function closeSettings() {
  draftSettings = null;
  settingsSession.discard();
  externalConflict = false;
  wallpaperReadToken += 1;
  importReadToken += 1;
  $('#import-file').value = '';
  $('#wallpaper-file').value = '';
  if (settingsLoaded) {
    renderShortcuts();
    updateClock();
  }
  updateSaveAvailability();
}

const NUMBER_FIELDS = [['size', 16, 64], ['opacity', 0, 100], ['blur', 0, 5]];

function editorControl(row, name) {
  return row.querySelector(`[data-editor-control="${name}"]`);
}

function markInvalid(input, message) {
  if (!input) return;
  input.setCustomValidity(message);
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  input.classList.toggle('is-invalid', Boolean(message));
  input.closest('.shortcut-editor-row')?.classList.toggle('has-error', Boolean(message));
}

function validateEditor() {
  const problems = [];
  const wallpaper = $('#wallpaper-url');
  const wallpaperRaw = wallpaper.value.trim();
  const wallpaperOk = !wallpaperRaw || Boolean(safeUrl(wallpaperRaw));
  markInvalid(wallpaper, wallpaperOk ? '' : 'Enter a full image URL starting with http:// or https://, or clear the field.');
  if (!wallpaperOk) problems.push({ input: wallpaper, message: 'Wallpaper URL must start with http:// or https://, or be cleared.' });

  [...$('#shortcut-editor').querySelectorAll('.shortcut-editor-row')].forEach((row, index) => {
    const label = `Shortcut ${index + 1}`;

    const urlInput = editorControl(row, 'url');
    const urlOk = Boolean(safeUrl(urlInput.value));
    markInvalid(urlInput, urlOk ? '' : 'Enter a complete address starting with http:// or https://.');
    if (!urlOk) problems.push({ input: urlInput, message: `${label} needs a valid HTTP or HTTPS URL. No shortcuts were removed.` });

    const remoteInput = editorControl(row, 'remote-url');
    const remoteRaw = remoteInput.value.trim();
    const remoteOk = !remoteRaw || Boolean(safeUrl(remoteRaw));
    markInvalid(remoteInput, remoteOk ? '' : 'Enter a complete image URL starting with http:// or https://, or clear the field.');
    if (!remoteOk) problems.push({ input: remoteInput, message: `${label} image URL must start with http:// or https://, or be cleared.` });

    for (const [control, min, max] of NUMBER_FIELDS) {
      const input = editorControl(row, control);
      const value = Number(input.value);
      const ok = input.value.trim() !== '' && Number.isFinite(value) && value >= min && value <= max;
      markInvalid(input, ok ? '' : `Enter a number from ${min} to ${max}.`);
      if (!ok) problems.push({ input, message: `${label} ${control} must be a number from ${min} to ${max}.` });
    }
  });

  return problems;
}

function applyEditorTo(target) {
  target.engine = $('#engine').value;
  target.clockFormat = $('#clock-format').value;
  target.labels = $('#labels').checked;

  const appearance = target.appearance;
  for (const [id, key] of [
    ['card-opacity', 'cardOpacity'], ['card-blur', 'cardBlur'], ['card-radius', 'cardRadius'],
    ['search-opacity', 'searchOpacity'], ['search-blur', 'searchBlur']
  ]) appearance[key] = Number($(`#${id}`).value);
  appearance.accent = $('#accent').value;
  appearance.hoverEffect = $('#hover-effect').value;
  const wallpaperRaw = $('#wallpaper-url').value.trim();
  appearance.wallpaperUrl = wallpaperRaw ? safeUrl(wallpaperRaw) : '';
  if (appearance.wallpaperUrl) appearance.wallpaperDataUrl = '';

  const rows = [...$('#shortcut-editor').querySelectorAll('.shortcut-editor-row')];
  rows.forEach((row, index) => {
    const item = target.shortcuts[index];
    if (!item) return;
    const value = (control) => editorControl(row, control)?.value ?? '';
    item.name = value('name').trim().slice(0, 24) || 'Shortcut';
    item.url = safeUrl(value('url')) || item.url;
    const config = item.iconConfig;
    config.source = value('source');
    config.style = value('style');
    config.fit = value('fit');
    config.fallback = value('fallback');
    config.size = Number(value('size'));
    config.opacity = Number(value('opacity'));
    config.blur = Number(value('blur'));
    const remoteRaw = value('remote-url').trim();
    config.url = remoteRaw ? safeUrl(remoteRaw) : '';
    if (config.source === 'url' && !config.url) config.source = 'favicon';
    if (config.source === 'local' && !config.dataUrl) config.source = 'favicon';
    if (config.source !== 'local') config.dataUrl = '';
  });

  return target;
}

function saveSettings() {
  if (!draftSettings || !settingsLoaded || loadFailed || savePending || pendingReads > 0 || externalConflict) return;

  const problems = validateEditor();
  if (problems.length) {
    const first = problems[0];
    const panel = first.input.closest('.dashboard-panel');
    if (panel && panel.hidden) setActiveTab(panel.id);
    setStatus(first.message, 'error');
    first.input.focus();
    first.input.reportValidity();
    return;
  }

  const saveButton = $('#save');
  const restoreFocus = document.activeElement === saveButton;
  const candidate = JSON.parse(JSON.stringify(draftSettings));
  applyEditorTo(candidate);

  let next;
  try {
    next = validateImportedSettings(candidate);
    const byteSize = estimateBytes(next);
    if (byteSize > STORAGE_BUDGET_BYTES) {
      setStatus(`Settings use ${(byteSize / (1024 * 1024)).toFixed(2)} MiB; the safe limit is 7 MiB. Reduce local icons or wallpaper before saving.`, 'error');
      return;
    }
  } catch (error) {
    setStatus(`Could not save settings: ${error.message}`, 'error');
    return;
  }

  const settle = () => {
    updateSaveAvailability();
    if (restoreFocus) saveButton?.focus();
  };

  savePending = true;
  saveConflictSeen = false;
  pendingSaveCandidate = next;
  updateSaveAvailability();
  setStatus('Saving settings…');
  chrome.storage.local.set({ ayanamiSettings: next }, () => {
    savePending = false;
    pendingSaveCandidate = null;
    if (chrome.runtime.lastError) {
      saveConflictSeen = false;
      setStatus(`Could not save settings: ${chrome.runtime.lastError.message}`, 'error');
      settle();
      return;
    }
    const commitSaved = () => {
      const committed = settingsSession.commit(next);
      settings = committed.saved;
      settingsLoaded = true;
      renderShortcuts();
      updateClock();
      draftSettings = committed.draft;
      populateSettings();
    };
    if (!saveConflictSeen) {
      commitSaved();
      setStatus('Settings saved.');
      settle();
      return;
    }
    saveConflictSeen = false;
    chrome.storage.local.get('ayanamiSettings', (data) => {
      const stored = data?.ayanamiSettings;
      if (!chrome.runtime.lastError && stored && !deepEqual(stored, next)) {
        settings = settingsSession.receive(stored).saved;
        settingsLoaded = true;
        externalConflict = true;
        renderShortcuts();
        updateClock();
        setStatus('Another tab saved newer settings during this save. Close and reopen Settings to keep them.', 'error');
        settle();
        return;
      }
      externalConflict = false;
      commitSaved();
      setStatus('Settings saved. Changes from another tab were overwritten; reopen Settings to review.');
      settle();
    });
  });
}

function exportSettings() {
  const blob = new Blob([JSON.stringify({ format: 'ayanami-backup', version: 1, settings }, null, 2)], { type: 'application/json' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = 'ayanami-backup.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  setStatus('Exported a backup of the last saved settings. Save edits first if you want them included.');
}

function startImport(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    setStatus('Backup is too large (maximum 8 MB).', 'error');
    $('#import-file').value = '';
    return;
  }
  const draftAtStart = draftSettings;
  const token = ++importReadToken;
  beginPendingRead();
  file.text().then((text) => {
    if (draftSettings !== draftAtStart || token !== importReadToken) return;
    const parsed = JSON.parse(text);
    if (parsed?.format !== 'ayanami-backup' || parsed?.version !== 1) {
      throw new Error('This is not a supported Ayanami backup (version 1).');
    }
    const imported = validateImportedSettings(parsed.settings);
    if (estimateBytes(imported) > STORAGE_BUDGET_BYTES) {
      throw new Error('This backup exceeds the safe 7 MiB settings limit.');
    }
    draftSettings = settingsSession.setDraft(imported);
    populateSettings();
    setStatus('Backup loaded into the editor. Save changes to apply it.');
  }).catch((error) => {
    if (draftSettings === draftAtStart && token === importReadToken) {
      setStatus(`Import failed: ${error.message || 'Invalid backup file.'}`, 'error');
    }
  }).finally(() => {
    if (token === importReadToken) $('#import-file').value = '';
    finishPendingRead();
  });
}

function onWallpaperUrlChange() {
  if (!draftSettings) return;
  wallpaperReadToken += 1;
  const value = $('#wallpaper-url').value.trim();
  if (value && !safeUrl(value)) {
    $('#wallpaper-url').setCustomValidity('Enter a full image URL starting with http:// or https://.');
    $('#wallpaper-url').reportValidity();
    setStatus('Wallpaper URL must start with http:// or https:// and point directly to an image.', 'error');
    return;
  }
  markInvalid($('#wallpaper-url'), '');
  draftSettings.appearance.wallpaperUrl = value ? safeUrl(value) : '';
  draftSettings.appearance.wallpaperDataUrl = '';
  $('#wallpaper-file').value = '';
  setStatus(value ? 'Wallpaper URL updated. Save changes to apply it.' : 'Default wallpaper selected. Save changes to apply it.');
}

function onWallpaperFileChange() {
  const file = $('#wallpaper-file').files?.[0];
  if (!file || !draftSettings) return;
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type) || file.size > MAX_WALLPAPER_BYTES) {
    setStatus('Wallpaper must be PNG, JPEG, or WebP and no larger than 3 MB.', 'error');
    $('#wallpaper-file').value = '';
    return;
  }
  const token = ++wallpaperReadToken;
  const draftAtStart = draftSettings;
  const reader = new FileReader();
  beginPendingRead();
  reader.onload = () => {
    try {
      if (draftSettings !== draftAtStart || token !== wallpaperReadToken) return;
      const dataUrl = String(reader.result);
      if (!validImageDataUrl(dataUrl, MAX_WALLPAPER_BYTES)) throw new Error('The selected wallpaper data is invalid.');
      draftSettings.appearance.wallpaperDataUrl = dataUrl;
      draftSettings.appearance.wallpaperUrl = '';
      $('#wallpaper-url').value = '';
      setStatus('Wallpaper loaded. Save changes to apply it.');
    } catch (error) {
      setStatus(error.message || 'Could not load that wallpaper.');
    } finally {
      finishPendingRead();
    }
  };
  reader.onerror = () => { setStatus('Could not read the wallpaper file.', 'error'); finishPendingRead(); };
  reader.onabort = () => finishPendingRead();
  reader.readAsDataURL(file);
}

$('#search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const query = $('#query').value.trim();
  if (!query) return;
  const engines = {
    duckduckgo: 'https://duckduckgo.com/?q=',
    google: 'https://www.google.com/search?q=',
    bing: 'https://www.bing.com/search?q='
  };
  const direct = safeUrl(query);
  window.location.href = direct && /^https?:\/\//i.test(query)
    ? direct
    : `${engines[settings.engine]}${encodeURIComponent(query)}`;
});

$('#settings-open').addEventListener('click', openSettings);
$('#cancel-settings').addEventListener('click', () => dialog.close());
$('#close-settings').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', closeSettings);
dialog.addEventListener('cancel', (event) => {
  if (!savePending) return;
  event.preventDefault();
  setStatus('Wait for the save operation to finish before closing settings.');
});

const tabs = [...document.querySelectorAll('.dashboard-tab')];
tabs.forEach((tab) => {
  tab.addEventListener('click', () => setActiveTab(tab.dataset.panel));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = tabs.indexOf(tab);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
      : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setActiveTab(tabs[next].dataset.panel, true);
  });
});

$('#add-shortcut').addEventListener('click', () => {
  if (!draftSettings) return;
  if (draftSettings.shortcuts.length >= MAX_SHORTCUTS) {
    setStatus(`Maximum ${MAX_SHORTCUTS} shortcuts.`);
    return;
  }
  const item = {
    name: 'New link',
    url: 'https://example.com/',
    iconConfig: { source: 'favicon', style: 'original', size: 32, opacity: 100, blur: 0, fit: 'contain', fallback: 'builtin', url: '', dataUrl: '' }
  };
  draftSettings.shortcuts.push(item);
  renderEditor({ key: getEditorKey(item), control: 'name' });
});

for (const id of ['card-opacity', 'card-blur', 'card-radius', 'search-opacity', 'search-blur']) {
  $(`#${id}`).addEventListener('input', updateRangeLabels);
}

$('#save').addEventListener('click', saveSettings);
$('#reset').addEventListener('click', () => {
  if (!draftSettings) return;
  draftSettings = settingsSession.setDraft(DEFAULTS);
  populateSettings();
  setStatus('Defaults loaded into the editor. Save changes to apply them.');
});
$('#export-settings').addEventListener('click', exportSettings);
$('#import-settings').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', (event) => startImport(event.target.files?.[0]));
$('#wallpaper-url').addEventListener('input', () => markInvalid($('#wallpaper-url'), ''));
$('#wallpaper-url').addEventListener('change', onWallpaperUrlChange);
$('#wallpaper-file').addEventListener('change', onWallpaperFileChange);
$('#clear-wallpaper').addEventListener('click', () => {
  if (!draftSettings) return;
  $('#wallpaper-url').setCustomValidity('');
  wallpaperReadToken += 1;
  draftSettings.appearance.wallpaperDataUrl = '';
  draftSettings.appearance.wallpaperUrl = '';
  $('#wallpaper-url').value = '';
  $('#wallpaper-file').value = '';
  setStatus('Default wallpaper selected. Save changes to apply it.');
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes.ayanamiSettings) return;
  const newValue = changes.ayanamiSettings.newValue ?? DEFAULTS;
  if (savePending && pendingSaveCandidate && deepEqual(newValue, pendingSaveCandidate)) return;
  if (deepEqual(newValue, settings)) return;
  const incoming = settingsSession.receive(newValue);
  settings = incoming.saved;
  settingsLoaded = true;
  loadFailed = false;
  if (savePending) saveConflictSeen = true;
  if (draftSettings) {
    externalConflict = true;
    setStatus('Settings changed in another tab. Close and reopen Settings before saving to avoid overwriting those changes.');
  } else {
    renderShortcuts();
    updateClock();
  }
  updateSaveAvailability();
});

function showLoadError(message) {
  loadFailed = true;
  settings = normalizeSettings(DEFAULTS);
  settingsSession.replace(DEFAULTS);
  renderShortcuts();
  updateClock();
  const banner = $('#load-error');
  if (banner) {
    banner.hidden = false;
    $('#load-error-message').textContent = message;
  }
  setStatus(message, 'error');
  updateSaveAvailability();
}

function loadSettings() {
  chrome.storage.local.get('ayanamiSettings', (data) => {
    if (chrome.runtime.lastError) {
      showLoadError(`Could not read saved settings: ${chrome.runtime.lastError.message}`);
      return;
    }
    try {
      settings = settingsSession.replace(data.ayanamiSettings || DEFAULTS);
      settingsLoaded = true;
      loadFailed = false;
      const banner = $('#load-error');
      if (banner) banner.hidden = true;
      renderShortcuts();
      updateClock();
    } catch (error) {
      showLoadError(`Saved settings could not be loaded: ${error.message}`);
      return;
    }
    updateSaveAvailability();
  });
}

setActiveTab('shortcuts-panel');
updateClock();
updateSaveAvailability();
setInterval(updateClock, 1000);
$('#load-retry')?.addEventListener('click', loadSettings);
loadSettings();
