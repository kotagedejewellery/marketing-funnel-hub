# Database Design — KGJ Marketing Funnel Hub

**Status:** PostgreSQL mandiri disetujui untuk target VPS 1. Source schema:
`src/lib/db/schema.ts`. Baseline target baru:
`drizzle-standalone/0000_standalone_baseline.sql`.

Dokumen ini menjelaskan schema target saat ini. Arsip migrasi lama `drizzle/`
dan konfigurasi `supabase/` tersedia dalam riwayat Git pada revisi
`c427fb8ca593827c1a3a1cfb052f7bc412573071`; jangan menerapkannya pada
PostgreSQL mandiri. Riwayat Git bukan pengganti backup database atau media.

## Prinsip data

- PostgreSQL 17 adalah satu-satunya database aplikasi.
- Browser tidak memiliki kredensial database. Modul server menggunakan role
  runtime minimum `kgj_app` dengan RLS pada semua tabel aplikasi.
- UUID adalah primary key. Timestamp memakai `timestamptz` UTC.
- Perubahan rutin memakai `is_active`, bukan penghapusan permanen.
- Media tidak disimpan sebagai binary database. Kolom `*_path` menyimpan path
  relatif ke volume media aplikasi.
- Migrasi selalu forward-only. Tidak ada reset, truncate, atau seed destruktif
  dalam build, startup, Docker Compose, maupun workflow deploy.

## Tabel aplikasi

| Tabel                          | Tujuan dan aturan utama                                                                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin_profiles`               | Akun CMS: UUID, email unik, hash password `scrypt`, nama tampilan, role `admin`/`technical_admin`, serta status aktif.                                                                          |
| `admin_sessions`               | Sesi opaque: hash token unik, expiry, dan FK cascade ke profil. Token plaintext hanya di cookie `HttpOnly`.                                                                                     |
| `site_settings`                | Satu baris pengaturan/template KGJ, termasuk cabang Link Bio utama.                                                                                                                             |
| `content_sections`             | Template section (`branch_id` NULL) atau section milik cabang: visibilitas, jarak, divider, dan judul publik. Template disalin saat cabang dibuat dan tidak dibaca halaman publik.                 |
| `page_blocks`                  | Susunan kustom per cabang: satu referensi tervalidasi ke section, assignment produk, atau tautan per blok.                                                                                      |
| `branch_page_builder_layouts`  | Layout blok builder per cabang. Sejak 14 Desember 2026 setiap penyimpanan menulis `draft_blocks` dan `published_blocks` yang sama; perbedaan keduanya hanya tersisa pada draft lama. Termasuk revision untuk mencegah dua editor saling menimpa; JSON selalu divalidasi server sebelum disimpan atau dirender. Pembuatan cabang menyisipkan baris yang langsung terbit (`draft_blocks` sama dengan `published_blocks`, `is_published` true, revision 0) berisi blok awal tanpa blok judul daftar, sehingga halaman publik dan pratinjau sama dengan kanvas sejak awal. Baris kosong yang belum terbit (`[]`, `is_published` false) hanya ada pada cabang yang dibuat 16 Desember 2026 sebelum perubahan ini; builder memperlakukannya sebagai halaman baru, sedangkan renderer publik mengabaikannya sampai simpan pertama. |
| `form_submissions`             | Respons form publik terenkripsi, ringkasan identitas terenkripsi opsional, snapshot schema/form, cabang, CTA produk, serta token hash/waktu klik lanjut WhatsApp; bukan tabel event atau audit. |
| `form_submission_deliveries`   | Status dan snapshot tujuan salinan Google Sheets untuk satu respons; tidak menyimpan nilai form, dan ikut terhapus ketika admin menghapus responsnya.                                             |
| `google_sheet_setup_states`    | Status setup header per hash tujuan Spreadsheet dan tab, beserta header yang diharapkan untuk rekonsiliasi timeout. Tidak menyimpan jawaban customer.                                           |
| `branches`                     | Nama, slug unik, nomor WhatsApp, profil override, logo, status, dan urutan cabang.                                                                                                              |
| `products`                     | Kategori produk bersama; slug adalah kategori tracking yang stabil.                                                                                                                             |
| `product_branches`             | Assignment produk–cabang yang unik, override CTA/pesan/event Meta, status, dan urutan.                                                                                                          |
| `campaigns`                    | Kampanye scope cabang, gambar banner, periode, URL, status, dan urutan.                                                                                                                         |
| `links`                        | Tautan sekunder/sosial atau CTA custom per cabang dengan status, urutan, gaya tombol, ikon, dan event Meta opsional.                                                                            |
| `faqs`                         | Template FAQ (`branch_id` NULL) atau FAQ milik cabang. Template disalin saat cabang dibuat dan tidak dibaca halaman publik.                                                                      |
| `gallery_items`                | Gambar galeri wajib milik satu cabang; tidak memiliki CTA atau hubungan produk.                                                                                                                 |
| `branch_review_sources`        | Satu konfigurasi sumber ulasan Google/Firecrawl per cabang.                                                                                                                                     |
| `branch_google_reviews`        | Ulasan hasil import, terjemahan, status tampilan, pilihan manual, dan urutan.                                                                                                                   |
| `branch_meta_tracking_configs` | Konfigurasi Meta per cabang. Token CAPI dan Test Event Code terenkripsi.                                                                                                                        |
| `events`                       | Event internal anonim/pseudonim `PageView`, `Contact`, dan `LinkClick`, termasuk attribution dan snapshot historis.                                                                             |
| `audit_logs`                   | Audit mutation tersanitasi tanpa credential, token, atau data customer.                                                                                                                         |

`site_settings.id` memakai UUID singleton
`00000000-0000-0000-0000-000000000001`. FK konten memakai `RESTRICT` untuk
menjaga histori, kecuali sesi admin yang cascade bila profil dihapus.

Cabang umumnya dinonaktifkan, bukan dihapus. Aksi permanen **Hapus halaman uji**
hanya boleh menghapus cabang yang bukan `default_link_bio_branch_id` dan tidak
memiliki baris `events` atau `form_submissions`; `PageView` juga dianggap
histori cabang melalui URL halaman yang tersimpan. Action server memeriksa ulang
syarat itu di dalam transaksi sebelum menghapus data khusus cabang. Audit log
tetap disimpan, sedangkan event dan respons form tidak pernah dihapus oleh aksi
ini. Aset media hanya dihapus bila berada pada direktori milik cabang atau
kampanye cabang tersebut.

## Integritas dan pembacaan

- `branches.slug`, `products.slug`, email admin, token sesi, dan `events.event_id`
  unik.
- Assignment (`product_id`, `branch_id`) unik. Section unik per scope cabang.
- CTA WhatsApp publik hanya muncul bila cabang, produk, dan assignment semuanya aktif. CTA custom memakai tautan HTTPS aktif milik cabang dan menghasilkan `LinkClick`, bukan `Contact`.
- `page_blocks` hanya tersedia setelah cabang mengaktifkan susunan kustom; setiap blok mereferensikan tepat satu section, assignment produk, atau tautan. Section logo dan footer tidak menjadi blok yang dapat dipindah.
- Root Link Bio membaca `site_settings.default_link_bio_branch_id`; cabang
  tidak aktif tidak boleh dipilih sebagai root atau dirender publik.
- Event memakai snapshot nama/kategori agar histori tetap terbaca ketika konten
  dinonaktifkan. Event tidak menyimpan PII customer.
- Konfigurasi Meta mode `custom` harus lengkap; mode `disabled` menghapus
  credential khusus. Page load provider selalu `PageView`. `product_branches`
  dan link bertipe `cta` dapat menyimpan `meta_event_name` nullable: `NULL`
  mempertahankan fallback. CMS hanya menyimpan nama event standar CTA yang
  disetujui; constraint identifier lama dipertahankan agar event custom historis
  tetap terbaca hingga technical admin secara eksplisit memilih penggantinya.
- Respons form menyimpan payload AES-256-GCM dengan key environment khusus. Nilai
  field tidak dimasukkan ke event, audit log, atau ekspor analytics.
- Ringkasan identitas opsional menyimpan hanya nama/kontak yang dipetakan
  Marketing dalam ciphertext terpisah. Daftar respons mendekripsi paling banyak
  satu ringkasan kecil per baris halaman, menampilkan kontak tersamarkan, dan
  tidak memerlukan scan atau dekripsi payload jawaban lengkap.
- Hash HMAC kontak opsional hanya mendukung pencarian kecocokan persis oleh CMS;
  ia tidak menyimpan kontak plaintext dan tidak dipakai untuk tracking atau audit.
- Delivery Google Sheets menyimpan hanya provider, snapshot tujuan/mapping,
  status `pending`/`delivering`/`delivered`/`failed`/`unknown`, waktu, jumlah
  percobaan, dan kode error tersanitasi. Klaim `delivering` atomik menghindari
  append paralel; `unknown` tidak diulang otomatis karena hasil append eksternal
  tidak dapat dibuktikan. FK delivery cascade saat admin menghapus respons form;
  aplikasi tidak menghapus salinan pada spreadsheet.
- Token kelanjutan form hanya disimpan sebagai hash acak dan waktu klik lanjut
  WhatsApp bersifat nullable; token yang sama membuktikan bahwa event Meta ID
  snapshot memang berasal dari respons tersimpan. Keduanya dipakai untuk status
  operasional respons, bukan identitas pengunjung atau event kanonis.

Index pada schema mendukung daftar aktif/urut per cabang, scope/urut section,
serta akses event berdasarkan waktu, nama event, sesi, produk, cabang, tautan,
UTM, device, dan negara. Index baru hanya ditambahkan berdasarkan access pattern
yang terbukti.

## Role dan RLS

Baseline dan migrasi berikutnya membuat role `kgj_app` dan policy `kgj_app_access` pada seluruh tabel aplikasi, termasuk `page_blocks`.
Container PostgreSQL membuat login role itu dari `POSTGRES_APP_PASSWORD` saat
volume baru pertama kali diinisialisasi. Runtime memakai `DATABASE_URL` dengan
role tersebut; URL owner PostgreSQL hanya untuk migrasi yang disetujui.

Semua query domain tetap berasal dari modul server Drizzle. Tidak ada grant
browser role, direct REST database, atau public database port.

## Media

Unggahan melalui CMS divalidasi untuk ukuran, MIME, dan isi JPEG/PNG/WebP.
Nama file UUID baru mencegah penimpaan file lama. File disimpan pada volume
`media-data` di production atau `.media` lokal; route `/media/*` hanya melayani
ekstensi gambar tersebut dengan cache publik. Database menyimpan path relatif,
misalnya `gallery/<branch-id>/<uuid>.webp`.

Sebelum cutover, setiap object sumber harus disalin ke volume media target pada
path relatif yang sama. Data database tidak diubah hanya untuk mengganti lokasi
penyimpanan file.

## Migrasi dan cutover

`drizzle-standalone/0000_standalone_baseline.sql` hanya untuk target PostgreSQL
baru dan kosong. Jangan menerapkannya di database yang sudah berisi schema atau
data aplikasi.

Cutover dari Supabase self-hosted adalah operasi pemilik terpisah:

1. Buat dan verifikasi backup PostgreSQL sumber, target, serta semua file media.
2. Ekspor schema/data sumber dan impor ke target dengan mapping yang telah
   ditinjau pada [runbook cutover](runbooks/standalone-vps-cutover.md); jangan
   reset atau truncate sumber maupun target berisi data.
3. Salin media dengan path yang sama, lalu bandingkan jumlah data, FK, aset,
   cabang root, serta konfigurasi Meta sebelum cutover.
4. Buat ulang kata sandi admin CMS karena hash Supabase Auth tidak digunakan.
5. Pertahankan backup sampai smoke check Link Bio, CMS, upload media, Meta, dan
   CTA WhatsApp berhasil; cleanup hanya atas persetujuan pemilik setelah periode
   rollback.

Migrasi live selalu dijalankan manual dan eksplisit sebelum deploy kode yang
membutuhkannya, menggunakan service Compose profile `migration` dengan URL
owner terpisah. GitHub Actions, Dockerfile runtime, dan startup aplikasi tidak
pernah menjalankannya. Deploy memeriksa keberadaan schema minimum dan gagal
aman bila target belum dimigrasikan.

## Retensi

`form_meta_tracking_configs` menyimpan revisi kredensial Meta khusus Form secara terenkripsi, terikat pada cabang dan ID blok. Draft dan publikasi hanya menyimpan referensi dan Pixel ID; respons menyimpan referensi revisi untuk pengiriman CAPI. Revisi tidak dihapus saat konfigurasi diganti agar respons yang sudah tersimpan tetap konsisten. Migrasi 0014 hanya menambahkan tabel, RLS, dan hak akses aplikasi.

Migrasi 0015 (`copy_branch_template`) adalah migrasi data forward-only dan non-destruktif untuk keputusan 14 Desember 2026 bahwa cabang tidak lagi mewarisi Standar & Template KGJ. Ia hanya mengisi nilai cabang yang kosong (`profile_name`, `headline`, `introduction`, `show_*`, `logo_path`, `cta_label`) dan `product_branches.whatsapp_message_template` yang NULL dari `site_settings`, lalu menyisipkan salinan section dan FAQ template untuk cabang yang belum mempunyai baris sendiri, dengan urutan yang sama seperti yang dibaca aplikasi. Nilai milik cabang tidak ditimpa dan tidak ada baris yang dihapus, sehingga halaman publik dirender sama seperti sebelumnya. Jalankan migrasi ini di live sebelum deploy kode yang berhenti membaca template.

Event internal disimpan maksimal 24 bulan. Endpoint retention terautentikasi
menghapus batch maksimal 500 event hanya setelah pemilik menjadwalkannya dan
memverifikasi perilakunya di lokal. Respons form tidak memiliki retensi
otomatis (keputusan pemilik 15 Desember 2026); admin menghapusnya manual dan
secara atomik, dengan audit `delete` berisi jumlah dan ID tanpa jawaban.
Audit log mencatat jumlah/status, tidak pernah memuat event atau rahasia mentah.
