# sains.ngis.ing | Paket mandiri 3.1

Website sains populer dan peta toilet Pontianak serta Kubu Raya. Paket ini memuat kode sumber yang dapat langsung dijalankan dengan Node.js 24. Tidak ada modul npm tambahan yang perlu diunduh, proses kompilasi, atau kunci API peta.

## Versi 3.1

Untuk peluncuran publik baca **PRODUKSI.md** terlebih dahulu. Hasil pengujian tercatat di **HASIL-UJI.md**. Versi ini memakai beberapa proses pada satu VPS, katalog terkompresi, daftar peta bertahap, dan panel moderasi per halaman. Akun saya kini mendukung penggantian kata sandi serta keluar dari semua perangkat. Setiap akun mendukung hingga 12 sesi aktif. Sesi admin berlaku hingga 15 menit.

## Fitur yang dipertahankan dari versi 3.0

Pilih **EN** atau **ID** di bagian atas. Tautan langsung bahasa Inggris adalah http://127.0.0.1:3000/?lang=en#tentang dan bahasa Indonesia http://127.0.0.1:3000/?lang=id#tentang. Bahasa dipertahankan untuk rute yang sama dan disimpan lewat cookie. Nama tempat, alamat dan isi kiriman tetap memakai bahasa aslinya. Selesaikan formulir sebelum berpindah bahasa.

- Menu **Proyek** berisi profil M. Ilham Ramadani, tujuan, metode, dan rencana uji coba. Sesuaikan profil di public/project.js sebelum publikasi jika diperlukan.
- **Data sanitasi** (#sanitasi) menghitung data dari entri yang terbit. Klik Segarkan untuk mengambil perubahan. Rata-rata bintang dihitung per ulasan. Jangan menyamakan banyaknya titik dengan banyaknya bilik atau mengartikan data kosong sebagai hasil pemeriksaan. Halaman Data & Riset tetap memuat simulasi.
- **Survei** (#survei) dan **Kemitraan** (#mitra) bisa diisi tanpa akun. Tanggapan dan kontak disimpan di SQLite. Hanya admin yang dapat membaca dan menghapusnya lewat panel. Tidak ada notifikasi atau pengiriman email otomatis.
- **Privasi** (#privasi) menjelaskan pemakaian data. Laporkan foto, ulasan, atau kesalahan lokasi dari Lihat detail. Laporan masuk ke admin situs.
- **Cari Toilet** menyediakan filter Terverifikasi dan tanggal pembaruan catatan lokasi. Tanggal yang tidak diketahui ditandai secara eksplisit. Tanggal ulasan dan foto berdiri sendiri.

## Akses admin dan moderasi

1. Jalankan aplikasi. Buka http://127.0.0.1:3000/#admin atau klik Admin di kaki halaman. Tidak perlu membuat akun publik untuk menjadi moderator.
2. Kunci acak dibuat pada peluncuran pertama di **data/admin-key.txt** atau **DATA_DIR/admin-key.txt**. Jika ADMIN_KEY disetel di lingkungan server, nilai itu yang berlaku. Untuk Docker produksi, gunakan kunci dari .env. Untuk Docker lokal, tentukan ADMIN_KEY pada .env sebelum menjalankan Compose atau baca kunci otomatis dari konsol pribadi dengan `docker compose exec web cat /data/admin-key.txt`. Gunakan kunci acak panjang dan unik (20–150 karakter ASCII tanpa spasi). Tidak ada kunci dalam ZIP. Jangan pernah mengirim kunci kepada pengunjung atau memasukkannya ke direktori public.
3. Buka Antrean. Periksa lokasi dan terbitkan lebih dahulu, lalu tinjau ulasan serta foto satu per satu. Foto harus dibuka sebelum tombol Terbitkan aktif. Tolak gambar yang menampilkan orang, identitas, atau aktivitas pribadi dengan menghapusnya. Penghapusan lokasi juga menghapus semua foto dan ulasan di lokasi itu. Penghapusan bersifat permanen.
4. Revisi ulasan menggantikan versi sebelumnya dan mengembalikannya ke antrean. Pengguna dapat menarik kiriman sebelum tayang melalui Akun saya. Konten yang telah terbit dapat ditinjau dari tab Terbit.
5. Buka Verifikasi hanya setelah mengecek keberadaan toilet di tempat tersebut. Tombol Konfirmasi hari ini mencatat tanggal keputusan dalam WIB. Cabut jika bukti tidak lagi berlaku. Titik awal Sisparnas tetap mewakili area wisata. Persetujuan publikasi tidak otomatis memverifikasi lokasi.
6. Pantau Laporan, Survei dan Kemitraan secara berkala. Jaga kerahasiaan kontak dan hapus data bila selesai dipakai. Tombol Keluar mengunci ruang admin. Kunci juga dilepas ketika berpindah halaman. Pakai HTTPS di hosting publik. Untuk mengganti kunci, tetapkan ADMIN_KEY baru lalu mulai ulang server.

## Pindah dari 2.1 atau 3.0

Buat cadangan SQLite terlebih dahulu dengan `node backup.mjs` pada instalasi lama. Hentikan server lama. Gunakan folder penyimpanan yang sama dengan mengatur DATA_DIR, atau salin cadangan konsisten sebagai data/ngising.sqlite di folder versi 3.1 yang kosong. Jalankan hanya satu server. Docker Compose memakai volume lama bila nama volume tetap sama. Tabel dan kolom baru ditambahkan saat aplikasi berjalan. Konten lama yang sebelumnya terbit tetap terbit dan belum diverifikasi. Tinjau kembali lewat tab Terbit. Untuk kembali ke versi lama, pulihkan cadangan sebelum migrasi. Jangan buka basis data 3.1 dengan server 2.1.

## Coba di Windows

1. Ekstrak ZIP ke folder yang bisa ditulisi, misalnya di Documents.
2. Pasang [Node.js 24 LTS](https://nodejs.org/en/download) jika belum ada.
3. Klik dua kali **MULAI-WINDOWS.cmd** dan biarkan jendela terminal terbuka. Alternatifnya, buka terminal di folder yang memuat server.mjs dan jalankan perintah di bawah.
4. Buka [beranda](http://127.0.0.1:3000/) atau [Peta Toilet](http://127.0.0.1:3000/#toilet). Tekan Ctrl+C di terminal untuk berhenti.

```sh
node server.mjs
```

Perintah ini juga berlaku di macOS dan Linux. Peringatan eksperimental SQLite dapat muncul pada sebagian versi Node.js. Jalankan **npm test** untuk menguji sistem dengan data sementara. Hindari membuka index.html lewat klik ganda karena situs membutuhkan server untuk menangani akun, foto, dan ulasan.

## Pilih satu cara deploy

### A. Docker Compose di komputer atau VPS

Jalankan dari folder hasil ekstraksi dengan Docker Engine dan plugin Compose v2 terpasang.

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail 30 web
```

Konfigurasi ini hanya membuka http://127.0.0.1:3000 pada mesin yang menjalankan Docker. Cocok untuk percobaan atau server yang sudah memiliki reverse proxy. Bila memakai reverse proxy HTTPS sendiri, arahkan lalu lintas ke alamat tersebut dan tetapkan COOKIE_SECURE=1 dalam .env sebelum menjalankan ulang Compose.

### B. VPS dan HTTPS

Gunakan **PRODUKSI.md**. Docker Compose lokal hanya untuk percobaan. Untuk domain publik jalankan prosedur Compose HTTPS yang memuat konfigurasi produksi, pemeriksaan gambar, proxy dan cadangan terjadwal.

## Apa yang akan terlihat?

Beranda, enam artikel, enam kalkulator, statistik simulasi, tanya jawab, dan delapan lokasi awal Sisparnas tersedia saat pertama kali berjalan. Peta jalan utama memakai OpenStreetMap. Peta ringkas Pontianak tersedia bila sebagian gambar peta tidak termuat. Rute Google Maps dan tautan jurnal memerlukan internet.

Situs hasil deploy memiliki akun dan penyimpanan sendiri. Login ChatGPT, DNS, database lama, dan media kiriman lama tidak ikut disalin. Situs lama tetap terpisah. Lokasi baru, rating, ulasan, serta foto tersimpan bersama di server ini. Bookmark, pengaturan simulasi, dan skor pribadi delapan aspek tetap disimpan di browser.

1. Buka **Cari Toilet**, lalu pilih **Masuk / Daftar**. Buat akun dengan kata sandi minimal 12 karakter. Belum ada pemulihan akun melalui email.
2. Tekan **Tambah toilet**, isi nama dan petunjuk masuk, lalu letakkan pin. Gunakan **Pakai GPS** jika berada di lokasi. Pastikan pin tidak menandai rumah pribadi.
3. Unggah gambar fasilitas tanpa pengunjung atau informasi pribadi. Browser menerima JPG, PNG, atau WebP hingga 12 MB dan mengubahnya menjadi JPEG sebelum mengirim. Batas hasil kompresi 2,3 MB.
4. Buka **Lihat detail** untuk memberi rating, mengedit ulasan atau mengelola foto sendiri. Setiap akun memiliki satu rating per lokasi. Setelah admin menyetujui kiriman, pengguna lain dapat menyegarkan direktori untuk melihat perubahan.

## Privasi dan pengoperasian

Secara bawaan, siapa pun yang dapat membuka alamat server bisa membaca kiriman serta membuat akun. REGISTRATION_CODE hanya membatasi pendaftaran, bukan akses baca. Untuk uji tertutup, batasi akses di hosting. Nama akun terpisah dari nama tampilan ulasan. Kiriman baru dan revisi menunggu moderasi. Admin bisa menghapus konten serta membaca laporan. Verifikasi email belum tersedia.

Simpan folder data dan cadangan di luar public. Jangan mengunggah .env, database, atau foto pengguna ke repositori. Pantau kapasitas disk dan aktifkan pembatasan permintaan di hosting untuk penggunaan publik.

## Cadangan dan pemulihan

Di komputer lokal jalankan node backup.mjs saat server berjalan. Pulihkan ke direktori baru dengan node restore.mjs BERKAS.sqlite FOLDER_BARU. Untuk Compose HTTPS lihat PRODUKSI.md bagian 5. Cadangan tidak memuat sesi aktif.

## Berkas penting

- public/data.js berisi artikel dan lokasi awal dengan ID 0 sampai 7. Pertahankan urutannya agar relasi ulasan tetap cocok.
- public/app.js, public/map.js, public/account.js, versi .en.js masing-masing, public/scale.js, public/admin.js, public/project.js dan berkas CSS mengatur tampilan serta interaksi.
- launch.mjs, runtime.mjs, directory.mjs, server.mjs, moderation.mjs dan schema.sql menangani server, akun, serta basis data.
- CREDITS.md mencatat atribusi peta. Lisensi Leaflet, ikon, dan font disertakan di public.
- test/site.test.mjs dan test/sample.jpg hanya untuk uji otomatis. Gambar uji tidak masuk direktori toilet.

## Referensi teknis

[Node.js SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) · [Docker Compose](https://docs.docker.com/compose/) · [Volume Docker](https://docs.docker.com/engine/storage/volumes/) · [HTTPS Caddy](https://caddyserver.com/docs/automatic-https) · [Kebijakan peta OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).
