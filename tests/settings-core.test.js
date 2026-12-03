'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../settings-core.js');

const tinyPng = `data:image/png;base64,${Buffer.from('png-test').toString('base64')}`;

 test('normalizes invalid enums and malformed shortcuts to safe defaults', () => {
  const normalized = core.normalizeSettings({
    engine: 'javascript:',
    clockFormat: 'sometimes',
    appearance: { hoverEffect: 'lift glow', cardOpacity: 1000 },
    shortcuts: [null, { name: 42, url: {}, iconConfig: { source: 'unknown', style: 'neon' } }]
  });
  assert.equal(normalized.engine, 'duckduckgo');
  assert.equal(normalized.clockFormat, '24');
  assert.equal(normalized.appearance.hoverEffect, 'lift');
  assert.equal(normalized.appearance.cardOpacity, 40);
  assert.equal(normalized.shortcuts.length, 1);
  assert.equal(normalized.shortcuts[0].name, 'Shortcut');
  assert.equal(normalized.shortcuts[0].iconConfig.source, 'favicon');
});

test('derives a same-origin favicon URL from a shortcut address', () => {
  assert.equal(core.faviconUrlFromShortcut('https://example.com/path/page?search=1'), 'https://example.com/favicon.ico');
  assert.equal(core.faviconUrlFromShortcut('http://localhost:8080/path'), 'http://localhost:8080/favicon.ico');
  assert.equal(core.faviconUrlFromShortcut('javascript:alert(1)'), '');
  assert.equal(core.faviconUrlFromShortcut('example.com'), '');
});

test('migrates legacy built-in icons to site favicons and preserves explicit overrides', () => {
  assert.ok(core.DEFAULTS.shortcuts.every((shortcut) => shortcut.iconConfig.source === 'favicon'));
  const legacy = core.clone(core.DEFAULTS);
  legacy.shortcuts[0].iconConfig.source = 'builtin';
  assert.equal(core.validateImportedSettings(legacy).shortcuts[0].iconConfig.source, 'favicon');

  const custom = core.clone(core.DEFAULTS);
  custom.shortcuts[0].iconConfig.source = 'url';
  custom.shortcuts[0].iconConfig.url = 'https://icons.example/icon.png';
  assert.equal(core.normalizeSettings(custom).shortcuts[0].iconConfig.source, 'url');
  assert.equal(core.normalizeSettings(custom).shortcuts[0].iconConfig.url, 'https://icons.example/icon.png');
});

test('rejects unsupported or malformed imported backup fields', () => {
  const base = core.clone(core.DEFAULTS);
  base.appearance.hoverEffect = 'lift glow';
  assert.throws(() => core.validateImportedSettings(base), /hover effect is unsupported/);

  const withNullShortcut = core.clone(core.DEFAULTS);
  withNullShortcut.shortcuts[0] = null;
  assert.throws(() => core.validateImportedSettings(withNullShortcut), /must be an object/);

  const badIcon = core.clone(core.DEFAULTS);
  badIcon.shortcuts[0].iconConfig.size = 1000;
  assert.throws(() => core.validateImportedSettings(badIcon), /size must be a number/);
});

test('validates local image payload type and size', () => {
  assert.equal(core.validImageDataUrl(tinyPng, core.MAX_ICON_BYTES), true);
  assert.equal(core.validImageDataUrl('data:text/html;base64,PGgxPk5vPC9oMT4=', core.MAX_ICON_BYTES), false);
  const oversized = `data:image/png;base64,${'A'.repeat(Math.ceil((core.MAX_ICON_BYTES + 1) * 4 / 3))}`;
  assert.equal(core.validImageDataUrl(oversized, core.MAX_ICON_BYTES), false);
});

test('URL policy only accepts http and https', () => {
  assert.equal(core.safeUrl('https://example.com'), 'https://example.com/');
  assert.equal(core.safeUrl('http://localhost:8080/path'), 'http://localhost:8080/path');
  assert.equal(core.safeUrl('javascript:alert(1)'), null);
  assert.equal(core.safeUrl('example.com'), null);
});

test('tracks draft, discard, commit and external updates without leakage', () => {
  const session = core.createSettingsSession(core.DEFAULTS);
  const firstDraft = session.open();
  firstDraft.shortcuts[0].name = 'Uncommitted';
  session.discard();
  assert.equal(session.open().shortcuts[0].name, 'Reddit');

  const committed = core.clone(core.DEFAULTS);
  committed.shortcuts[0].name = 'Committed';
  session.commit(committed);
  assert.equal(session.open().shortcuts[0].name, 'Committed');

  const external = core.clone(core.DEFAULTS);
  external.shortcuts[0].name = 'Other tab';
  assert.equal(session.receive(external).hasDraft, true);
  assert.equal(session.open().shortcuts[0].name, 'Other tab');
});

test('measures serialized settings in bytes, including non-ASCII text', () => {
  const latin = { name: 'A' };
  const unicode = { name: '雪' };
  assert.ok(core.estimateBytes(unicode) > core.estimateBytes(latin));
});

test('accepts backup data URL only for the supported source and within limit', () => {
  const backup = core.clone(core.DEFAULTS);
  backup.shortcuts[0].iconConfig = { ...backup.shortcuts[0].iconConfig, source: 'local', dataUrl: tinyPng };
  assert.equal(core.validateImportedSettings(backup).shortcuts[0].iconConfig.dataUrl, tinyPng);
});

test('URL policy rejects embedded credentials and keeps http(s) only', () => {
  assert.equal(core.safeUrl('https://user:pass@example.com/bg.png'), null);
  assert.equal(core.safeUrl('https://github.com@evil.example/'), null);
  assert.equal(core.safeUrl('http://localhost:8080/path'), 'http://localhost:8080/path');
  assert.equal(core.safeUrl('javascript:alert(1)'), null);
});

test('backup validation rejects unsafe shortcut URLs instead of filtering them', () => {
  for (const url of ['javascript:alert(1)', 'example.com', 'https://user:pass@example.com/']) {
    const backup = core.clone(core.DEFAULTS);
    backup.shortcuts[0].url = url;
    assert.throws(() => core.validateImportedSettings(backup), /must use HTTP or HTTPS/);
  }
  const empty = core.clone(core.DEFAULTS);
  empty.shortcuts[0].url = '';
  assert.equal(core.validateImportedSettings(empty).shortcuts[0].url, '');
});

test('normalization drops unsafe stored shortcut URLs instead of rendering them', () => {
  const normalized = core.normalizeSettings({
    ...core.clone(core.DEFAULTS),
    shortcuts: [{ name: 'Credentialed', url: 'https://github.com@evil.example/' }]
  });
  assert.equal(normalized.shortcuts[0].url, '');
  assert.equal(normalized.shortcuts[0].name, 'Credentialed');
});
