# Ayanami New Tab

A clean, customizable new-tab page for Chromium browsers. Ayanami replaces the default new tab with a calm wallpaper, a live clock, web search, and quick links to your favorite sites.

## Screenshot

![Ayanami New Tab page](screenshots/ayanami-new-tab.png)

## Features

- **Personal dashboard:** supplied wallpaper, date and live clock, search bar, and shortcut grid.
- **Web search:** choose DuckDuckGo, Google, or Bing; enter a full `http://` or `https://` address to navigate directly.
- **Custom shortcuts:** a compact list of up to 12 shortcuts — click a name to edit it inline, drag to reorder, and open a row menu for icon options or removal.
- **Automatic site icons:** shortcuts use the site's `/favicon.ico` when available. If it cannot load, show a generic globe or the shortcut's first letter. Local images and direct image URLs are also supported.
- **Appearance controls:** adjust icon size, opacity, blur, and fit; shortcut backgrounds; search-bar appearance; accent color; hover effect; and wallpaper.
- **Settings backup:** export and import validated JSON settings. Changes are edited as a draft and apply only when saved.
- **Keyboard and motion support:** accessible settings tabs, visible keyboard focus, and reduced-motion preferences.

## Install

Ayanami is a developer-mode extension. It is not installed from the Chrome Web Store.

1. Download this repository using **Code → Download ZIP** and extract it, or clone it with Git.
2. Open the extensions page for your browser:
   - Chrome or Chromium: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
3. Turn on **Developer mode**.
4. Select **Load unpacked** and choose the extracted repository folder containing `manifest.json`.
5. Open a new tab. To apply an update, return to the extensions page and click **Reload** on Ayanami.

Keep the extracted folder in place while using the unpacked extension.

## What's new in 1.2.0

- Shortcut settings became a compact list: each row is one line with its icon, name and host instead of a full icon form.
- Name and URL edit inline; **Customize icon** opens three source chips (Auto favicon / Image / Upload), style chips, and a **More options** section for size, opacity, blur, fit and fallback.
- Reorder by dragging the handle, pressing the arrow keys on it, or using the row menu, which also holds **Remove**.
- The search engine, clock format and labels controls are a single strip above the list.
- For six shortcuts the panel is 420px tall with 18 visible controls, down from 2873px and 84 controls.
- Saving still validates every shortcut and now uncollapses the row and field that needs attention.

## Configure

Open the settings button on the new-tab page to manage shortcuts, appearance, and backups. Shortcut edits remain a draft until saved; **Cancel** or **Escape** discards unsaved changes.

In **Shortcuts**, click a shortcut name to edit its name and URL, or drag its handle to reorder it. The row menu holds **Customize icon** (source, style, and advanced options) and **Remove shortcut**.

Favicons are requested directly from each shortcut's own site at `/favicon.ico`; no third-party favicon proxy is used. Some sites use a different favicon location or block image loading, in which case the selected fallback is shown. You can choose a local icon or provide a direct image URL instead.

## Privacy and permissions

Ayanami requests the browser's `storage` permission to save settings locally with `chrome.storage.local`. It does not include analytics, tracking, remote scripts, or external font dependencies. Sites are contacted by the browser when loading their favicon or when you open a shortcut; an optional remote wallpaper or icon also loads from its specified URL.

## Image limits

- Local shortcut icons: PNG, JPEG, WebP, GIF, or SVG; up to 512 KB each.
- Local wallpaper: PNG, JPEG, or WebP; up to 3 MB.
- Total settings data is limited to a safe 7 MiB budget.

## Development checks

No package installation or build step is required. With Node.js installed, run:

```sh
node --check app.js
node --check settings-core.js
node --test tests/*.test.js
```

The extension uses Manifest V3 and plain HTML, CSS, and JavaScript.
