AYANAMI — CHROMIUM NEW TAB
Version 1.1.4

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
- Dashboard with shortcut add/edit/delete/reorder (up/down).
- Per-shortcut icon source: the website favicon derived from the shortcut URL, a local image file, or a direct image URL.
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

UI updates in v1.1.3: site-derived shortcut favicons, generic offline fallback, and restored settings save budget import.

Fixes in v1.1.4:
- Closing Settings now repaints the page, so a change from another tab is never left stale.
- A save that races another tab is reconciled instead of quietly overwriting it and locking Save.
- A failed settings read now shows the default shortcuts plus a visible Retry banner.
- Shortcut, wallpaper, remote-icon and size/opacity/blur fields are validated before saving, on a copy of the draft, and the panel holding the first invalid field is revealed.
- Keyboard focus survives reorder, delete and save; the status line sits in the sticky action bar with red error styling.
- Embedded-credential URLs (https://host@evil.example/) are rejected, and imported backups must use http(s) shortcut URLs.
- Dark favicons get a light halo on the wallpaper, the letter fallback is styled, emoji initials stay intact, and a failing wallpaper returns to the default.
- manifest declares an explicit extension CSP; the Appearance panel discloses per-new-tab image loading.

After updating, open chrome://extensions and click Reload on Ayanami, then reload any open new-tab page.
