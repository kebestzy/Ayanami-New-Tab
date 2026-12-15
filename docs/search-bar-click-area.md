# Rancangan: Search bar menerima klik di seluruh area

Status: **sudah dieksekusi dan diverifikasi** (menunggu commit). Hasil terukur di bagian 10.
Catatan: tidak ada tool subagent di sesi ini, jadi analisis dan rancangan dikerjakan langsung.

---

## 1. Masalah yang dilaporkan

Setelah kursor keluar dari search bar (mis. habis klik shortcut atau area kosong), mengklik **tepi atas atau tepi bawah** search bar tidak memunculkan caret. Harus klik tepat di garis teks.

## 2. Pengukuran (Chromium, 1200×800, stage 450px)

| Area | Ukuran |
| --- | --- |
| Search bar (`form#search-form.search`) | 450 × 56 px |
| `input#query` | 335 × **21** px, posisi x=55, y=18 |
| Zona mati atas | **18 px** |
| Zona mati bawah | **18 px** |
| Zona mati kiri (ikon + padding) | **55 px** |
| Zona mati kanan (padding + gap) | **60 px** |
| Porsi tinggi bar yang bisa diklik | **38 %** |

Hasil probe `elementFromPoint`:

| Titik | Elemen yang kena |
| --- | --- |
| tepi atas (tengah bar) | `form#search-form` |
| tepi bawah | `form#search-form` |
| ikon kaca pembesar | `svg.search-symbol` |
| gap sebelum tombol | `form#search-form` |

Dan setelah input di-`blur()`, `pointerdown` di tepi atas maupun di ikon **tidak** mengembalikan fokus (`activeElement` tetap `BODY`). Bug terkonfirmasi, bukan persepsi.

## 3. Akar teknis

`style.css` (baris 2, aturan `.search`):

```css
.search{ height:56px; display:flex; align-items:center; padding:0 15px 0 22px; ... }
.search input{ width:100%; border:0; background:transparent; ... }
```

- `input` tidak punya `height`, jadi tingginya hanya setinggi line box (±21px) dan di-center oleh `align-items:center` → sisa 18px atas + 18px bawah bukan bagian dari input.
- `form` bukan `<label>` dan tidak punya handler klik, jadi klik di area form tidak mem-forward fokus.
- Ikon (`svg.search-symbol`) tidak `pointer-events:none`, jadi ikut menelan klik.
- Padding kiri 22px + ikon 20px + gap 12px = 55px area mati di kiri; padding kanan 15px + gap 12px + sisa = 60px di kanan.

## 4. Opsi yang dipertimbangkan

| Opsi | Cakupan | Caret native | Risiko | Putusan |
| --- | --- | --- | --- | --- |
| **A. CSS saja** — `input{height:100%}` | Menutup tepi atas/bawah di kolom teks (335px) | Ya | Zona kiri/kanan tetap mati | Sebagian |
| **B. JS saja** — handler `pointerdown` di form | 100% area | Tidak (caret selalu ke akhir) | Klik di tepi bar melompatkan caret | Sebagian |
| **C. A + B (hibrida)** | 100% area | Ya di area teks, akhir teks di area dekoratif | Sangat kecil | **Dipilih** |
| D. Bungkus dengan `<label for="query">` | 100% | Ya | Klik tombol submit memicu aktivasi ganda (label + tombol), perilaku tidak konsisten | Ditolak |
| E. Overlay transparan di atas bar | 100% | Tidak | Menutupi tombol submit dan memblokir seleksi teks | Ditolak |

**Rekomendasi: C.** CSS memperluas area klik native (agar caret jatuh di posisi yang diklik), JS menutup sisa area dekoratif (ikon, padding, gap, border) tanpa mengganggu tombol submit.

## 5. Rancangan implementasi

### 5.1 CSS (`style.css`, blok `.search`)

```css
.search{ cursor:text; }              /* seluruh bar terasa seperti kolom teks */
.search input{ height:100%; }        /* 21px -> ~53px: tepi atas/bawah jadi bagian input */
.search-submit{ cursor:pointer; }    /* tombol tetap pointer, bukan text */
```

Efek: input mengisi tinggi bar, teks tetap ter-center otomatis oleh input, ikon tetap center karena `align-items:center` pada flex. `height:100%` menghasilkan ±53px (56px dikurangi border 1.5px di atas/bawah, `box-sizing:border-box`).

### 5.2 JS (`app.js`, dekat handler `#search-form` di baris ~1168)

```js
const searchForm = $('#search-form');
const searchInput = $('#query');

searchForm.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;                       // hanya klik kiri
  if (event.target.closest('.search-submit')) return;   // tombol submit tetap tombol
  if (event.target === searchInput) return;             // biarkan caret native
  if (document.activeElement === searchInput) return;   // jangan ganggu caret/seleksi
  searchInput.focus({ preventScroll: true });
  const end = searchInput.value.length;
  searchInput.setSelectionRange(end, end);
});
```

Alasan memakai `pointerdown`, bukan `click`: fokus muncul seketika (tidak menunggu `pointerup`), dan tetap bekerja untuk mouse, trackpad, dan sentuh. Tidak memakai `preventDefault()` agar drag-seleksi yang dimulai dari dalam input tidak terganggu.

### 5.3 Matriks perilaku

| Yang diklik | Hasil |
| --- | --- |
| Badan input (termasuk tepi atas/bawah setelah CSS) | Caret native di posisi klik |
| Ikon kaca pembesar / padding kiri / gap | Fokus, caret di akhir teks |
| Padding kanan / border bar | Fokus, caret di akhir teks |
| Tombol submit | Tidak mengubah fokus, tetap submit |
| Ikon saat input **sudah** fokus | Tidak ada perubahan (caret & seleksi dipertahankan) |
| Klik kanan / tengah | Diabaikan |
| Klik saat ada teks terseleksi (dimulai dari dalam input) | Tidak terganggu (target = input, handler return) |

## 6. Aksesibilitas & edge case

- Tidak ada perubahan ARIA: ikon sudah `aria-hidden="true"`, label `sr-only` untuk `#query` tetap.
- Fokus keyboard (Tab) tidak berubah; tidak ada elemen baru yang masuk urutan tab (form tetap tidak focusable).
- `focus({ preventScroll:true })` mencegah halaman melompat saat bar diklik.
- `:focus-within` yang sudah ada langsung memberi umpan balik visual di seluruh bar.
- `autofocus` tetap: saat new tab dibuka, input sudah siap; handler ini menyelamatkan fokus setelah blur.
- Tidak menyentuh `chrome.storage`, `settings-core.js`, atau validasi apa pun.

## 7. Verifikasi (dijalankan setelah implementasi)

Harness Chromium headless, halaman di-`blur()` dulu:

1. `pointerdown` di `(bar.centerX, bar.top + 3)` → `activeElement === #query`.
2. `pointerdown` di tengah `svg.search-symbol` → fokus.
3. `pointerdown` di `(button.left - 8, bar.centerY)` → fokus.
4. `pointerdown` di `.search-submit` → fokus **tidak** berpindah, submit tetap jalan.
5. Input fokus, `setSelectionRange(2,2)`, klik ikon → seleksi tetap di 2 (tidak pindah ke akhir).
6. `input` rect height ≈ form content height; dead zone atas/bawah = 0.
7. Regresi: Enter mengirim pencarian, Escape/klik shortcut tetap blur, panel Settings tidak terpengaruh.
8. `node tests/settings-core.test.js` dan `node tests/project.test.js` tetap hijau.
9. Tambah 1 tes statis: handler `pointerdown` ada dengan guard `.search-submit`, dan CSS `.search input{...height:100%}`.

**Kriteria selesai:** dari 38% area klik menjadi 100% area bar (kecuali tombol submit), tanpa mengubah perilaku submit, seleksi teks, atau urutan fokus keyboard.

## 8. Dampak & estimasi

| Item | Nilai |
| --- | --- |
| File tersentuh | `style.css` (3 baris), `app.js` (~10 baris), `tests/project.test.js` (+1 tes) |
| Perubahan skema/storage | Tidak ada |
| Risiko regresi | Rendah (satu listener, tanpa `preventDefault`) |
| Estimasi | ±30 menit termasuk verifikasi browser |
| Rollback | Revert satu commit |

## 9. Yang sengaja tidak dilakukan

- Tidak mengubah markup search bar (tetap `form > svg + input + button`).
- Tidak menambahkan overlay, label pembungkus, atau tombol semu.
- Tidak mengubah perilaku Enter, engine pencarian, atau tombol submit.
- Tidak menyentuh area Settings/new tab lain.


---

## 10. Hasil implementasi

Perubahan:

- `style.css` — `.search{cursor:text}`, `.search input{height:100%}`, `.search-submit{cursor:pointer}`.
- `app.js` — listener `pointerdown` pada `#search-form` dengan guard tombol submit, target input, dan input yang sudah fokus.
- `tests/project.test.js` — tes statis baru "the whole search bar focuses the input on click" (25 tes lulus).

Diukur ulang di Chromium 1200×800:

| Metrik | Sebelum | Sesudah |
| --- | --- | --- |
| Tinggi `input#query` | 21 px | **54 px** |
| Porsi tinggi bar yang bisa diklik | 38 % | **96 %** |
| Zona mati atas / bawah | 18 / 18 px | **1 / 1 px** (border) |
| `elementFromPoint` di tepi atas & bawah | `form` | **`#query`** (caret native) |
| Klik ikon / gap / padding | tidak fokus | **fokus, caret di akhir** |
| Klik tombol submit | — | fokus tidak berpindah, submit tetap jalan |
| Klik ikon saat sudah fokus | — | caret/seleksi tidak berubah |
| Cursor bar & ikon | default | `text` (tombol tetap `pointer`) |

Verifikasi visual: halaman new tab di screenshot ulang — posisi, border, ikon, dan caret identik dengan sebelumnya (input transparan, jadi tinggi baru tidak terlihat).

Catatan: 1px sisa di atas/bawah adalah border 1.5px milik bar; klik di situ tetap difokuskan oleh handler `pointerdown`.
