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
  assert.match(app, /\['builtin', 'Generic globe'\]/);
  assert.match(app, /iconConfig: \{ source: 'favicon'/);
  assert.match(app, /if \(iconConfig\.fallback === 'letter'\)/);
  assert.match(app, /image\.addEventListener\('error'/);
  assert.doesNotMatch(app, /const iconPaths\s*=/);
});

test('the whole search bar focuses the input on click', () => {
  assert.match(app, /const searchForm = \$\('#search-form'\)/);
  assert.match(app, /searchForm\.addEventListener\('pointerdown'/);
  assert.match(app, /if \(event\.target\.closest\('\.search-submit'\)\) return;/);
  assert.match(app, /if \(document\.activeElement === searchInput\) return;/);
  assert.match(app, /searchInput\.focus\(\{ preventScroll: true \}\)/);
  assert.match(app, /searchInput\.setSelectionRange\(end, end\)/);
  assert.match(css, /\.search\{cursor:text\}/);
  assert.match(css, /\.search input\{height:100%\}/);
});

test('keyboard focus is visible and motion preference is respected', () => {
  assert.match(css, /\.shortcut:focus-visible\s*\{[^}]*outline:/s);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('save validates shortcut URLs and reports errors rather than filtering data away', () => {
  assert.match(app, /function validateEditor\(\)/);
  assert.match(app, /No shortcuts were removed/);
  assert.match(app, /Shortcut \$\{index \+ 1\} image URL must start with http:\/\/ or https:\/\/.|image URL must start with http:\/\/ or https:\/\/, or be cleared/);
  assert.match(app, /NUMBER_FIELDS = \[\['size', 16, 64\], \['opacity', 0, 100\], \['blur', 0, 5\]\]/);
  assert.doesNotMatch(app, /shortcuts\.map\([\s\S]{0,500}?\.filter\(s\s*=>\s*safeUrl/);
});

test('save validates a cloned candidate before touching the open draft', () => {
  assert.match(app, /const candidate = JSON\.parse\(JSON\.stringify\(draftSettings\)\)/);
  assert.match(app, /applyEditorTo\(candidate\)/);
  assert.match(app, /next = validateImportedSettings\(candidate\)/);
  assert.doesNotMatch(app, /draftSettings\.shortcuts\[index\]\.url = input\.value\.trim\(\)/);
});

test('validation reveals the panel of the first invalid field', () => {
  assert.match(app, /const panel = first\.input\.closest\('\.dashboard-panel'\)/);
  assert.match(app, /if \(panel && panel\.hidden\) setActiveTab\(panel\.id\)/);
  assert.match(app, /input\.setAttribute\('aria-invalid'/);
});

test('editor keeps keyboard focus through reorder, delete and save', () => {
  assert.match(app, /function moveShortcut\(item, delta\)/);
  assert.match(app, /renderEditor\(\{ key, control: 'drag' \}\)/);
  assert.match(app, /const fallbackIndex = Math\.min\(index, draftSettings\.shortcuts\.length - 1\)/);
  assert.match(app, /const restoreFocus = document\.activeElement === saveButton/);
  assert.match(app, /if \(restoreFocus\) saveButton\?\.focus\(\)/);
  assert.match(app, /row\.querySelector\(`\[data-editor-control="\$\{control\}"\]`\)\?\.focus\(\)/);
  assert.match(app, /setRowMode\(row, 'editing', \{ focus: false \}\)/);
});

test('status sits inside the sticky action bar with an error style', () => {
  assert.match(html, /<div class="settings-actions"><p id="settings-status" class="status" role="status" aria-live="polite"><\/p><div class="settings-buttons">/);
  assert.match(css, /\.settings-actions \.status\{flex:1/);
  assert.match(css, /\.status\.is-error\{color:/);
  assert.match(app, /status\.classList\.toggle\('is-error', kind === 'error'\)/);
});

test('shortcut settings stay collapsed to one compact row until requested', () => {
  assert.match(html, /<ol id="shortcut-editor" class="shortcut-list"><\/ol>/);
  assert.match(html, /id="shortcut-count" class="shortcut-count">0 of 12</);
  assert.match(html, /id="shortcut-announcer" class="sr-only" role="status" aria-live="polite"/);
  assert.match(html, /<div class="basics-strip" role="group" aria-label="New tab basics">/);
  assert.match(app, /data-part="customize"/);
  assert.match(app, /customize\.hidden = true/);
  assert.match(app, /data-chip="source"/);
  assert.match(app, /function setRowMode\(row, mode, \{ focus = true \} = \{\}\)/);
  assert.match(app, /function revealField\(input\)/);
  assert.match(css, /\.shortcut-item\{[\s\S]{0,160}grid-template-columns:20px 28px minmax\(0,1fr\) 32px/);
  assert.match(css, /\.item-customize\{[\s\S]{0,140}grid-column:1\/-1/);
  assert.doesNotMatch(css, /\.shortcut-editor-row\{/);
});

test('panel headings use real heading elements and ranges expose value text', () => {
  assert.doesNotMatch(html, /<label>Shortcuts<\/label>/);
  assert.match(html, /<h3 class="shortcut-heading-title">Shortcuts<\/h3>/);
  assert.match(html, /<h3 class="heading-title">Reset defaults<\/h3>/);
  assert.match(app, /input\.setAttribute\('aria-valuetext'/);
});

test('letter fallback is styled at the configured icon size', () => {
  assert.match(css, /\.shortcut-icon \.fallback-letter\{[\s\S]{0,220}font-size:calc\(var\(--icon-size,32px\) \* \.52\)/);
  assert.match(app, /Array\.from\(\(item\.name \|\| '\?'\)\.trim\(\) \|\| '\?'\)\[0\]\.toUpperCase\(\)/);
});

test('a removed storage key falls back to defaults and a failed wallpaper clears the background', () => {
  assert.match(app, /changes\.ayanamiSettings\.newValue \?\? DEFAULTS/);
  assert.doesNotMatch(app, /const newValue = changes\.ayanamiSettings\.newValue;\n\s+if \(!newValue\) return;/);
  assert.match(app, /image\.onerror = \(\) => \{[\s\S]{0,160}removeProperty\('background-image'\)/);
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

test('cross-tab changes are reconciled when the dialog closes or a save races', () => {
  assert.match(app, /function closeSettings\(\)[\s\S]{0,500}renderShortcuts\(\)/);
  assert.match(app, /if \(savePending\) saveConflictSeen = true/);
  assert.match(app, /Another tab saved newer settings during this save/);
  assert.match(app, /externalConflict = false;\n\s+commitSaved\(\);/);
});

test('storage read failures render defaults behind a retryable banner', () => {
  assert.match(app, /function showLoadError\(message\)/);
  assert.match(app, /#load-retry/);
  assert.match(html, /id="load-error" class="load-error" role="alert" hidden/);
  assert.match(html, /id="load-error-message"/);
});

test('dark favicons get a light halo so they stay legible on the wallpaper', () => {
  assert.match(css, /\.shortcut-icon img\{[\s\S]{0,260}drop-shadow\(0 0 1px rgba\(255,255,255,\.95\)\)/);
  assert.match(css, /\.item-icon \.shortcut-icon img,[\s\S]{0,80}width:22px!important;height:22px!important/);
});

test('manifest pins an explicit extension CSP without relaxing MV3 limits', () => {
  const csp = manifest.content_security_policy.extension_pages;
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /img-src 'self' https: http: data:/);
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'none'/);
  assert.doesNotMatch(csp, /unsafe-eval|unsafe-inline|\*\s*;|\*$/);
});

test('appearance discloses image fetches and that nothing is uploaded', () => {
  assert.match(html, /id="privacy-note" class="section-note privacy-note"/);
  assert.match(html, /no analytics, no third-party favicon proxy, and nothing is uploaded/);
  assert.match(html, /Settings and backups never leave this browser profile/);
  assert.match(css, /\.privacy-note\{/);
});

test('documented version matches the manifest', () => {
  const version = manifest.version.replaceAll('.', '\\.');
  const txt = fs.readFileSync(path.join(root, 'README.txt'), 'utf8');
  const md = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.match(txt, new RegExp(`Version ${version}\\b`));
  assert.match(md, new RegExp(`What's new in ${version}\\b`));
  assert.match(txt, new RegExp(`v${version}\\b`));
});

test('state comparison ignores storage key order and never misfires on our own save', () => {
  assert.match(app, /function canonicalize\(value\)/);
  assert.match(app, /Object\.keys\(value\)\.sort\(\)/);
  assert.match(app, /JSON\.stringify\(canonicalize\(left\)\) === JSON\.stringify\(canonicalize\(right\)\)/);
  assert.doesNotMatch(app, /JSON\.stringify\(left\) === JSON\.stringify\(right\)/);
});
