# Spec: sakelar-email-tagihan v1 - Superuser menyalakan dan mematikan Email Tagihan dari layar

| Keterangan | Nilai |
|---|---|
| Item spesifikasi | [#355](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/355) |
| Run | `sakelar-email-v1` |
| Peta eksekusi | [#358](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/358) |
| Tiket | [#356](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/356), [#357](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/357), [#359](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/359), [#361](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/361), [#362](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/362) |
| Disalin pada | 2026-12-14, ke `feat/sakelar-email-v1` |

Salinan titik waktu dari item spesifikasi di atas. Isi di bawah garis adalah badan spesifikasi apa adanya. Run yang menjalankan spesifikasi ini akan membuat sebagian klaim di bawah menjadi usang; item di tracker adalah sumber kebenaran, dan salinan ini dibaca sebagai catatan sejarah.

---

As of 2026-12-14: written against main @ e72ce0acc649; revised against feat/sakelar-email-v1 @ abe5596.

## Revisi 2026-12-14

Revisi ini ditulis sesudah run `sakelar-email-v1` ditutup di PR #360, dan sebelum PR itu di-merge. Pemilik memutuskan ulang Q8 ke opsi (b): Pengaturan Komplek disimpan sebagai baris key-value, satu baris per pengaturan, dengan nilai yang bisa bertipe selain boolean. Di sesi grilling awal, jawaban pertama pemilik untuk Q8 adalah (b). Sesudah saran, jawaban itu berubah ke (a) "tapi bisa menampung nilai non-boolean juga", dan revisi ini mengembalikannya ke (b). Keputusan Q10 sampai Q21 diambil dalam sesi grilling revisi 2026-12-14 bersama pemilik.

Bentuk yang diganti, sebagaimana dikirim #356 dan #357 ke `feat/sakelar-email-v1`:

- Tabel satu baris dengan `check (id = 1)` dan satu kolom bertipe per pengaturan. Pengaturan baru berarti kolom baru.
- Tipe `ComplexSettings` berbentuk jamak, dengan pengecualian yang dicatat di glossary.
- Fungsi baca dan ubah khusus Email Tagihan, tanpa API umum.
- Reset Data Contoh mengembalikan setiap kolom ke default-nya secara reflektif.

Yang tidak berubah: layar, dialog, named action, teks layar, permission, format Audit Log, perilaku job, dan langkah pemilik. Bagian-bagian di bawah sudah ditulis ulang untuk bentuk baru. Klaim catatan penyerahan yang diganti revisi ini ditandai **[Diganti oleh revisi 2026-12-14]**, dan tidak ada yang dihapus.

Tiket revisi: #361, Gelombang 4 di peta #358.

## Delivery notes

Ditulis saat run `sakelar-email-v1` (peta #358) ditutup, 2026-12-14. Spec ini dikirim lewat branch integrasi `feat/sakelar-email-v1`:

- #356, merge `d5e13af`: Pengaturan Komplek, migrasi `0014_complex_settings`, job membaca Email Tagihan dari basis data, env var dihapus, status di `/admin/jobs`, glossary. **[Diganti oleh revisi 2026-12-14: bentuk satu baris, tipe `ComplexSettings`, dan migrasi `0014_complex_settings` versi ini ditulis ulang menjadi key-value.]**
- #357, merge `23d2eab`: dialog konfirmasi, named action `setInvoiceIssuedEmail`, Audit Log `complex_setting_changed`, keterangan "Terakhir diubah". **[Diganti oleh revisi 2026-12-14: fungsi ubah khusus Email Tagihan diganti API generik bertipe lewat registry. Named action, dialog, dan format Audit Log tetap.]**
- #359, merge `9278b3e`: tiga temuan review penutupan dikerjakan atas keputusan pemilik. Docblock `tests/unit/seed-dev.test.ts` dihapus utuh, konstanta form ada di `src/lib/invoice-issued-email-form.ts`, dan dialog berganti nama menjadi `src/lib/components/dues/InvoiceEmailDialog.svelte`. Nama berkas `invoice-email-dialog.svelte` yang disebut di bawah sudah usang.
- #361, merge `710f170` (revisi 2026-12-14, Gelombang 4): Pengaturan Komplek menjadi `complex_settings (key text primary key, value jsonb not null)`, migrasi `0014_complex_settings` ditulis ulang di tempat, registry bertipe di `src/lib/server/services/complex-settings/registry.ts` (kunci `INVOICE_ISSUED_EMAIL_SETTING_KEY` = `invoice_issued_email_enabled`), API generik `readComplexSetting`, `getComplexSetting`, `setComplexSetting`, dan `getComplexSettingLastChange` di `src/lib/server/services/complex-settings/index.ts`, helper test bersama, ADR `docs/adr/0002-pengaturan-komplek-key-value.md`, dan baris kunci permanen di `CLAUDE.md`. Layar, dialog, `messages`, dan `tests/e2e/admin-jobs.spec.ts` tidak berubah; e2e itu lulus apa adanya. Basis data dev di-reset sebelum walk.
- #362, merge `0a53ec1` (Gelombang 5, temuan review penutupan Gelombang 4): docblock `clearDirectoryContents` dan komentar journal harness dikembalikan, reset Data Contoh memanggil `resetComplexSettingsToDefaults` di `src/lib/server/services/complex-settings/index.ts`, dan literal berulang di test menjadi konstanta. Perilaku tidak berubah.

Klaim di bawah yang dibalik run ini ditandai **[Dibalik oleh run sakelar-email-v1]**. Tidak ada yang dihapus. Langkah peralihan production di *Further notes* tetap milik pemilik.

## Problem statement

Per 2026-12-14, job terjadwal `issue-invoices` menerbitkan Tagihan setiap tanggal 1 (WIB). Sesudah setiap Tagihan ter-commit, job itu mengantrekan email pemberitahuan bahwa Tagihan sudah terbit (`invoice-issued`) ke Penanggung Jawab Unit. Sejak #352 (PR #353), email itu hanya bisa dimatikan lewat env var `INVOICE_ISSUED_EMAIL_ENABLED` di server production. **[Dibalik oleh run sakelar-email-v1: env var dihapus (#356); Superuser mengubahnya di `/admin/jobs` (#357).]** Akibatnya:

- Mematikan atau menyalakan email butuh ssh ke server, mengubah `.env`, lalu membuat ulang container `app`. Hanya pemilik yang bisa melakukannya. Kalau container dijalankan ulang dengan perintah yang salah, nilai baru tidak terbaca, dan tidak ada yang memberi tahu.
- Perubahannya tidak tercatat di Audit Log, jadi tidak ada jejak siapa yang mematikan email dan kapan. **[Dibalik oleh run sakelar-email-v1: setiap perubahan dicatat sebagai `complex_setting_changed` (#357).]**
- **[Dibalik oleh run sakelar-email-v1: `/admin/jobs` menampilkan "Email Tagihan: Menyala/Mati" (#356).]** Tidak ada layar yang menunjukkan bahwa email sedang mati. Tandanya hanya baris peringatan di log container, dan baris itu baru muncul sesudah run.
- Per 2026-12-14, production mematikan email itu lewat env var.

Konsep ini juga belum punya nama di glossary. **[Dibalik oleh run sakelar-email-v1: `CONTEXT.md` memuat Email Tagihan dan Pengaturan Komplek (#356).]** Permintaan awal menyebutnya "email reminder Tagihan bulanan", padahal email ini memberi tahu bahwa Tagihan sudah terbit, bukan mengingatkan. Per 2026-12-14 aplikasi tidak mengirim email pengingat atau jatuh tempo apa pun.

## Solution

Superuser melihat status Email Tagihan, Menyala atau Mati, di layar Pekerjaan terjadwal, pada bagian job penerbitan Tagihan. Status itu dibalik dengan satu tombol, dan dialog konfirmasi menjelaskan akibatnya lebih dulu. Perubahan berlaku pada run berikutnya, termasuk "Jalankan sekarang", tanpa deploy dan tanpa akses server. Setiap perubahan tercatat di Audit Log, dan layar menampilkan siapa yang terakhir mengubahnya dan kapan.

Env var dihapus, sehingga layar ini menjadi satu-satunya tempat mengatur email tersebut. Nilainya disimpan di tabel baru Pengaturan Komplek sebagai satu baris per pengaturan: sebuah kunci dan sebuah nilai. Nilai itu bisa boolean, angka, atau teks, sehingga pengaturan lain kelak ditambahkan sebagai baris baru, bukan kolom baru.

## Goals and non-goals

**Goals**

- Tabel Pengaturan Komplek berbentuk key-value, satu baris per pengaturan. Satu migrasi aditif membuat tabel sekaligus baris Email Tagihan, dengan nilai menyala.
- Registry pengaturan di kode memegang tipe dan default setiap kunci.
- Satu set fungsi generik yang bertipe lewat registry: baca, ubah, dan baca perubahan terakhir. Hanya Superuser yang boleh membacanya lewat layar dan mengubahnya. Perubahan mengunci baris pengaturannya, mencatat Audit Log kalau nilainya berubah, dan tidak mengubah apa pun kalau nilainya sama.
- Job penerbitan membaca nilai itu dari basis data pada setiap run.
- Layar Pekerjaan terjadwal menampilkan status, tombol, dialog konfirmasi untuk kedua arah, pesan status, dan keterangan "terakhir diubah", dalam bahasa id dan en.
- Env var `INVOICE_ISSUED_EMAIL_ENABLED` dihapus dari kode, contoh env, CI, wizard setup env, dan runbook deploy. Bagian kill switch di runbook ditulis ulang untuk switch di layar.
- Glossary mendapat entri Email Tagihan dan Pengaturan Komplek, dan definisi Superuser diperluas.
- Sebuah ADR mencatat keputusan key-value, dan aturan agen repo mencatat bahwa kunci pengaturan bersifat permanen.

**Non-goals**

- Switch untuk jenis email lain.
- Jumlah email yang dilewati di layar Pekerjaan terjadwal. Fitur itu butuh kolom hasil di riwayat run, dan tetap menjadi tiket tersendiri seperti dicatat PR #353.
- Perubahan pada layar pemberitahuan Warga atau tautan berhenti berlangganan. Langganan `invoice-issued` tetap wajib.
- Membatalkan email `invoice-issued` yang sudah ada di antrean saat switch dimatikan.
- Mengirim email untuk Periode yang terbit selama switch mati, sesudah switch dinyalakan lagi.
- Akses untuk Admin. Layar Pekerjaan terjadwal tetap khusus Superuser.
- Check tipe per kunci di basis data. Tipe dijaga kode (Q12).
- Merapikan temuan judgement review penutupan yang tidak tersentuh revisi (Q20).

## User stories

1. Sebagai Superuser, saya ingin melihat di layar Pekerjaan terjadwal apakah Email Tagihan sedang menyala atau mati, supaya saya tahu apa yang akan terjadi pada penerbitan tanggal 1 berikutnya tanpa membuka log server.
2. Sebagai Superuser, saya ingin mematikan Email Tagihan dari layar, supaya Tagihan tetap terbit tetapi Penanggung Jawab tidak menerima email, tanpa ssh dan tanpa membuat ulang container.
3. Sebagai Superuser, saya ingin menyalakan Email Tagihan lagi dari layar, supaya email kembali dikirim mulai penerbitan berikutnya.
4. Sebagai Superuser, saya ingin dialog konfirmasi yang menjelaskan akibat perubahan sebelum switch berubah, di kedua arah, supaya klik yang tidak disengaja tidak mengubah apa pun.
5. Sebagai Superuser yang membatalkan dialog, saya ingin tidak ada yang berubah dan tidak ada entri Audit Log yang tertulis.
6. Sebagai Superuser, saya ingin melihat siapa yang terakhir mengubah switch dan kapan (WIB), supaya keputusan itu bisa ditelusuri.
7. Sebagai pemilik, saya ingin setiap perubahan tercatat di Audit Log dengan nilai sebelum dan sesudahnya.
8. Sebagai Superuser yang menekan tombol bersamaan dengan Superuser lain, saya ingin hasil akhirnya sama dengan state yang kami pilih, dan Audit Log hanya mencatat perubahan yang benar-benar terjadi.
9. Sebagai Admin atau Warga, saya tidak bisa membaca atau mengubah switch ini.
10. Sebagai Penanggung Jawab, saya ingin Tagihan tetap terbit di aplikasi saat email mati, supaya hanya emailnya yang tidak datang.
11. Sebagai pemilik, saya ingin "Jalankan sekarang" mengikuti switch yang sama dengan run terjadwal.
12. Sebagai pemilik yang membaca log container, saya ingin baris peringatan run menyebut bahwa email dimatikan lewat Pengaturan Komplek, bukan lewat env var yang sudah tidak ada.
13. Sebagai pemilik yang melakukan deploy, saya ingin runbook deploy menjelaskan switch di layar dan langkah peralihan dari env var.
14. Sebagai developer, saya ingin glossary menamai Email Tagihan dan Pengaturan Komplek, supaya nama tabel, tipe, pesan, dan teks layar mengikutinya.
15. Sebagai developer yang kelak menambah pengaturan lain, boolean atau bukan, saya ingin cukup menambah satu entri registry dan satu migrasi yang meng-insert barisnya, tanpa mengubah bentuk tabel.
16. Sebagai developer, saya ingin nilai tersimpan yang tipenya tidak cocok dengan registry gagal dengan pesan yang menyebut kunci dan nilainya, bukan terbaca diam-diam sebagai nilai lain.
17. Sebagai developer atau agen berikutnya, saya ingin aturan bahwa kunci pengaturan bersifat permanen tercatat di ADR dan di aturan agen repo, karena kode tidak berkomentar.

## Implementation decisions

- **Pengaturan Komplek berbentuk key-value, satu baris per pengaturan** (Q8 diputuskan ulang ke (b), Q10). Bentuknya:

  ```
  complex_settings
    key    text primary key
    value  jsonb not null
  ```

  - `value` menyimpan nilai JSON mentah (`true`, `150000`, `"teks"`), tidak dibungkus objek.
  - Basis data hanya menjaga kunci yang unik dan nilai yang tidak kosong. Tidak ada check tipe per kunci (Q12).
  - Nama tipenya `ComplexSetting`, berbentuk tunggal, karena satu baris adalah satu pengaturan (Q15). Pengecualian jamak di glossary dihapus.
- **Baris setiap pengaturan dibuat oleh migrasi yang memperkenalkannya**, dengan nilai default-nya (Q11).
  - Tabel selalu memuat satu baris untuk setiap pengaturan yang dikenal kode. Pembacaan selalu menemukan barisnya, dan penulisan selalu punya baris untuk dikunci, tanpa race pada penulisan pertama.
  - Baris yang hilang berarti invarian rusak, dan pembacaannya gagal dengan pesan yang menyebut kuncinya.
  - Baris itu satu-satunya data yang ditulis migrasi. Ia konfigurasi, bukan data domain.
- **Registry pengaturan di kode memegang tipe dan default setiap kunci** (Q12).
  - Pembacaan mem-parse nilai jsonb menurut tipe kuncinya. Nilai yang tidak cocok gagal dengan error yang menyebut kunci dan nilainya.
  - Penulisan hanya menerima nilai bertipe kunci itu.
  - Default di registry dipakai reset Data Contoh. Sebuah test memastikan baris hasil migrasi sama dengan default di registry.
- **Kunci** (Q13). Kunci ditulis snake_case bahasa Inggris dan bersifat permanen, seperti nama job: tidak pernah diganti nama, dan tidak dipakai ulang untuk arti atau tipe lain. Kunci Email Tagihan adalah `invoice_issued_email_enabled`, bertipe boolean, dengan default menyala.
- **Pengaturan baru** berarti satu entri registry ditambah satu migrasi yang meng-insert barisnya dengan default. Bentuk tabel tidak berubah.
- **Tidak ada kolom "diubah oleh" atau "diubah pada"** (Q4). Siapa dan kapan dibaca dari entri Audit Log terbaru yang menargetkan kunci pengaturan itu.
- **API generik yang bertipe lewat registry** (Q14). Ini menggantikan keputusan awal bahwa setiap pengaturan punya fungsi bertipe sendiri. Keputusan awal itu dibuat untuk mencegah perubahan kolom yang tidak bertipe, dan registry bertipe menghilangkan risiko itu. Fungsinya:
  - membaca nilai tanpa pemeriksaan permission, untuk job;
  - membaca nilai atas nama seorang aktor, dengan permission Pengaturan Komplek;
  - mengubah ke nilai tertentu atas nama seorang aktor;
  - membaca perubahan terakhir atas nama seorang aktor.

  Semua fungsi menerima kunci, dan tipe nilainya ditentukan registry. Tidak ada fungsi publik khusus Email Tagihan. Layar tetap punya named action, form, dan dialog Email Tagihan sendiri.
- **Otorisasi lewat permission untuk mengelola Pengaturan Komplek, khusus Superuser** (Q3). Permission ini terpisah dari permission pekerjaan terjadwal, karena pengaturan berikutnya belum tentu terkait job. Penolakan menjadi 403, mengikuti pola `requirePermission` yang sudah ada.
- **Perubahan bersifat idempoten** (Q8, Q14).
  - Form mengirim state tujuan, bukan perintah "balik".
  - Dalam satu transaksi, penulis mengunci baris pengaturan itu (`for update`), lalu membandingkan nilainya.
  - Kalau nilainya sama, tidak ada yang ditulis, tidak ada entri Audit Log, dan layar melaporkan bahwa Email Tagihan memang sudah menyala atau sudah mati.
  - Kalau berbeda, nilainya diperbarui dan satu entri Audit Log dicatat dengan nilai sebelum dan sesudah.
- **Audit Log** (Q4, Q13). Formatnya tidak berubah: aksi `complex_setting_changed`, target berupa kunci pengaturan, serta nilai sebelum dan sesudah dalam bentuk `{value: …}`.
- **Job penerbitan** (Q5).
  - Nilai dibaca dari basis data pada setiap run, termasuk "Jalankan sekarang".
  - Pemeriksaan tetap terjadi saat antre, sesudah Tagihan ter-commit, persis seperti #353.
  - Penerbitan Tagihan, Pembebasan, Saldo Titipan, dan ringkasan run tidak berubah.
  - Alasan lewati `email-switched-off` tetap dipakai. Teks baris peringatan di log menyebut Pengaturan Komplek.
- **Env var dihapus total** (Q2): pembacanya, contoh env dev dan production, CI, dan wizard setup env. Entri wizard harus dihapus bersama key-nya, karena wizard berhenti pada key yang tidak dikenalnya. Bagian kill switch di runbook deploy ditulis ulang untuk switch di layar, dan mencatat langkah peralihan di *Further notes*. Kalimat runbook yang menyebut tabel satu baris diganti untuk bentuk key-value.
- **Layar** (Q3, Q6, Q7). Di bagian job penerbitan Tagihan pada layar Pekerjaan terjadwal ada:
  - Baris "Email Tagihan: Menyala" atau "Email Tagihan: Mati".
  - Keterangan "Terakhir diubah oleh <nama> pada <tanggal dan jam> WIB", atau keterangan bahwa switch belum pernah diubah.
  - Satu tombol, Matikan atau Nyalakan, yang membuka dialog konfirmasi.

  Dialognya:
  - Memakai native `<dialog>` yang dibuka dengan `showModal()`, mengikuti pola dialog konfirmasi yang sudah ada di repo.
  - Tidak punya kolom alasan. Tombolnya Batal dan Matikan atau Nyalakan.
  - Form-nya mengirim ke named action.
  - Hasilnya tampil sebagai pesan status, seperti "Jalankan sekarang".

  Teks dialog berbeda menurut arah:
  - Mematikan: "Tagihan tetap terbit setiap tanggal 1, tetapi Penanggung Jawab tidak menerima email. Bulan yang terlewat tidak dikirim ulang."
  - Menyalakan: "Email dikirim lagi mulai penerbitan Tagihan berikutnya. Bulan yang sudah terbit tidak dikirim."
- **Teks layar** lewat Paraglide. Katalog id dan en simetris, dan tidak ada em dash.
- **Reset Data Contoh** mengembalikan setiap kunci di registry ke default-nya. Tabel ini tidak dikosongkan oleh reset, karena barisnya dibuat migrasi.
- **Migrasi `0014_complex_settings` ditulis ulang di tempat** (Q16).
  - Per 2026-12-14 migrasi itu belum pernah jalan di production. `main` berhenti di `0013`, dan tidak ada image production yang dibangun dari commit yang memuat `0014`.
  - `main` akan menerima satu migrasi yang langsung berbentuk key-value.
  - Drizzle hanya membandingkan waktu migrasi, bukan isinya. Akibatnya basis data yang sudah menjalankan versi lama akan melewati versi baru diam-diam, dan basis data dev di mesin ini sudah menjalankannya. Orchestrator me-reset basis data dev sebelum walk.
- **Glossary** (Q9, Q15) ditulis di tiket revisi, sebelum kode memakai namanya:
  - **Email Tagihan** tidak berubah.
  - **Pengaturan Komplek** | `ComplexSetting` | `complex_settings`: "Satu nilai bernama yang berlaku untuk seluruh komplek dan hanya dapat diubah Superuser, misalnya Email Tagihan." Catatan pengecualian jamak dihapus.
  - Definisi **Superuser** tidak berubah.
- **ADR** (Q18). Sebuah ADR baru mencatat keputusan key-value:
  - Konteks: bentuk satu baris di v1, dan Q8 yang diputuskan ulang.
  - Keputusan: kunci dan nilai jsonb, tipe dijaga registry di kode, dan kunci bersifat permanen.
  - Konsekuensi: basis data tidak lagi menjaga tipe, dan pengaturan baru berarti entri registry ditambah migrasi yang meng-insert barisnya.
- **Aturan agen repo** (Q21). Bagian *Domain invariants* di `CLAUDE.md` mendapat satu baris yang sejajar dengan "A job name is permanent": kunci Pengaturan Komplek bersifat permanen, dan pengaturan baru berarti satu entri registry ditambah migrasi yang meng-insert barisnya dengan default.
- **Temuan judgement review penutupan** (Q20).
  - Duplikasi fungsi baca dan fungsi kunci, serta default reflektif di reset Data Contoh, hilang bersama bentuk lama.
  - Helper test yang mengubah Email Tagihan, yang terduplikasi di dua berkas test, disatukan.
  - Temuan lain tidak disentuh: pilihan teks on/off yang berulang, ternary di pesan perubahan, dan pembacaan tabel pengguna untuk nama aktor.

## Testing decisions

Test yang baik di sini menegaskan perilaku dari luar: apa yang terjadi pada antrean email, Tagihan, Audit Log, isi tabel, dan layar. Bentuk internal tidak ditegaskan.

- **Seam 1: job penerbitan dan Pengaturan Komplek, dengan PostgreSQL sungguhan** (Q19). Test yang ada ditulis ulang untuk bentuk key-value.
  - Sesudah migrasi, setiap kunci di registry punya tepat satu baris dengan nilai yang sama dengan default registry.
  - Kunci ganda ditolak oleh basis data.
  - Nilai tersimpan yang tipenya salah membuat pembacaan gagal dengan error yang menyebut kunci dan nilainya.
  - Mengubah lalu membaca mengembalikan nilai baru. Mengirim state yang sama tidak menulis entri Audit Log. Perubahan nyata menulis tepat satu entri dengan nilai sebelum dan sesudah.
  - Admin dan Warga ditolak saat membaca maupun mengubah.
  - Lock: koneksi kedua yang memegang lock pada baris kunci itu membuat penulis menunggu. Sesudah pemegangnya commit, hasil penulis mengikuti state terbaru.
  - Run job dengan Email Tagihan mati dan menyala. Tagihan terbit di kedua kondisi. Email hanya masuk antrean kalau menyala. Setiap Unit yang tertagih saat mati tercatat dengan alasan `email-switched-off`, dan baris log menyebut Pengaturan Komplek.
  - Reset Data Contoh mengembalikan setiap kunci ke default-nya.
  - **Menangkap:** penyimpanan, tipe, lock, otorisasi, dan job. **Tidak menangkap:** wiring form, dialog, dan teks layar.
- **Seam 2: e2e Playwright di layar Pekerjaan terjadwal, sebagai Superuser Data Contoh, tanpa diubah.** Lulus apa adanya membuktikan layar tidak terdampak revisi.
  - Buka dialog lalu Batal: tidak ada yang berubah.
  - Matikan: status menjadi Mati, pesan status muncul, dan keterangan "terakhir diubah" tampil.
  - Nyalakan lagi, supaya Data Contoh kembali seperti semula.
  - **Menangkap:** named action, dialog, dan teks id. **Tidak menangkap:** isi tabel.
- **Seam 3: pemeriksaan orchestrator.**
  - Sesudah basis data dev di-reset dan dimigrasi, kueri baca-saja atas Pengaturan Komplek mengembalikan tepat satu baris, `invoice_issued_email_enabled` bernilai `true`. Sesudah semai ulang Data Contoh, hasilnya sama.
  - Walk lewat Playwright MCP pada build produksi: Superuser mematikan Email Tagihan, lalu barisnya bernilai `false` dan ada satu entri Audit Log dengan sebelum `{value: true}` dan sesudah `{value: false}`. Sesudah itu Email Tagihan dinyalakan lagi.
  - **Menangkap:** prosedur reset pada basis data yang sudah menjalankan `0014` lama, dan build produksi. **Tidak menangkap:** state production.
- Test simetri katalog pesan dan larangan em dash yang sudah ada tetap menjadi bagian gate.

Prior art: test Pengaturan Komplek dan kill switch yang ditulis #356 dan #357, termasuk lock test dengan koneksi kedua. Test scheduler, otorisasi, dan e2e dialog yang sudah ada juga relevan.

## Success criteria

- Sesudah migrasi dari awal, Pengaturan Komplek berisi tepat satu baris, `invoice_issued_email_enabled` bernilai `true`. Kunci ganda ditolak, dan nilai bertipe salah gagal dibaca dengan error yang menyebut kunci dan nilainya.
- Superuser di layar Pekerjaan terjadwal melihat status, membaliknya lewat dialog, lalu melihat status baru, pesan status, dan "Terakhir diubah oleh <namanya> pada <waktu> WIB". Audit Log berisi satu entri dengan nilai sebelum dan sesudah.
- Membatalkan dialog tidak mengubah apa pun.
- Dengan Email Tagihan mati, satu run menerbitkan semua Tagihan dan tidak mengantrekan satu pun email `invoice-issued`. Setiap Unit yang tertagih tercatat dengan `email-switched-off`, dan baris log menyebut Pengaturan Komplek.
- Dengan Email Tagihan menyala, perilakunya sama persis dengan sebelum #352.
- Admin dan Warga mendapat 403 saat membaca maupun mengubah switch.
- `INVOICE_ISSUED_EMAIL_ENABLED` tidak muncul lagi di kode, contoh env, CI, script, atau runbook.
- Bentuk satu baris tidak tersisa di kode, test, maupun dokumen di luar salinan spec: tidak ada `ComplexSettings`, kolom `invoice_issued_email_enabled`, atau check `id = 1`.
- Glossary memuat Email Tagihan, Pengaturan Komplek dengan tipe `ComplexSetting`, dan definisi Superuser yang diperluas. ADR key-value ada, dan aturan agen repo memuat baris kunci permanen.
- e2e layar Pekerjaan terjadwal lulus tanpa diubah.
- Gate repo hijau, dan walk browser lulus.

## Out of scope

- Switch untuk jenis email lain, atau layar Pengaturan umum.
- Jumlah email yang dilewati di layar Pekerjaan terjadwal.
- Perubahan pada Langganan, layar pemberitahuan Warga, atau tautan berhenti berlangganan.
- Membatalkan email yang sudah ada di antrean.
- Mengirim ulang email untuk Periode yang terlewat.
- Akses Admin ke switch ini.
- Email pengingat Tagihan menunggak. Fitur itu tidak ada, dan run ini tidak membuatnya.
- Check tipe per kunci di basis data.
- Temuan judgement review penutupan yang tidak tersentuh revisi.

## Further notes

- **Langkah pemilik sesudah deploy** (Q2). Per 2026-12-14, production mematikan Email Tagihan lewat env var. Deploy run ini menghapus env var itu, sehingga Email Tagihan kembali menyala, karena migrasi membuat barisnya dengan nilai menyala.
  - Kalau deploy terjadi sebelum 1 Januari 2027 00:00 WIB, pemilik mematikan Email Tagihan dari layar segera sesudah deploy.
  - Run Periode 2026-12 sudah selesai, jadi di antara deploy dan langkah itu tidak ada run yang mengantrekan email. "Jalankan sekarang" untuk Periode yang sudah selesai dilewati.
  - Baris env var yang tertinggal di `.env` production tidak lagi dibaca, dan boleh dihapus pemilik.
- **Jangan deploy `feat/sakelar-email-v1` sebelum revisi ini mendarat** (Q16). Production yang sempat menjalankan `0014` versi lama akan melewati versi barunya diam-diam. Skrip deploy tidak menolak deploy dari branch selain `main`.
- **Pemeriksaan opsional pemilik sebelum merge** (Q16): jumlah baris di tabel migrasi drizzle production masih 14, yaitu `0000` sampai `0013`.
- Keputusan Q1 sampai Q9 diambil dalam sesi grilling 2026-12-14 bersama pemilik. Keputusan Q10 sampai Q21 diambil dalam sesi grilling revisi pada tanggal yang sama.




