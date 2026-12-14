# Pengaturan Komplek sebagai baris key-value

Pengaturan Komplek disimpan di tabel `complex_settings` sebagai satu baris per pengaturan: `key`
(teks, primary key) dan `value` (jsonb, tidak kosong). Nilai disimpan sebagai JSON mentah (`true`,
`150000`, `"teks"`), tidak dibungkus objek. Tipe dan default setiap kunci dijaga registry bertipe di
kode (`src/lib/server/services/complex-settings/registry.ts`), yang juga menentukan cara mem-parse
nilai jsonb ke tipe itu; fungsi baca, ubah, dan baca perubahan terakhir menerima kunci dan
mendapatkan tipe nilainya dari registry. Kunci ditulis snake_case bahasa Inggris dan bersifat
permanen, seperti nama job: tidak pernah diganti nama, dan tidak dipakai ulang untuk arti atau tipe
lain. Kunci pertama adalah `invoice_issued_email_enabled` (Email Tagihan), boolean, default menyala.

Keputusan ini menggantikan bentuk yang dikirim lebih dulu oleh run `sakelar-email-v1` (#356, #357):
tabel satu baris dengan `check (id = 1)`, satu kolom bertipe per pengaturan, tipe `ComplexSettings`
berbentuk jamak, dan fungsi baca serta ubah khusus Email Tagihan. Dengan bentuk itu, pengaturan baru
berarti kolom baru. Pemilik memutuskan ulang Q8 di spec #355 (revisi 2026-12-14) ke opsi key-value,
supaya pengaturan berikutnya, boolean atau bukan, cukup ditambahkan sebagai satu baris.

## Considered Options

- **Satu baris berkolom** (bentuk v1). Ditolak: setiap pengaturan baru mengubah bentuk tabel,
  dan tipe jamak `ComplexSettings` butuh pengecualian di glossary.
- **Kolom nilai bertipe terpisah** (`boolean_value`, `integer_value`, `text_value`) atau check tipe
  per kunci di basis data. Ditolak: setiap tipe baru atau kunci baru tetap butuh perubahan skema,
  padahal registry di kode sudah menjaga tipe di setiap pembacaan dan penulisan.

## Consequences

- Basis data hanya menjaga kunci yang unik dan nilai yang tidak kosong; ia tidak lagi menjaga tipe.
  Nilai tersimpan yang tidak lolos parse registry membuat pembacaan gagal dengan error yang menyebut
  kunci dan nilainya, bukan terbaca diam-diam sebagai nilai lain.
- Setiap kunci yang dikenal registry punya tepat satu baris, dibuat oleh migrasi yang
  memperkenalkannya dengan nilai default. Baris yang hilang adalah invarian rusak, dan pembacaannya
  gagal dengan error yang menyebut kunci dan migrasi itu. Penulisan selalu punya baris untuk dikunci
  dengan `for update`, tanpa race pada penulisan pertama.
- Pengaturan baru berarti satu entri registry ditambah satu migrasi yang meng-insert barisnya dengan
  default. Bentuk tabel tidak berubah.
- Siapa dan kapan sebuah pengaturan terakhir diubah dibaca dari entri Audit Log
  `complex_setting_changed` terbaru yang menargetkan kuncinya; tabel tidak punya kolom "diubah
  oleh".
- Spec: `docs/spec-sakelar-email-tagihan-v1.md` (#355), tiket #361.
