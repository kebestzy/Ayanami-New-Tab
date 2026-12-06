# Rancangan: Shortcut Settings yang Minimalis

Status: **sudah dieksekusi** (versi 1.2.0). Hasil terukur ada di bagian 12.

Screenshot hasil: `docs/shots/rest.png`, `docs/shots/edit.png`, `docs/shots/custom.png`.

---

## 1. Temuan audit (kenapa terasa clutter)

Panel **Shortcuts & icons** saat ini menampilkan *semua* kontrol untuk *semua* shortcut, selalu terbuka.

| Fakta di kode | Dampak |
| --- | --- |
| `renderEditor()` di `app.js:281-505` membuat 15 elemen per baris: `name`, `url`, `↑`, `↓`, `×`, `source`, `style`, `size`, `opacity`, `blur`, `fit`, `fallback`, file picker, `remote-url`, `preview` | 6 shortcut default = **90 kontrol**; 12 (maks) = **180 kontrol** dalam satu panel |
| `.icon-controls` = grid 3 kolom × 3 baris (`repeat(3, minmax(0,1fr))`) di setiap baris | Tiap baris setinggi ± 3 baris form; panel jadi panjang dan "berat" |
| Selector `source` (Favicon/Local/URL) + file input + URL input tampil bersamaan | Tiga cara mengisi ikon terlihat sekaligus, padahal hanya satu yang relevan |
| Field `size`, `opacity`, `blur`, `fit`, `fallback` selamanya terlihat | 90% pengguna hanya butuh nama + URL; sisanya noise |
| Tombol `↑ ↓ ×` permanen per baris | 3 tombol × 6 = 18 tombol aksi kecil, bersaing dengan input |
| `Search engine`, `Clock format`, `Shortcut labels` ada di tab yang sama, masing-masing dengan `<p>` deskripsi | 3 baris tambahan (~200px) yang bukan soal shortcut |
| Preview ikon berupa kotak `38×38` terpisah di dalam panel | Duplikasi info (ikon sudah terlihat di halaman new tab) |
| Tidak ada state "collapse" / "edit mode" sama sekali | Tidak ada progressive disclosure; semua atau tidak sama sekali |
| Reorder hanya lewat `↑ ↓`, tidak ada drag | Aksi paling sering (menyusun ulang) justru paling berisik |

Sasaran terukur: **dari 15 kontrol/baris (90–180 total) menjadi 2 kontrol terlihat/baris + maksimal 9 saat benar-benar dibuka.**

---

## 2. Prinsip desain

1. **Baca dulu, edit kemudian** — baris tampil seperti daftar bookmark, bukan seperti form.
2. **Progressive disclosure** — detail ikon hanya muncul saat diminta (dua tingkat: *Customize icon* → *More*).
3. **Satu aksi utama per baris** — `⋯` menampung semua aksi; tidak ada deretan tombol.
4. **Tanpa perubahan model data** — skema `iconConfig` di `settings-core.js` tetap; nol migrasi, nol risiko data.
5. **Aksi sering = 1 klik** — tambah, rename, pindah (drag), hapus. Tidak menambah klik ke alur utama.

---

## 3. Wireframe sebelum / sesudah

### Sebelum (per baris)

```
┌───────────────────────────────────────────────────────────────┐
│ [Nama............] [https://...............] [↑][↓] [×]       │
│ ┌ Source ──┐ ┌ Style ──┐ ┌ Size ─┐ ┌ Opacity ┐ ┌ Blur ┐      │
│ │ favicon ▾│ │ original│ │ 32    │ │ 100     │ │ 0    │      │
│ └──────────┘ └─────────┘ └───────┘ └─────────┘ └──────┘      │
│ ┌ Fit ─────┐ ┌ Fallback ┐ ┌ Preview ┐                        │
│ │ contain ▾│ │ globe ▾  │ │ [icon]  │                        │
│ └──────────┘ └──────────┘ └─────────┘                        │
│ [Choose local image (max 512 KB) .......................]     │
│ [Direct image URL ......................................]     │
└───────────────────────────────────────────────────────────────┘
```

### Sesudah — keadaan diam (default)

```
Shortcuts                    6 of 12        [+ Add]
───────────────────────────────────────────────────
⠿  ◉  GitHub        github.com              ⋯
⠿  ◉  Reddit        reddit.com              ⋯
⠿  ◉  ChatGPT       chatgpt.com             ⋯
⠿  ◉  FMHY          fmhy.net                ⋯
⠿  ◉  Vercel        vercel.com              ⋯
⠿  ◉  Muse          muse.ai                 ⋯
───────────────────────────────────────────────────
```

Tinggi baris ± 44px, tanpa border kartu per baris, hover/focus memunculkan `⠿` dan `⋯`.

### Sesudah — baris sedang diedit (klik nama / Enter)

```
⠿  ◉  [GitHub..............]  [https://github.com/......]  ⋯
        └ Customize icon ›                          Done ⏎
```

### Sesudah — panel ikon dibuka

```
        [ Auto favicon ] [ Image ] [ Not set ]        ← 3 chip, saling eksklusif
        Style:  ● Original  ○ Mono  ○ Tint              ← swatch, bukan select
        More ›                                          ← buka size/opacity/blur/fit/fallback
```

`More` terbuka:

```
        Size [32]  Opacity [100]  Blur [0]  Fit [contain▾]  Fallback [globe▾]
```

### Menu `⋯`

```
Customize icon
Move up        (⌥↑)
Move down      (⌥↓)
Remove shortcut
```

---

## 4. Struktur markup baru

Ganti isi `<div id="shortcut-editor" class="editor-list">` menjadi `<ol id="shortcut-editor" class="shortcut-list">`.
Satu baris = satu `<li class="shortcut-item">`:

```html
<li class="shortcut-item" data-editor-key="7" data-state="rest">
  <button class="drag-handle" aria-label="Reorder GitHub">⠿</button>
  <span class="item-icon" aria-hidden="true"><img …></span>
  <button class="item-read" aria-label="Edit GitHub">
     <span class="item-name">GitHub</span>
     <span class="item-host">github.com</span>
  </button>
  <button class="item-menu" aria-haspopup="menu" aria-expanded="false" aria-label="Actions for GitHub">⋯</button>

  <!-- hidden sampai edit mode -->
  <input class="editor-input item-name-input"  data-editor-control="name" hidden>
  <input class="editor-input item-url-input"   data-editor-control="url"  hidden>

  <!-- hidden sampai "Customize icon" -->
  <div class="item-customize" hidden>
     <div class="chip-row" role="radiogroup" aria-label="Icon source">
        <button data-editor-control="source" data-value="favicon" role="radio">Auto favicon</button>
        <button data-editor-control="source" data-value="url"     role="radio">Image</button>
        <button data-editor-control="source" data-value="local"   role="radio">Upload</button>
     </div>
     <div class="seg-row" role="radiogroup" aria-label="Icon style"> …mono / tint… </div>
     <button class="more-toggle" aria-expanded="false">More ›</button>
     <div class="more-fields" hidden> …size / opacity / blur / fit / fallback… </div>
     <!-- tetap di-render walau hidden, agar applyEditorTo() & validateEditor() tidak berubah -->
     <input data-editor-control="size" type="number" hidden>
     <input data-editor-control="opacity" type="number" hidden>
     <input data-editor-control="blur" type="number" hidden>
     <select data-editor-control="fit" hidden></select>
     <select data-editor-control="fallback" hidden></select>
     <input data-editor-control="file" type="file" hidden>
     <input data-editor-control="remote-url" type="url" hidden>
  </div>
  <button class="item-remove" data-editor-control="remove" hidden>Remove</button>
</li>
```

**Kunci arsitektur:** semua kontrol tetap ada di DOM (default `hidden`). Ini membuat `applyEditorTo()` (`app.js:598-634`) dan `validateEditor()` (`app.js:565-596`) **tidak perlu diubah**, dan focus restoration yang sudah ada tetap jalan — cukup panggil `revealRow(key)` sebelum `.focus()`.

---

## 5. State machine per baris

```
rest ──klik nama/Enter──▶ editing ──Esc/blur kosong──▶ rest
  │                          │
  │                          └─"Customize icon"──▶ customizing
  │                                                   │
  └──klik ⋯──────────────────────────────────────────┘
```

| State | Terlihat | Aksi |
| --- | --- | --- |
| `rest` | handle, ikon, nama, host, `⋯` | klik nama → `editing` |
| `editing` | 2 input + `Done` | Enter/`Done` → validasi + `rest`; Esc → `rest` |
| `customizing` | chip source, chip style, `More`, `Remove` | `More` → bidang lanjutan |
| menu terbuka | 4 item menu | pilih → aksi + tutup |

State disimpan **in-memory** di `const rowUi = new Map()` (key = `getEditorKey(item)`), tidak masuk storage, tidak masuk backup. Saat `renderEditor()` dipanggil ulang, state dibaca dari map → tidak ada baris yang tiba-tiba tertutup setelah reorder.

---

## 6. Detail komponen

### 6.1 Baris (rest)
- Tinggi `44px`, `display:grid; grid-template-columns:24px 32px 1fr auto; gap:10px; align-items:center`.
- Tanpa border per baris; pemisah hanya `border-bottom:1px solid rgba(210,230,255,.06)` atau tanpa garis sama sekali + gap 2px.
- Ikon `32px` dari `makeIconNode()` yang sudah ada (pakai ulang, jangan duplikasi logika favicon/fallback).
- `host` = `new URL(item.url).hostname` dengan `www.` dibuang; ini info yang jauh lebih berguna daripada URL penuh yang terpotong.
- `⠿` dan `⋯` awalnya `opacity:.45`; naik ke `1` saat `:hover`, `:focus-within`, atau `[data-state="editing"]`. Di layar sentuh (`@media (hover:none)`) selalu `opacity:1`, ukuran ≥ 40px.

### 6.2 Edit mode
- Input `name` (auto-select semua teks) dan input `url`.
- Simpan per-`change` seperti sekarang (`item.name = …` di `input` handler; `item.url` di `change`), jadi preview ikon live mengikuti URL baru — perilaku `app.js:318-330` dipertahankan.
- Validasi saat blur / Enter: `safeUrl()`; kalau gagal → `markInvalid(url, …)`, baris tetap `editing`, tidak menutup (perilaku sekarang sudah begitu).
- `Enter` di field nama pindah ke field URL, bukan langsung tutup.

### 6.3 Dua tingkat ikon
- **Tingkat 1 (chip sumber):** Auto favicon / Image / Upload. Memilih salah satu hanya menampilkan field yang relevan:
  - `Auto favicon` → tidak ada field tambahan (URL shortcut dipakai).
  - `Image` → satu input `remote-url`.
  - `Upload` → satu file input + nama file terpilih (bukan input URL).
- **Tingkat 2 (Style):** 3 tombol kecil dengan label teks, bukan `<select>`. Lebih cepat dipindai daripada dropdown.
- **Tingkat 3 (`More`):** size, opacity, blur, fit, fallback — 5 kontrol yang memang jarang disentuh.
- Preview dihapus; ikon baris sudah jadi preview.
- Gabungkan `remote-url` + `file` di bawah satu konsep "Image", sehingga 3 kontrol lama (source select, file, URL) menjadi 3 chip + 1 field kontekstual.

### 6.4 Reorder
- Drag & drop lewat `⠿` (`draggable="true"` + `dragstart/dragover/drop`, tanpa library). Indikator: garis 2px di atas/bawah baris target, bukan animasi geser.
- Keyboard: `⠿` fokus + `ArrowUp`/`ArrowDown` (dan `⌥↑`/`⌥↓` dari mana pun di baris). `aria-live` mengumumkan "GitHub moved to position 2 of 6".
- Tombol `↑↓` lama **dihapus dari tampilan** (tetap sebagai kontrol logis di menu `⋯`) → 2 tombol × 12 baris hilang.
- Setelah reorder, panggil `renderEditor({key, control})` yang sudah ada agar fokus tidak hilang.

### 6.5 Tambah / hapus
- `+ Add` tetap satu tombol di header, ditambah counter `6 of 12`. Saat penuh: tombol `disabled` + `title="Maximum 12 shortcuts"`.
- Baris baru langsung masuk `editing` dengan nama kosong dan fokus di field nama (perilaku sekarang dipertahankan).
- Hapus hanya di dalam `⋯` → satu kontrol destruktif per baris, tidak ada `×` merah yang menempel.
- Tanpa undo/snackbar: draft + `Cancel` sudah menjadi jaring pengaman, dan menambah toast justru menambah clutter.

### 6.6 Basics (Search engine / Clock / Labels)
Pindahkan keluar dari daftar shortcut, jadi **satu strip ringkas** di atas daftar:

```
Search [DuckDuckGo ▾]   Clock [24-hour ▾]   Labels [✓]      ← 1 baris, 40px
```

- Hapus ketiga `<p>` deskripsi (dipindah ke `title`/`aria-description`), ganti dengan label pendek di kiri kontrol.
- Kalau ingin lebih tegas: pindahkan ke tab ke-4 "General". **Rekomendasi: jangan** — menambah 1 tab menambah clutter navigasi untuk 3 kontrol; strip 1 baris sudah cukup.
- Ubah judul tab `Shortcuts & icons` → `Shortcuts`, dan hapus heading "Shortcut manager" + kalimat "Edit links and customize each icon individually." → diganti counter `6 of 12`.

---

## 7. Perubahan per file

| File | Perubahan | Ukuran risiko |
| --- | --- | --- |
| `index.html` (baris 52, 39-41) | Ganti blok `.settings-shortcuts` shortcut; pindahkan 3 `.setting-row` basics ke strip; tab label | Rendah |
| `style.css` | Hapus `~120` baris aturan editor lama (`.shortcut-editor-row`, `.icon-controls`, `.icon-field`, `.shortcut-order`, `.order-btn`, `.remove`, `.icon-preview`, `.editor-list`); tambah `~140` baris untuk `.shortcut-list`, `.shortcut-item`, `.item-*`, `.chip-row`, `.seg-row`, `.more-toggle`, `.drag-*` | Sedang (banyak aturan bertumpuk 4× di file — lihat catatan) |
| `app.js` `renderEditor()` | Ditulis ulang jadi `renderShortcutList()`; helper `createInput/createSelect/createField` disederhanakan; `createPreviewField` dihapus | Sedang |
| `app.js` event handler | Ganti handler `change` per kontrol jadi delegasi di `#shortcut-editor` (satu listener) — mengurangi ~9 listener/baris | Rendah |
| `app.js` `applyEditorTo()`, `validateEditor()` | **Tidak diubah**, kecuali `revealRow()` sebelum fokus field bermasalah | Rendah |
| `settings-core.js` | **Tidak diubah** — skema & normalisasi tetap | Nol |
| `tests/project.test.js` | Update assertion: `['favicon', 'Website favicon (automatic)']`, `Always expanded` → cek keberadaan `data-editor-control="source"` di DOM hidden, heading text, `move-up`/`move-down` string | Rendah |
| `tests/settings-core.test.js` | **Tidak berubah** | Nol |
| `README.md` / `README.txt` | Perbarui bagian "Configure" (alur baru) + changelog `1.2.0` | Rendah |

Catatan teknis: `style.css` sekarang punya **4 blok override berturut-turut** untuk kelas editor yang sama (`.shortcut-editor-row` didefinisikan 4×, `.icon-controls` 3×, `.settings-dashboard` 3×). Implementasi ini justru kesempatan membersihkannya: konsolidasi jadi satu blok per komponen, urutan: reset → layout → komponen → media query.

---

## 8. Aksesibilitas & input

- Semua baris: `<button>` asli, bukan `div` ber-`role`; `aria-expanded` di `⋯` dan `More`.
- Fokus terlihat: `outline:2px solid var(--accent)` + `outline-offset:2px` (sudah jadi pola di `style.css`).
- `⋯` menu: `role="menu"`, `Escape` menutup, panah atas/bawah berpindah item, fokus kembali ke pemicu.
- `⠿` keyboard: `ArrowUp/Down`, `Home/End`; `aria-label` menyebut nama shortcut; hasil reorder diumumkan lewat `aria-live="polite"` (satu elemen tersembunyi, bukan toast visual).
- Target sentuh ≥ 40×40px di `@media (hover:none)`; aksi tidak boleh bergantung pada hover saja.
- `prefers-reduced-motion`: drag indicator tanpa transisi.
- Warna kontras: label host pakai `rgba(229,238,255,.62)` (≥ 4.5:1 di atas `#0b172a`).

---

## 9. Risiko & mitigasi

| Risiko | Mitigasi |
| --- | --- |
| Kontrol `hidden` tidak ikut tervalidasi | Semua input tetap dirender; `validateEditor()` membaca DOM apa adanya (tidak ada `hidden` check) — sudah aman |
| Fokus hilang setelah re-render | Pertahankan pola `renderEditor({key, control})`; tambahkan `revealRow(key)` sebelum `.focus()` |
| Nilai tidak sengaja hilang karena baris ditutup | Nilai disimpan per `change` ke `draftSettings` (seperti sekarang); menutup baris tidak me-render ulang data |
| Drag & drop di dalam `<dialog>` | Uji di Chromium; fallback keyboard sudah ada sehingga fitur tidak pernah "mati total" |
| File upload besar / gagal baca | Logika `FileReader` + `MAX_ICON_BYTES` + `beginPendingRead()/finishPendingRead()` tidak disentuh |
| Perilaku lintas tab | `saveConflictSeen` / `externalConflict` tidak disentuh |
| Tes string-matching lama gagal | Update 4 assertion (lihat tabel) atau ubah ke assertion struktural |

---

## 10. Rencana eksekusi bertahap

**Fase 1 — Kerangka (tanpa mengubah logika)**
1. Ganti markup `#shortcut-editor` + strip basics di `index.html`.
2. `renderShortcutList()` yang meniru semua kontrol lama, tapi `hidden`.
3. `applyEditorTo()`/`validateEditor()` dibiarkan; jalankan kedua test suite.

**Fase 2 — Interaksi**
4. `rowUi` map + edit mode + dua tingkat ikon + menu `⋯`.
5. Drag reorder + keyboard reorder + `aria-live`.
6. `revealRow()` pada error validasi.
7. Hapus handler per-kontrol, ganti delegasi.

**Fase 3 — Poles**
8. Konsolidasi `style.css`, hapus aturan mati.
9. Responsif (≤640px: nama+host tetap 1 baris; panel ikon jadi 2 kolom).
10. Update README/changelog ke `1.2.0`.

**Definisi selesai**
- Shortcuts tab dengan 6 shortcut: tinggi panel < 420px, ≤ 12 kontrol terlihat (sebelumnya ± 90).
- Tanpa klik tambahan untuk: tambah, rename, reorder, hapus, ganti nama/URL.
- Maksimal 2 klik untuk mengubah style/size ikon.
- `node tests/settings-core.test.js` dan `node tests/project.test.js` hijau.
- Uji manual: keyboard-only penuh (Tab/Enter/Esc/Arrow), 320px, 390px, 768px, 1440px, serta reload + Cancel + Save.

---

## 11. Yang sengaja tidak dilakukan

- Tidak mengubah skema `settings-core.js` atau format backup → tidak ada migrasi.
- Tidak memindahkan shortcut settings ke halaman terpisah atau tab ke-4.
- Tidak menambah undo/toast/fitur baru — targetnya mengurangi, bukan menambah.
- Tidak menyentuh Appearance/Wallpaper di fase ini (pola yang sama bisa diterapkan nanti kalau perlu: 5 slider glass → 1 grup "Glass" yang bisa dilipat).


---

## 12. Hasil implementasi (terukur)

| Metrik (6 shortcut, jendela 1280×900) | Sebelum | Sesudah |
| --- | --- | --- |
| Tinggi panel Shortcuts | **2873 px** | **420 px** |
| Kontrol terlihat (total) | **84** | **18** |
| Kontrol terlihat per baris | **14** | **3** |
| Tinggi satu baris | **412 px** | **47 px** |
| Tombol aksi permanen per baris | 3 (`↑` `↓` `×`) | 0 (di dalam menu `⋯`) |

Diukur dengan Chromium headless pada salinan `HEAD` vs versi 1.2.0, memakai harness yang sama.

Perilaku yang sudah diverifikasi di browser sungguhan (bukan hanya unit test):

- Buka Settings → 6 baris, semua `data-mode="rest"`, panel ikon tersembunyi, `6 of 12`.
- Klik nama → mode `editing`, fokus di input nama, teks terseleksi; `Done`/Enter → kembali `rest` dan fokus kembali ke baris.
- Menu `⋯` → 4 item, fokus pindah ke item pertama, `Escape` menutup dan fokus kembali ke pemicu, klik di luar menutup.
- `Customize icon` → chip source/style tampil, field URL hanya muncul untuk `Image`, field upload hanya untuk `Upload`, select tersembunyi tetap sinkron.
- `More options` → 5 field (Size/Opacity/Blur/Fit/Fallback), tanpa teks dropdown terpotong.
- Reorder via `↑`/`↓` pada handle **dan** drag-and-drop: urutan berubah, fokus tetap di handle.
- Hapus dari menu: jumlah turun, counter ikut, fokus pindah ke baris berikutnya.
- URL tidak valid → Save menampilkan error, membuka baris & field yang salah, dan menandai baris merah.
- `Cancel` → halaman new tab kembali utuh (6 shortcut).

Catatan teknis:

- Skema penyimpanan tidak berubah; backup lama tetap valid.
- 45 blok CSS mati dari editor lama dihapus (`.shortcut-editor-row`, `.icon-controls`, `.icon-field`, `.icon-preview`, `.shortcut-order`, `.order-btn`, `.editor-list`, `.editor-item`), sehingga file lebih pendek ~5 KB.
- `tests/project.test.js` ditambah 1 test kontrak baru dan 2 assertion lama diperbarui; `tests/settings-core.test.js` tidak berubah.
