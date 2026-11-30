# Warung Prana — Buku Kas Digital

Aplikasi web ringan untuk mencatat pemasukan transferan (**BCA**, **DANA**, **QRIS**, **Tunai**), pengeluaran (**PAYOUT / Tarik Kas** dan **Belanja Barang**), saldo berjalan otomatis antar bulan, laporan grafik, serta export Excel (`.xlsx`).

Dirancang khusus agar ringan, nyaman dipakai dari HP, dan siap di-deploy dalam **1 container Docker (< 200 MB)** di **CasaOS**.

## Fitur Utama

- **Buku Kas Bulanan**: Saldo berjalan (`running balance`) otomatis nyambung antar bulan (mendukung saldo awal positif maupun minus).
- **Input Cepat (Mobile-First)**:
  - Autocomplete nama pelanggan + otomatis mengingat metode favorit pelanggan (`BCA` / `DANA`).
  - Tombol nominal cepat `+000` dan preset nominal PAYOUT (`300rb`, `500rb`, `1jt`, `1,5jt`, `2jt`).
  - Autocomplete barang belanjaan beserta kategori & harga pembelian terakhir.
- **Dashboard Laporan & Grafik**: Tren bulanan (Jan–Des), arus kas harian, komposisi metode pemasukan & kategori pengeluaran, top pelanggan, dan rekap 12 bulan.
- **Pelanggan & Katalog Barang**: Lihat riwayat transaksi per pelanggan dan fitur **Gabungkan Duplikat** untuk merapikan nama typo.
- **Export Excel (`.xlsx`) & Backup JSON**: Export buku kas bulanan/tahunan siap cetak dan backup/restore seluruh database kapan saja.
- **Import dari Excel (`.xlsx`)**: Download template di menu **Pengaturan**, isi transaksi, lalu upload. File dicek dulu (ringkasan + daftar baris bermasalah) sebelum disimpan; mode *Tambahkan* atau *Ganti Semua*. File buku kas lama (`Warung Prana Payout.xlsx`) bisa dikonversi ke format template dengan `node scripts/convert-legacy-payout.mjs "Warung Prana Payout.xlsx" "Warung Prana Import.xlsx"`.
- **Kunci PIN Keamanan (Online)**: PIN 4–6 digit opsional (atur di menu **Pengaturan** atau lewat env `APP_PIN`).

## Tech Stack

- **SvelteKit (Svelte 5)** + TypeScript + `@sveltejs/adapter-node`
- **Tailwind CSS v4** + `lucide-svelte`
- **Chart.js** (grafik interaktif)
- **SQLite (`node:sqlite`)** — 1 file database `warung-prana.db`, tanpa container database tambahan
- **ExcelJS** (export `.xlsx` terformat)
- **Docker** (`node:24-alpine`, multi-stage)

---

## Cara Menjalankan di Komputer Lokal

```bash
npm install
npm run dev
```

Buka di browser: `http://localhost:5173`

Atau jalankan versi production:

```bash
npm run build
npm start
```

---

## Cara Deploy ke Mini Server / CasaOS

### Cara 1: Build langsung di mini server (paling praktis)

1. Salin folder project ini ke mini server (misal ke `/DATA/AppData/warung-prana-src`).
2. Masuk lewat SSH ke mini server lalu build & jalankan:
   ```bash
   cd /DATA/AppData/warung-prana-src
   docker compose up -d --build
   ```
3. Atau setelah `docker build -t warung-prana:latest .`, buka **CasaOS** → klik **+** → **Install a customized app** → **Import** → pilih/tempel isi file `docker-compose.yml` → **Submit**.
4. Akses melalui browser HP/komputer di `http://<IP-SERVER>:3000` (atau lewat Cloudflare Tunnel / Tailscale).

### Lokasi Data & Backup

- Database tersimpan di `/DATA/AppData/warung-prana/data/warung-prana.db` (aman saat container di-restart atau di-update).
- Anda juga bisa mengunduh backup `.json` atau laporan `.xlsx` langsung dari menu **Pengaturan**.
