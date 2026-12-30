# sains.ngis.ing 3.1 • Panduan produksi

Paket ini ditujukan untuk satu VPS Linux dengan penyimpanan lokal yang persisten. Caddy menerima HTTPS, Node.js menjalankan dua proses pekerja secara bawaan, dan semua proses memakai SQLite yang sama. Akun pengguna, sesi, moderasi, foto, ulasan, verifikasi dan kotak masuk bertahan saat kontainer dibuat ulang. Tidak ada basis data pelanggan atau kunci rahasia di ZIP.

## 1. Pilih cara menjalankan

- Untuk melihat desain di laptop, instal Node.js 24 terbaru dan klik MULAI-WINDOWS.cmd atau jalankan npm start. Buka http://127.0.0.1:3000/ dan baca BACA-DULU.txt. Jangan mengekspos lingkungan percobaan ini menjadi situs publik.
- Untuk pemasangan baru di internet, gunakan bagian 2 dan 3. Sebagai titik awal pengujian saya menyarankan 2 vCPU, 4 GB RAM dan SSD dengan ruang untuk foto serta cadangan. Sesuaikan setelah melihat pemakaian riil.
- Untuk instalasi lama yang menyimpan data, ikuti bagian 4 terlebih dahulu. Hindari pengujian dari folder lain pada VPS aktif karena Compose menggunakan volume bernama tetap.

## 2. Pemasangan baru di VPS

1. Pastikan Anda menguasai domain. Ganti sains.ngis.ing di contoh berikut jika memakai domain lain. Arahkan rekaman DNS A ke IP publik VPS. Jika menggunakan AAAA, pastikan IPv6 juga bisa mencapai server. Konfigurasi bawaan mengasumsikan koneksi langsung ke Caddy. Bila ada CDN, atur terlebih dahulu kebijakan proxy tepercaya di Caddy dan cek pembatasan per alamat IP.
2. Siapkan Docker Engine dan Docker Compose v2 terbaru yang mendukung opsi --wait. Pastikan port TCP 80 dan 443 tersedia bagi Caddy. Port aplikasi 3000 hanya terikat ke loopback. Tempatkan hasil ekstraksi di direktori pribadi operator, di luar direktori publik web. Jangan sajikan seluruh isi ZIP sebagai situs statis.
3. Dari folder tempat compose.yaml berada, jalankan perintah berikut untuk instalasi baru.

```sh
sh deploy.sh sains.ngis.ing
```

Skrip membuat .env dengan dua rahasia acak melalui kontainer Node, memvalidasi konfigurasi Compose dan Caddy, membangun image, lalu menunggu status layanan. Jika .env sudah ada, nilainya dipertahankan. Periksa agar DOMAIN sesuai, ADMIN_KEY dan PROXY_TOKEN adalah dua nilai acak berbeda minimal 32 karakter. Gunakan karakter heksadesimal. Setelan WORKERS menerima 1–8. Awali dengan 2. Satu pekerja menangani hingga dua perhitungan kata sandi dan satu konversi gambar sekaligus.

4. Simpan ADMIN_KEY dari .env pada pengelola kata sandi privat. Buka /#admin untuk moderasi. Jangan memberikan PROXY_TOKEN ke pengguna atau menyertakan .env dalam tangkapan layar, chat atau repository. Panel memakai sesi sementara 15 menit. Berpindah halaman mengunci panel. Untuk mengganti kunci, buat nilai acak baru di .env dan jalankan ulang skrip. Cek koneksi aktif sesudahnya.
5. REGISTRATION_CODE kosong membuka pendaftaran umum. Nilai privat membatasi akun baru dengan kode undangan. Pengunjung tetap dapat melihat konten publik, mengisi survei dan menghubungi tim lewat Kemitraan. Batasi akses di proxy jika seluruh situs harus tertutup.
6. Jika DNS atau penerbitan sertifikat belum selesai, periksa log proxy. Biarkan port 80 dan 443 tersedia. Mode produksi menolak penulisan dari origin yang tidak sesuai. Pastikan seluruh pengunjung memakai satu domain HTTPS yang sama.

## 3. Cek sebelum mengundang pengguna

Gunakan fungsi shell berikut dari folder proyek pada setiap sesi terminal VPS.

```sh
sains_compose() { docker compose -f compose.yaml -f compose.https.yaml "$@"; }
sains_compose ps
sains_compose logs --tail 50 proxy web backup
sains_compose exec -T web node check-live.mjs
```

Pemeriksaan ini membaca halaman Indonesia dan Inggris, aset, status layanan, direktori, detail lokasi, dan sesi pengunjung menggunakan domain terpasang. Tidak ada akun atau formulir yang dibuat. Jika koneksi dari VPS ke IP publiknya sendiri tidak tersedia, jalankan pemeriksaan dari komputer lain dengan Node.js 24 dan DOMAIN yang sesuai, tanpa menyalin rahasia produksi.

```sh
DOMAIN=sains.ngis.ing node check-live.mjs
```

Selesaikan pengujian berikut memakai data uji yang dapat dibersihkan.

- Daftar dengan dua akun berbeda dari dua peramban. Uji login, GPS, tambah lokasi, foto, rating, edit, penarikan kiriman, ubah kata sandi dan keluar dari semua perangkat.
- Pastikan konten tertunda tidak muncul pada pengunjung lain. Periksa sebagai admin, terbitkan lokasi sebelum foto dan ulasan. Hapus konten uji setelah selesai. Verifikasi lokasi hanya setelah ada pemeriksaan nyata.
- Kirim survei dan permintaan kemitraan uji. Periksa lewat admin dan hapus. Respons tidak dikirim ke email secara otomatis.
- Periksa tampilan HP, halaman bahasa Inggris, tautan peta dan data penelitian. Periksa kebijakan privasi, informasi pengelola, kontak dan izin pengumpulan data sesuai kebutuhan layanan sebelum promosi umum.
- Pastikan ada moderator aktif dan jalur bantuan pengguna. Pemulihan mandiri lewat email belum tersedia. Gunakan alamat kontak organisasi yang benar bila menambahkan halaman dukungan.
- Atur pemantauan eksternal HTTPS dan /healthz. Pantau status HTTP 429/503, persentil waktu respons, CPU, penggunaan RAM, disk dan keberhasilan backup. /healthz mengembalikan 503 jika ruang kosong di partisi data kurang dari sekitar 128 MiB. Pasang peringatan kapasitas jauh sebelumnya.
- Pastikan sumber peta utama sesuai trafik dan kebijakan penyedia. Tinjau https://operations.osmfoundation.org/policies/tiles/ sebelum peluncuran. Untuk penggunaan besar, siapkan penyedia ubin peta dengan kapasitas sesuai kebutuhan, ubah URL di kedua berkas map.js dan map.en.js serta aturan img-src di server.mjs, dan pertahankan atribusi.

## 4. Migrasi dari 2.1 atau 3.0

1. Buat cadangan konsisten dari versi lama melalui node backup.mjs. Bila memakai Docker lama, gunakan docker compose exec web node backup.mjs dengan opsi -f yang sesuai lalu salin hasilnya ke penyimpanan privat di luar VPS. Jangan hanya menyalin berkas .sqlite ketika server masih menulis.
2. Simpan versi aplikasi dan .env lama secara privat. Hentikan penulisan baru dan buat cadangan terakhir. Hentikan aplikasi lama tanpa menghapus volume. Uji pemulihan ke folder kosong terlebih dahulu di komputer uji.
3. Instalasi Compose lama dengan volume sains-ngising-community akan memakai kembali volume tersebut. Gunakan folder rilis baru dan siapkan .env baru di sana. Pertahankan nilai REGISTRATION_CODE bila pendaftaran lama tertutup dan pertahankan WEB_PORT jika pernah diubah. Jangan jalankan dua versi bersamaan.
4. Jika berpindah dari Node lokal ke Docker, pulihkan salinan ke folder kosong di komputer uji dengan perintah bagian 5. Untuk memindahkan hasilnya ke volume baru, gunakan perintah berikut hanya ketika belum ada volume berisi data tujuan. Contoh sumber adalah folder pulih yang berisi ngising.sqlite. Pemeriksaan menghentikan impor jika sudah ada database atau jurnal SQLite.

```sh
docker volume create sains-ngising-community
docker run --rm -v "$PWD/pulih:/src:ro" -v sains-ngising-community:/data node:24-bookworm-slim sh -ec 'test -f /src/ngising.sqlite; test -z "$(find /data -maxdepth 1 -name "ngising.sqlite*" -print -quit)"; cp /src/ngising.sqlite /data/ngising.sqlite; chown node:node /data /data/ngising.sqlite; chmod 600 /data/ngising.sqlite'
```

5. Jalankan pemasangan bagian 2. Perubahan skema otomatis menambahkan indeks, antrean, tabel operasional dan penanda versi katalog. Kiriman yang sudah terbit di versi 2.1 tetap tampil. Tinjau ulang privasi konten lama. Status moderasi 3.0 dipertahankan. Saat kembali ke versi sebelumnya gunakan cadangan sebelum migrasi pada folder baru. Pertahankan salinan data terbaru agar perubahan setelah migrasi tidak hilang.
6. Untuk kembali dari 3.1 ke versi sebelumnya, hentikan layanan baru, simpan datanya, gunakan rilis dan cadangan lama di volume terpisah dan periksa secara privat sebelum mengalihkan trafik.

## 5. Cadangan dan pemulihan

Layanan backup pada Compose HTTPS menyimpan cadangan SQLite di volume sains-ngising-snapshots. Pengecekan berlangsung setiap 15 menit. Satu cadangan otomatis dibuat saat belum ada cadangan atau yang terakhir sudah berumur 24 jam. Tujuh cadangan harian terakhir disimpan secara bawaan. BACKUP_KEEP mengubah jumlahnya. Cadangan manual terpisah dari rotasi harian. Sesi pengguna dan admin serta penghitung permintaan dibersihkan dalam salinan. Kunci .env tidak dimasukkan ke cadangan.

Volume cadangan berada di VPS yang sama. Salin berkas secara berkala ke penyimpanan privat terenkripsi di luar server. Pantau umur berkas terbaru serta log backup. Akses backup berarti akses ke data pribadi dan kontak calon mitra.

```sh
sains_compose exec -T web node backup.mjs
sains_compose exec -T web ls -lt /snapshots
```

Ganti nama-berkas.sqlite dengan nama yang ditampilkan. Jalankan dari lokasi privat.

```sh
umask 077
sains_compose cp web:/snapshots/nama-berkas.sqlite ./nama-berkas.sqlite
node restore.mjs ./nama-berkas.sqlite ./pulih
```

Perintah terakhir memakai Node.js 24. Pemulihan memeriksa integritas SQLite dan menolak tujuan yang sudah berisi database atau jurnal. Selalu pulihkan ke direktori baru. Uji login dengan salinan sebelum menggunakannya untuk penggantian. Keluarkan data percobaan dari produksi. Jangan memakai docker compose down -v pada instalasi berisi data.

## 6. Batas dan perencanaan kapasitas

- SQLite WAL dipakai pada satu host dan disk lokal. Penulisan tetap bergiliran. Hindari disk jaringan serta replika lintas VPS. Untuk beban tulis besar berkelanjutan atau kebutuhan failover, rencanakan migrasi basis data dan foto ke layanan terpisah.
- Foto JPEG disimpan di SQLite. Di mode produksi setiap unggahan diproses ulang oleh FFmpeg sebelum moderasi. Ukuran foto dibatasi dan metadata asal tidak disalin. Jadwalkan peninjauan kapasitas karena pertumbuhan foto juga memperbesar tiap cadangan.
- Ringkasan direktori terkompresi memuat seluruh titik publik agar pencarian dan GPS tetap bekerja. Ulasan dan foto dibaca bertahap. Jika ukuran direktori menghambat perangkat seluler, evaluasi pemuatan berdasarkan jendela peta.
- Batas akun dan formulir mengikuti alamat klien dari Caddy. Pada jaringan kampus atau kantor dengan satu IP bersama, pantau respons 429. Nilai awal ada di runtime.mjs dan server.mjs. Batas permintaan tidak menggantikan pemantauan jaringan.
- Jalankan npm test dan npm run load di mesin uji dengan Node.js 24 terbaru dan FFmpeg. Skrip uji membuat data sintetis di penyimpanan sementara dan tidak mengirim permintaan ke domain produksi. Lihat HASIL-UJI.md untuk cakupan aktual.
