'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('manifest runtime files and icons exist', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.chrome_url_overrides.newtab, 'index.html');
  const refs = [manifest.chrome_url_overrides.newtab, 'settings-core.js', 'app.js', 'style.css', ...Object.values(manifest.icons)];
  for (const ref of refs) assert.equal(fs.existsSync(path.join(root, ref)), true, `${ref} should exist`);
});

test('app imports every runtime storage budget it checks before save/import', () => {
  const imports = app.slice(0, app.indexOf('} = globalThis.AyanamiCore;'));
  assert.match(imports, /STORAGE_BUDGET_BYTES/);
  assert.match(app, /byteSize > STORAGE_BUDGET_BYTES/);
  assert.match(app, /estimateBytes\(imported\) > STORAGE_BUDGET_BYTES/);
});

test('settings dialog and tabs expose accessible relationships', () => {
  assert.match(html, /<dialog[^>]+aria-labelledby="settings-title"/);
  assert.match(html, /role="tablist"/);
  for (const panel of ['shortcuts', 'appearance', 'data']) {
    assert.match(html, new RegExp(`id="${panel}-tab"[^>]+aria-controls="${panel}-panel"`));
    assert.match(html, new RegExp(`id="${panel}-panel"[^>]+aria-labelledby="${panel}-tab"`));
  }
  assert.match(app, /event\.key === 'ArrowRight'/);
  assert.match(app, /region\.inert = savePending/);
});

test('shortcuts use their website favicon with a generic local fallback', () => {
  assert.match(app, /iconConfig\.source === 'favicon'[\s\S]{0,100}faviconUrlFromShortcut\(item\.url\)/);
  assert.match(app, /\['favicon', 'Website favicon \(automatic\)'\]/);
  assert.match(app, /\['builtin', 'Generic globe fallback'\]/);
  assert.match(app, /iconConfig: \{ source: 'favicon'/);
  assert.match(app, /if \(iconConfig\.fallback === 'letter'\)/);
  assert.match(app, /image\.addEventListener\('error'/);
  assert.doesNotMatch(app, /const iconPaths\s*=/);
});

test('keyboard focus is visible and motion preference is respected', () => {
  assert.match(css, /\.shortcut:focus-visible\s*\{[^}]*outline:/s);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('save validates shortcut URLs and reports errors rather than filtering data away', () => {
  assert.match(app, /function validateShortcutUrls\(\)/);
  assert.match(app, /No shortcuts were removed/);
  assert.doesNotMatch(app, /shortcuts\.map\([\s\S]{0,500}?\.filter\(s\s*=>\s*safeUrl/);
});

test('README embeds the project screenshot from a tracked image asset', () => {
  assert.match(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), /!\[Ayanami New Tab page\]\(screenshots\/ayanami-new-tab\.png\)/);
  assert.equal(fs.existsSync(path.join(root, 'screenshots', 'ayanami-new-tab.png')), true);
});

test('the restored page stylesheet contains its layout and full wallpaper treatment', () => {
  assert.ok(Buffer.byteLength(css, 'utf8') > 15_000, 'stylesheet must not be accidentally truncated');
  for (const selector of ['.stage{', '.clock{', '.search{', '.shortcuts{', '.footer{']) {
    assert.ok(css.includes(selector), `stylesheet is missing ${selector}`);
  }
  assert.match(css, /assets\/wallpaper\.png/);
});

test('the obsolete mutating patch generator is not part of the runtime', () => {
  assert.equal(fs.existsSync(path.join(root, 'patch.py')), false);
});
