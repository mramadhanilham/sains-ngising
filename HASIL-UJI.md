# Hasil pengujian sains.ngis.ing 3.1

Pengujian lokal pada 30 Desember 2026 menggunakan Node.js v24.24.0, FFmpeg, SQLite dan data sintetis. Pengujian tidak memakai akun atau kontak sungguhan.

## Uji beban yang bisa diulang

Jalankan `npm run load`. Skrip membuka server lokal dengan dua proses Node, mengisi 1.000 lokasi komunitas dan 10.000 ulasan sintetis, lalu mendaftarkan 50 akun dengan sesi berbeda. Setelah pendaftaran, 50 sesi berjalan bersamaan. Tiap sesi mengirim 40 permintaan berurutan. Waktu yang dicatat mencakup pembacaan seluruh isi respons dan penguraian JSON di klien.

| Ukuran | Hasil satu putaran lokal |
|---|---:|
| Permintaan terukur | 2.000 |
| Baca katalog, detail dan sesi akun | 1.900 |
| Kiriman ulasan | 100 |
| Ulasan masuk moderasi | 100 |
| Permintaan gagal | 0 |
| Lama uji setelah pendaftaran | 4,83 detik |
| Rata-rata permintaan per detik | 414 |
| Waktu respons median | 49 ms |
| Persentil 95 | 362 ms |
| Persentil 99 | 456 ms |
| Katalog gzip | 26.778 byte |

Angka ini menggambarkan satu putaran singkat di loopback dengan cache katalog hangat. Koneksi internet, HTTPS, pemuatan ubin peta, pengunggahan foto massal dan durasi pendaftaran tidak masuk pengukuran. Hasil ini tidak menetapkan batas pengguna serentak atau kapasitas harian. Untuk target di atas skala tersebut, ukur ulang pada mesin staging dengan pola penggunaan yang sesuai.

## Pemeriksaan fungsi

- `npm test` melaporkan 13 lulus, 0 gagal, 0 dilewati. Pengujian meliputi akses, pembatasan kiriman, moderasi, data pribadi, migrasi, konflik registrasi, rotasi sesi, izin antar pengguna, cache, paginasi, pemeriksaan FFmpeg, pemeriksaan proxy dan pemulihan cadangan.
- Uji peramban lokal mencakup halaman Indonesia dan Inggris, formulir survei, kemitraan, laporan, alur moderasi, ganti kata sandi dan keluar dari semua perangkat.
- Dengan 94 lokasi, daftar peta memuat 60 kemudian 34 titik. Pada satu lokasi berisi 27 ulasan, 20 ulasan tampil lebih dahulu dan tujuh berikutnya dapat dimuat. Statistik publik tetap mencakup semua lokasi dan ulasan. Halaman admin menampilkan hingga 36 entri.
- Pemulihan lokal memeriksa isi 75 ulasan dan memastikan tidak ada sesi login yang dipulihkan. Perintah pemulihan menolak menimpa database yang ada.
- Status produksi API diuji di jaringan lokal dengan header proxy simulasi. Berkas Compose diperiksa sebagai YAML, dan skrip deploy diperiksa sintaks shell.

## Yang perlu diverifikasi pada VPS

Docker dan Caddy tidak tersedia di mesin uji. Pembuatan image, koneksi antarkontainer, rotasi harian selama beberapa hari, sertifikat HTTPS, DNS dan kapasitas server publik belum teruji langsung. Ikuti PRODUKSI.md untuk pemeriksaan di lingkungan tujuan. Paket ini belum menjalani audit keamanan independen.
