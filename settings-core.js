(function (root) {
  'use strict';

  const MAX_SHORTCUTS = 12;
  const MAX_ICON_BYTES = 512 * 1024;
  const MAX_WALLPAPER_BYTES = 3 * 1024 * 1024;
  const STORAGE_BUDGET_BYTES = 7 * 1024 * 1024;
  const ENGINES = new Set(['duckduckgo', 'google', 'bing']);
  const CLOCK_FORMATS = new Set(['12', '24']);
  const HOVER_EFFECTS = new Set(['lift', 'glow', 'scale', 'none']);
  const ICON_SOURCES = new Set(['favicon', 'builtin', 'local', 'url']);
  const ICON_STYLES = new Set(['original', 'mono', 'tint']);
  const ICON_FITS = new Set(['contain', 'cover']);
  const ICON_FALLBACKS = new Set(['builtin', 'letter']);
  const DEFAULTS = {
    engine: 'duckduckgo',
    clockFormat: '24',
    labels: true,
    appearance: {
      cardOpacity: 0,
      cardBlur: 0,
      cardRadius: 0,
      searchOpacity: 7.5,
      searchBlur: 12,
      accent: '#b4dcff',
      hoverEffect: 'lift',
      wallpaperUrl: '',
      wallpaperDataUrl: ''
    },
    shortcuts: [
      ['Reddit', 'https://www.reddit.com/'],
      ['GitHub', 'https://github.com/'],
      ['FMHY', 'https://fmhy.net/'],
      ['Vercel', 'https://vercel.com/'],
      ['ChatGPT', 'https://chatgpt.com/'],
      ['Muse', 'https://muse.ai/']
    ].map(([name, url]) => ({
      name,
      url,
      iconConfig: { source: 'favicon', style: 'original', size: 32, opacity: 100, blur: 0, fit: 'contain', fallback: 'builtin' }
    }))
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function safeUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value.trim());
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      if (url.username || url.password) return null;
      return url.href;
    } catch {
      return null;
    }
  }

  function faviconUrlFromShortcut(value) {
    const normalized = safeUrl(value);
    if (!normalized) return '';
    try {
      const origin = new URL(normalized).origin;
      return `${origin}/favicon.ico`;
    } catch {
      return '';
    }
  }

  function validImageUrl(value) {
    if (typeof value !== 'string') return false;
    if (/^data:/i.test(value)) return validImageDataUrl(value, MAX_WALLPAPER_BYTES);
    return safeUrl(value) !== null;
  }

  function validImageDataUrl(value, maxBytes) {
    if (typeof value !== 'string') return false;
    const match = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,([A-Za-z0-9+/]*={0,2})$/i.exec(value);
    if (!match || match[2].length === 0) return false;
    const payload = match[2];
    const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
    const estimatedBytes = Math.floor((payload.length * 3) / 4) - padding;
    return estimatedBytes > 0 && estimatedBytes <= maxBytes;
  }

  function boundedNumber(value, fallback, min, max) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  }

  function normalizeSettings(raw) {
    const source = isRecord(raw) ? raw : {};
    const sourceAppearance = isRecord(source.appearance) ? source.appearance : {};
    const appearance = {
      cardOpacity: boundedNumber(sourceAppearance.cardOpacity, DEFAULTS.appearance.cardOpacity, 0, 40),
      cardBlur: boundedNumber(sourceAppearance.cardBlur, DEFAULTS.appearance.cardBlur, 0, 24),
      cardRadius: boundedNumber(sourceAppearance.cardRadius, DEFAULTS.appearance.cardRadius, 0, 24),
      searchOpacity: boundedNumber(sourceAppearance.searchOpacity, DEFAULTS.appearance.searchOpacity, 0, 30),
      searchBlur: boundedNumber(sourceAppearance.searchBlur, DEFAULTS.appearance.searchBlur, 0, 24),
      accent: typeof sourceAppearance.accent === 'string' && /^#[\da-f]{6}$/i.test(sourceAppearance.accent)
        ? sourceAppearance.accent
        : DEFAULTS.appearance.accent,
      hoverEffect: HOVER_EFFECTS.has(sourceAppearance.hoverEffect) ? sourceAppearance.hoverEffect : DEFAULTS.appearance.hoverEffect,
      wallpaperUrl: safeUrl(sourceAppearance.wallpaperUrl || '') || '',
      wallpaperDataUrl: validImageDataUrl(sourceAppearance.wallpaperDataUrl, MAX_WALLPAPER_BYTES)
        ? sourceAppearance.wallpaperDataUrl
        : ''
    };
    if (appearance.wallpaperDataUrl) appearance.wallpaperUrl = '';

    const incomingShortcuts = Array.isArray(source.shortcuts) ? source.shortcuts : clone(DEFAULTS.shortcuts);
    const shortcuts = incomingShortcuts.slice(0, MAX_SHORTCUTS).filter(isRecord).map((shortcut) => {
      const incomingConfig = isRecord(shortcut.iconConfig) ? shortcut.iconConfig : {};
      const config = {
        source: incomingConfig.source === 'local' || incomingConfig.source === 'url' ? incomingConfig.source : 'favicon',
        style: ICON_STYLES.has(incomingConfig.style) ? incomingConfig.style : 'original',
        size: boundedNumber(incomingConfig.size, 32, 16, 64),
        opacity: boundedNumber(incomingConfig.opacity, 100, 0, 100),
        blur: boundedNumber(incomingConfig.blur, 0, 0, 5),
        fit: ICON_FITS.has(incomingConfig.fit) ? incomingConfig.fit : 'contain',
        fallback: ICON_FALLBACKS.has(incomingConfig.fallback) ? incomingConfig.fallback : 'builtin',
        url: safeUrl(incomingConfig.url || '') || '',
        dataUrl: validImageDataUrl(incomingConfig.dataUrl, MAX_ICON_BYTES) ? incomingConfig.dataUrl : ''
      };
      if (config.source === 'local' && !config.dataUrl) config.source = 'favicon';
      if (config.source === 'url' && !config.url) config.source = 'favicon';
      return {
        name: (typeof shortcut.name === 'string' ? shortcut.name.trim() : '').slice(0, 24) || 'Shortcut',
        url: safeUrl(shortcut.url) || '',
        iconConfig: config
      };
    });

    return {
      engine: ENGINES.has(source.engine) ? source.engine : DEFAULTS.engine,
      clockFormat: CLOCK_FORMATS.has(String(source.clockFormat)) ? String(source.clockFormat) : DEFAULTS.clockFormat,
      labels: typeof source.labels === 'boolean' ? source.labels : DEFAULTS.labels,
      appearance,
      shortcuts
    };
  }

  function assertOptionalNumber(object, key, min, max, path) {
    if (object[key] === undefined) return;
    if (typeof object[key] !== 'number' || !Number.isFinite(object[key]) || object[key] < min || object[key] > max) {
      throw new Error(`${path}.${key} must be a number from ${min} to ${max}.`);
    }
  }

  function validateImportedSettings(raw) {
    if (!isRecord(raw)) throw new Error('Backup settings must be an object.');
    if (raw.engine !== undefined && !ENGINES.has(raw.engine)) throw new Error('Backup contains an unsupported search engine.');
    if (raw.clockFormat !== undefined && !CLOCK_FORMATS.has(String(raw.clockFormat))) throw new Error('Backup contains an unsupported clock format.');
    if (raw.labels !== undefined && typeof raw.labels !== 'boolean') throw new Error('Backup shortcut-label setting is invalid.');

    const appearance = raw.appearance === undefined ? {} : raw.appearance;
    if (!isRecord(appearance)) throw new Error('Backup appearance settings must be an object.');
    for (const [key, min, max] of [
      ['cardOpacity', 0, 40], ['cardBlur', 0, 24], ['cardRadius', 0, 24],
      ['searchOpacity', 0, 30], ['searchBlur', 0, 24]
    ]) assertOptionalNumber(appearance, key, min, max, 'appearance');
    if (appearance.accent !== undefined && (typeof appearance.accent !== 'string' || !/^#[\da-f]{6}$/i.test(appearance.accent))) {
      throw new Error('Backup accent color is invalid.');
    }
    if (appearance.hoverEffect !== undefined && !HOVER_EFFECTS.has(appearance.hoverEffect)) {
      throw new Error('Backup shortcut hover effect is unsupported.');
    }
    if (appearance.wallpaperUrl !== undefined && appearance.wallpaperUrl !== '' && !safeUrl(appearance.wallpaperUrl)) {
      throw new Error('Backup wallpaper URL must use HTTP or HTTPS.');
    }
    if (appearance.wallpaperDataUrl !== undefined && appearance.wallpaperDataUrl !== '' && !validImageDataUrl(appearance.wallpaperDataUrl, MAX_WALLPAPER_BYTES)) {
      throw new Error('Backup local wallpaper must be a valid image up to 3 MB.');
    }

    if (!Array.isArray(raw.shortcuts) || raw.shortcuts.length > MAX_SHORTCUTS) {
      throw new Error(`Backup must contain between 0 and ${MAX_SHORTCUTS} shortcuts.`);
    }
    raw.shortcuts.forEach((shortcut, index) => {
      const path = `shortcuts[${index}]`;
      if (!isRecord(shortcut)) throw new Error(`${path} must be an object.`);
      if (shortcut.name !== undefined && typeof shortcut.name !== 'string') throw new Error(`${path}.name must be text.`);
      if (shortcut.url !== undefined && typeof shortcut.url !== 'string') throw new Error(`${path}.url must be text.`);
      if (shortcut.url !== undefined && shortcut.url !== '' && !safeUrl(shortcut.url)) {
        throw new Error(`${path}.url must use HTTP or HTTPS without embedded credentials.`);
      }
      if (shortcut.icon !== undefined && typeof shortcut.icon !== 'string') throw new Error(`${path}.icon must be text.`);
      const config = shortcut.iconConfig === undefined ? {} : shortcut.iconConfig;
      if (!isRecord(config)) throw new Error(`${path}.iconConfig must be an object.`);
      if (config.source !== undefined && !ICON_SOURCES.has(config.source)) throw new Error(`${path}.iconConfig.source is unsupported.`);
      if (config.style !== undefined && !ICON_STYLES.has(config.style)) throw new Error(`${path}.iconConfig.style is unsupported.`);
      if (config.fit !== undefined && !ICON_FITS.has(config.fit)) throw new Error(`${path}.iconConfig.fit is unsupported.`);
      if (config.fallback !== undefined && !ICON_FALLBACKS.has(config.fallback)) throw new Error(`${path}.iconConfig.fallback is unsupported.`);
      for (const [key, min, max] of [['size', 16, 64], ['opacity', 0, 100], ['blur', 0, 5]]) {
        assertOptionalNumber(config, key, min, max, `${path}.iconConfig`);
      }
      if (config.url !== undefined && config.url !== '' && !safeUrl(config.url)) throw new Error(`${path}.iconConfig.url must use HTTP or HTTPS.`);
      if (config.dataUrl !== undefined && config.dataUrl !== '' && !validImageDataUrl(config.dataUrl, MAX_ICON_BYTES)) {
        throw new Error(`${path} local icon must be a valid image up to 512 KB.`);
      }
      if (config.source === 'local' && !config.dataUrl) throw new Error(`${path} selects a local icon but contains no valid image.`);
      if (config.source === 'url' && !config.url) throw new Error(`${path} selects an image URL but contains no valid URL.`);
    });

    return normalizeSettings(raw);
  }

  function createSettingsSession(initial) {
    let saved = normalizeSettings(initial);
    let draft = null;
    return {
      open() {
        draft = clone(saved);
        return draft;
      },
      getDraft() {
        return draft;
      },
      setDraft(value) {
        if (!draft) throw new Error('No settings draft is open.');
        draft = normalizeSettings(value);
        return draft;
      },
      discard() {
        draft = null;
      },
      commit(value) {
        saved = normalizeSettings(value);
        draft = clone(saved);
        return { saved: clone(saved), draft };
      },
      receive(value) {
        saved = normalizeSettings(value);
        return { saved: clone(saved), hasDraft: draft !== null };
      },
      replace(value) {
        saved = normalizeSettings(value);
        draft = null;
        return clone(saved);
      }
    };
  }

  function estimateBytes(value) {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength;
  }

  const api = {
    MAX_SHORTCUTS,
    MAX_ICON_BYTES,
    MAX_WALLPAPER_BYTES,
    STORAGE_BUDGET_BYTES,
    DEFAULTS: clone(DEFAULTS),
    clone,
    safeUrl,
    faviconUrlFromShortcut,
    validImageUrl,
    validImageDataUrl,
    normalizeSettings,
    validateImportedSettings,
    createSettingsSession,
    estimateBytes
  };

  root.AyanamiCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
