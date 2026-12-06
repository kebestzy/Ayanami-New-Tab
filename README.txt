AYANAMI — CHROMIUM NEW TAB
Version 1.2.0

Install (Chrome, Chromium, Brave, Edge):
1. Extract ayanami-chromium.zip to a permanent folder.
2. Open chrome://extensions (or brave://extensions / edge://extensions).
3. Enable Developer mode.
4. Click “Load unpacked” and select the extracted ayanami-chromium folder.
5. Open a new tab.

This is an unpacked developer extension. Keep the extracted folder in place; Chromium does not install a raw ZIP directly.

Features:
- Preserves the existing Ayanami new-tab layout, supplied wallpaper, clock, search bar and default shortcut set.
- Search with DuckDuckGo, Google or Bing; direct http(s) URLs can also be opened.
- Dashboard with a one-line-per-shortcut list: click a name to edit, drag the handle (or press ↑/↓ on it) to reorder, and use the row menu to remove.
- Per-shortcut icon source on demand: Auto favicon, Image URL, or Upload, with size/opacity/blur/fit/fallback behind “More options”.
- Icon style: original colors, monochrome grey-blue, or Ayanami blue tint.
- Per-icon size, opacity, blur, contain/cover fit, and generic globe or first-letter fallback when an image cannot load.
- Separate shortcut background opacity/blur/radius and search-bar opacity/blur.
- Accent color, hover animation, optional wallpaper URL or local wallpaper.
- Settings use a validated draft: Cancel and Escape discard unsaved changes; Save preserves any invalid shortcut and reports the error.
- Import/export JSON backup, including validated local image data. Export contains the last saved settings; save changes first to include edits.
- Settings stored locally using chrome.storage.local.
- No remote scripts, fonts, analytics, or external dependencies.

Notes:
- Local shortcut icons: PNG, JPEG, WebP, GIF or SVG, up to 512 KB per icon.
- Local wallpaper: PNG, JPEG or WebP, up to 3 MB.
- Site favicons are loaded from the shortcut origin at `/favicon.ico`. Sites with nonstandard favicon paths use the local fallback; no third-party favicon service is contacted.
- Optional remote icons and wallpapers must be direct http(s) image URLs. Hosts may block image loading; an unavailable wallpaper leaves the bundled wallpaper in place.
- Settings and imported images are stored locally by the browser; backup is recommended before moving or resetting the extension.
- Run the local checks with `node --test tests/*.test.js`; no package installation or build step is required.

Changes in v1.2.0 (shortcut settings redesign):
- Shortcut settings are now a compact list: one 44px row per shortcut shows its icon, name and host.
- Name and URL are edited inline on the row; icon source, style and advanced icon fields open only when requested.
- Reorder with the drag handle, the arrow keys on the handle, or the row menu; remove from the same menu.
- Search engine, clock format and labels moved into a single one-line strip above the list.
- The Shortcuts panel went from 2873px to 420px tall for six shortcuts, and from 84 always-visible controls to 18 (3 per row).
- Validation still runs before saving and now reveals the collapsed row and field that needs attention.
- No storage-schema change: existing settings and backups load unchanged.

After updating, open chrome://extensions and click Reload on Ayanami, then reload any open new-tab page.
