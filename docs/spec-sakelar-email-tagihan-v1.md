# Spec: sakelar-email-tagihan v1 - Superuser menyalakan dan mematikan Email Tagihan dari layar

| Keterangan | Nilai |
|---|---|
| Item spesifikasi | [#355](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/355) |
| Run | `sakelar-email-v1` |
| Peta eksekusi | [#358](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/358) |
| Tiket | [#356](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/356), [#357](https://github.com/jefrykurniaone/sistem-informasi-manajemen-keuangan/issues/357) |
| Disalin pada | 2026-12-14, ke `feat/sakelar-email-v1` |

Salinan titik waktu dari item spesifikasi di atas. Isi di bawah garis adalah badan spesifikasi apa adanya. Run yang menjalankan spesifikasi ini akan membuat sebagian klaim di bawah menjadi usang; item di tracker adalah sumber kebenaran, dan salinan ini dibaca sebagai catatan sejarah.

---

As of 2026-12-14: written against main @ e72ce0acc649.

## Delivery notes

Ditulis saat run `sakelar-email-v1` (peta #358) ditutup, 2026-12-14. Spec ini dikirim lewat branch integrasi `feat/sakelar-email-v1`:

- #356, merge `d5e13af`: Pengaturan Komplek, migrasi `0014_complex_settings`, job membaca Email Tagihan dari basis data, env var dihapus, status di `/admin/jobs`, glossary.
- #357, merge `23d2eab`: dialog konfirmasi, named action `setInvoiceIssuedEmail`, Audit Log `complex_setting_changed`, keterangan "Terakhir diubah".
- #359, merge `9278b3e`: tiga temuan review penutupan dikerjakan atas keputusan pemilik. Docblock `tests/unit/seed-dev.test.ts` dihapus utuh, konstanta form ada di `src/lib/invoice-issued-email-form.ts`, dan dialog berganti nama menjadi `src/lib/components/dues/InvoiceEmailDialog.svelte`. Nama berkas `invoice-email-dialog.svelte` yang disebut di bawah sudah usang.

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

Env var dihapus, sehingga layar ini menjadi satu-satunya tempat mengatur email tersebut. Nilainya disimpan di tabel baru Pengaturan Komplek, yang berisi satu baris bertipe. Pengaturan lain, boolean atau bukan, kelak ditambahkan sebagai kolom di baris itu.

## Goals and non-goals

**Goals**

- Tabel Pengaturan Komplek satu baris. Satu migrasi aditif membuat tabel sekaligus barisnya. Kolom pertamanya menyatakan Email Tagihan menyala, dengan default menyala.
- Fungsi baca dan fungsi ubah bertipe untuk Email Tagihan. Hanya Superuser yang boleh mengubah. Perubahan mengunci baris, mencatat Audit Log kalau nilainya berubah, dan tidak menulis apa pun kalau nilainya sama.
- Job penerbitan membaca nilai itu dari basis data pada setiap run.
- Layar Pekerjaan terjadwal menampilkan status, tombol, dialog konfirmasi untuk kedua arah, pesan status, dan keterangan "terakhir diubah", dalam bahasa id dan en.
- Env var `INVOICE_ISSUED_EMAIL_ENABLED` dihapus dari kode, contoh env, CI, wizard setup env, dan runbook deploy. Bagian kill switch di runbook ditulis ulang untuk switch di layar.
- Glossary mendapat entri Email Tagihan dan Pengaturan Komplek, dan definisi Superuser diperluas.

**Non-goals**

- Switch untuk jenis email lain.
- Jumlah email yang dilewati di layar Pekerjaan terjadwal. Fitur itu butuh kolom hasil di riwayat run, dan tetap menjadi tiket tersendiri seperti dicatat PR #353.
- Perubahan pada layar pemberitahuan Warga atau tautan berhenti berlangganan. Langganan `invoice-issued` tetap wajib.
- Membatalkan email `invoice-issued` yang sudah ada di antrean saat switch dimatikan.
- Mengirim email untuk Periode yang terbit selama switch mati, sesudah switch dinyalakan lagi.
- Akses untuk Admin. Layar Pekerjaan terjadwal tetap khusus Superuser.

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
15. Sebagai developer yang kelak menambah pengaturan lain, saya ingin pola tabel satu baris dengan kolom bertipe yang bisa saya ikuti.

## Implementation decisions

- **Pengaturan Komplek adalah satu baris bertipe** (Q8). Bentuk ini dipilih daripada tabel key-value supaya basis data tetap menjaga tipe dan constraint. Pengaturan baru, dengan tipe apa pun, ditambahkan sebagai satu kolom baru lewat migrasi. Bentuknya:

  ```
  complex_settings
    id                            smallint primary key, check (id = 1)
    invoice_issued_email_enabled  boolean not null default true
  ```

  - Setiap kolom pengaturan berikutnya juga `not null` dengan default.
  - Baris tunggalnya dimasukkan oleh migrasi yang membuat tabel. Ini satu-satunya data yang ditulis migrasi, dan ia konfigurasi, bukan data domain. Dengan begitu pembacaan selalu menemukan baris, dan penulisan selalu punya baris untuk dikunci, tanpa race pada penulisan pertama.
  - Nama tipenya `ComplexSettings`. Bentuk ini sengaja melanggar aturan glossary bahwa nama tipe berbentuk tunggal, karena satu baris memuat semua pengaturan. Glossary mencatat alasannya.
- **Tidak ada kolom "diubah oleh" atau "diubah pada"** (Q4). Siapa dan kapan dibaca dari entri Audit Log terbaru yang menargetkan pengaturan ini.
- **Setiap pengaturan punya fungsi bertipe sendiri**: satu untuk membaca apakah Email Tagihan menyala, satu untuk mengubahnya ke nilai tertentu atas nama seorang aktor. Tidak ada API umum untuk mengubah kolom apa saja.
- **Otorisasi lewat permission baru untuk mengelola Pengaturan Komplek, khusus Superuser** (Q3). Permission ini terpisah dari permission pekerjaan terjadwal, karena pengaturan berikutnya belum tentu terkait job. Penolakan menjadi 403, mengikuti pola `requirePermission` yang sudah ada.
- **Perubahan bersifat idempoten** (Q8).
  - Form mengirim state tujuan, bukan perintah "balik".
  - Dalam satu transaksi, penulis mengunci baris (`for update`), lalu membandingkan nilainya.
  - Kalau nilainya sama, tidak ada yang ditulis, tidak ada entri Audit Log, dan layar melaporkan bahwa Email Tagihan memang sudah menyala atau sudah mati.
  - Kalau berbeda, nilainya diperbarui dan satu entri Audit Log dicatat dengan nilai sebelum dan sesudah.
- **Job penerbitan** (Q5).
  - Nilai dibaca dari basis data pada setiap run, termasuk "Jalankan sekarang".
  - Pemeriksaan tetap terjadi saat antre, sesudah Tagihan ter-commit, persis seperti #353.
  - Penerbitan Tagihan, Pembebasan, Saldo Titipan, dan ringkasan run tidak berubah.
  - Alasan lewati `email-switched-off` tetap dipakai. Teks baris peringatan di log menyebut Pengaturan Komplek.
  - Celah injeksi untuk test boleh tetap ada.
- **Env var dihapus total** (Q2): pembacanya, contoh env dev dan production, CI, dan wizard setup env. Entri wizard harus dihapus bersama key-nya, karena wizard berhenti pada key yang tidak dikenalnya. Bagian kill switch di runbook deploy ditulis ulang untuk switch di layar, dan mencatat langkah peralihan di *Further notes*.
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
- **Glossary** (Q9) ditulis di tiket pertama, sebelum kode memakai namanya:
  - **Email Tagihan**, di bagian peran dan pemberitahuan: "Pemberitahuan ke Penanggung Jawab bahwa Tagihan Unitnya untuk satu Periode sudah terbit. Superuser dapat mematikannya untuk seluruh komplek; Tagihan tetap terbit, dan Periode yang terbit selama email mati tidak dikirimi email sesudahnya." _Hindari_: reminder, pengingat, email invoice. Nama di kode: `invoice-issued`.
  - **Pengaturan Komplek** | `ComplexSettings` | `complex_settings`: "Nilai-nilai yang berlaku untuk seluruh komplek dan hanya dapat diubah Superuser." Disertai catatan mengapa tipenya tidak berbentuk tunggal.
  - Definisi **Superuser** ditambah "serta pekerjaan terjadwal dan Email Tagihan".

## Testing decisions

Test yang baik di sini menegaskan perilaku dari luar: apa yang terjadi pada antrean email, Tagihan, Audit Log, dan layar. Bentuk internal tidak ditegaskan.

- **Seam 1: job penerbitan dan Pengaturan Komplek, dengan PostgreSQL sungguhan.** Seam ini menggantikan test kill switch dari #353.
  - Run job dengan Email Tagihan mati dan menyala. Tagihan terbit di kedua kondisi. Email hanya masuk antrean kalau menyala. Setiap Unit yang tertagih saat mati tercatat dengan alasan `email-switched-off`, dan baris log menyebut Pengaturan Komplek.
  - Default sesudah migrasi adalah menyala.
  - Mengubah lalu membaca mengembalikan nilai baru.
  - Mengirim state yang sama tidak menulis entri Audit Log. Perubahan nyata menulis tepat satu entri dengan nilai sebelum dan sesudah.
  - Admin dan Warga ditolak.
  - Baris kedua ditolak oleh basis data.
  - **Menangkap:** semua perilaku dan otorisasi. **Tidak menangkap:** wiring form, dialog, dan teks layar.
- **Seam 2: e2e Playwright baru di layar Pekerjaan terjadwal, sebagai Superuser Data Contoh.**
  - Buka dialog lalu Batal: tidak ada yang berubah.
  - Matikan: status menjadi Mati, pesan status muncul, dan keterangan "terakhir diubah" tampil.
  - Nyalakan lagi, supaya Data Contoh kembali seperti semula.
  - **Menangkap:** named action, dialog, dan teks id. **Tidak menangkap:** efeknya pada job, karena itu sudah dicakup seam 1.
- **Seam 3: walk orkestrator lewat Playwright MCP**, sesuai aturan repo bahwa perubahan yang terlihat diperiksa di browser. Walk ini juga memeriksa bahwa Admin tidak bisa membuka layar Pekerjaan terjadwal.
- Test simetri katalog pesan dan larangan em dash yang sudah ada tetap menjadi bagian gate.

Prior art: test kill switch dari #353, test scheduler dan otorisasi yang sudah ada, dan e2e dialog yang sudah ada.

## Success criteria

- Sesudah migrasi dari awal, Pengaturan Komplek berisi tepat satu baris dengan Email Tagihan menyala, dan baris kedua ditolak.
- Superuser di layar Pekerjaan terjadwal melihat status, membaliknya lewat dialog, lalu melihat status baru, pesan status, dan "Terakhir diubah oleh <namanya> pada <waktu> WIB". Audit Log berisi satu entri dengan nilai sebelum dan sesudah.
- Membatalkan dialog tidak mengubah apa pun.
- Dengan Email Tagihan mati, satu run menerbitkan semua Tagihan dan tidak mengantrekan satu pun email `invoice-issued`. Setiap Unit yang tertagih tercatat dengan `email-switched-off`, dan baris log menyebut Pengaturan Komplek.
- Dengan Email Tagihan menyala, perilakunya sama persis dengan sebelum #352.
- Admin dan Warga mendapat 403 saat membaca maupun mengubah switch.
- `INVOICE_ISSUED_EMAIL_ENABLED` tidak muncul lagi di kode, contoh env, CI, script, atau runbook.
- Gate repo hijau, dan walk browser lulus.
- Glossary memuat Email Tagihan, Pengaturan Komplek, dan definisi Superuser yang diperluas.

## Out of scope

- Switch untuk jenis email lain, atau layar Pengaturan umum.
- Jumlah email yang dilewati di layar Pekerjaan terjadwal.
- Perubahan pada Langganan, layar pemberitahuan Warga, atau tautan berhenti berlangganan.
- Membatalkan email yang sudah ada di antrean.
- Mengirim ulang email untuk Periode yang terlewat.
- Akses Admin ke switch ini.
- Email pengingat Tagihan menunggak. Fitur itu tidak ada, dan run ini tidak membuatnya.

## Further notes

- **Langkah pemilik sesudah deploy** (Q2). Per 2026-12-14, production mematikan Email Tagihan lewat env var. Deploy run ini menghapus env var itu, sehingga Email Tagihan kembali menyala, karena default kolomnya menyala.
  - Kalau deploy terjadi sebelum 1 Januari 2027 00:00 WIB, pemilik mematikan Email Tagihan dari layar segera sesudah deploy.
  - Run Periode 2026-12 sudah selesai, jadi di antara deploy dan langkah itu tidak ada run yang mengantrekan email. "Jalankan sekarang" untuk Periode yang sudah selesai dilewati.
  - Baris env var yang tertinggal di `.env` production tidak lagi dibaca, dan boleh dihapus pemilik.
- Keputusan Q1 sampai Q9 diambil dalam sesi grilling 2026-12-14 bersama pemilik.
