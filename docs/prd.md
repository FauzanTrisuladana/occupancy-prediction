# Product Requirements Document (PRD) — Sistem Occupancy Prediction (`occupancy-prediction`)

**Versi Dokumen:** 1.0  
**Tanggal:** 30 November 2026  
**Target Sistem:** `occupancy-prediction/` (`Frontend`, `Backend`, `Simulator`, `MySQL`, `phpMyAdmin`, `Docker Compose`)  
**Referensi ML & Dataset:** `deploy-flask/docs/latihan/UTS_PPD.ipynb` & `deploy-flask/docs/latihan/ocupancy_dataset.csv`  
**Referensi Desain Figma:** `https://www.figma.com/design/X76e94VHUmpBj3t0W3PU6I/PLMD-Deteksi-Keramaian?node-id=13-72`

---

## 1. Ringkasan Eksekutif & Tujuan Proyek

Proyek **`occupancy-prediction`** mentransformasi aplikasi pemantauan ruangan Lantai 2 DTEDI SV UGM yang sebelumnya berbasis deteksi keramaian trafik WiFi/SNMP (4 tingkat: `Low`, `Medium`, `High`, `Crowded` beserta estimasi jumlah orang) menjadi **Sistem Prediksi Okupansi Ruangan Berbasis Sensor Lingkungan & Machine Learning**.

### Tujuan Utama
1. **Mempertahankan Peta/Denah, Mengubah Isi & Status Okupansi**: Tata letak, koordinat, dan geometri denah 51 ruangan Lantai 2 DTEDI SV UGM di `Frontend` (`src/components/ui/denah.tsx`) **tidak diubah**. Konten dan indikator status diubah menjadi **klasifikasi biner**:
   - **Ada Orang** (`Occupied` / `1`)
   - **Tidak Ada Orang** (`Not Occupied` / `0`)
2. **Menyesuaikan Rincian Metrik & Grafik Per Ruangan dengan Fitur ML**: Mengganti metrik jaringan (`RX Rate`, `TX Rate`, `Packets/sec`, `Active Clients`, `TX Retries`) dengan **5 fitur sensor lingkungan** dari `UTS_PPD.ipynb`: `Temperature`, `Humidity`, `Light`, `CO2`, dan `HumidityRatio`.
3. **Menambahkan Halaman Informasi Model (`/model`)**: Mengadaptasi tata letak dari Figma (`node-id=13-72`) agar selaras dengan *design system* `occupancy-prediction/Frontend` (Tailwind CSS v4, token warna `primary-600`/`800`, font `Nunito`), menampilkan indikator performa model yang sesuai dengan model di `UTS_PPD.ipynb` (`Decision Tree (Entropy)` sebagai model aktif + perbandingan 5 model).
4. **Membangun Proyek Simulator (`Simulator/`)**: Layanan terpisah yang mengirimkan data 5 fitur sensor untuk setiap ruangan terpantau ke Backend setiap **30 detik**, dengan jaminan nilai sensor **tidak pernah keluar dari rentang (`min`–`max`)** pada `ocupancy_dataset.csv`.
5. **Persistensi MySQL, phpMyAdmin, & Deployment VPS Ringan**: Menyimpan seluruh data sensor, prediksi, dan metadata model ke **MySQL 8.0** yang dilengkapi **phpMyAdmin** untuk manajemen basis data, serta menyediakan **`docker-compose.yml`** (`restart: always`) dan **Multi-stage `Dockerfile`** untuk seluruh layanan agar ukuran *image* kecil, ringkas, dan siap dijalankan di VPS.

---

## 2. Arsitektur Sistem & Struktur Monorepo

### 2.1. Alur Data End-to-End

```mermaid
flowchart LR
    SIM["Simulator (Python Daemon)\nKirim data 11 ruangan tiap 30 detik\nRange: ocupancy_dataset.csv"] -->|POST /api/v1/ingest| BE["Backend (Flask + Gunicorn)\nValidasi & Scikit-Learn Pipeline\n(StandardScaler + DecisionTree)"]
    BE -->|Simpan reading & prediksi| DB[("MySQL 8.0\nPersistent Volume")]
    PMA["phpMyAdmin\nManajemen Database Web"] -->|TCP 3306| DB
    FE["Frontend (TanStack Start SSR / Nitro)\nPort 3000 · Polling 15-30s"] -->|GET /api/v1/*| BE
```

### 2.2. Struktur Direktori Target (`occupancy-prediction/`)

```text
occupancy-prediction/
├── docs/
│   └── prd.md                      # Dokumen PRD ini
├── Frontend/                       # TanStack Start (React 19, Vite, Nitro SSR, Tailwind v4, Recharts)
│   ├── Dockerfile                  # Multi-stage node:22-alpine
│   └── src/
│       ├── components/ui/denah.tsx # Geometri tetap, status biner
│       ├── components/pages/...    # RoomDetailDialog & grafik 5 fitur ML
│       └── routes/_dashboard/
│           ├── dashboard.tsx       # Peta okupansi biner (tanpa Alert Banner)
│           ├── grafik.tsx          # Grafik fitur ML per ruangan
│           ├── model.tsx           # Halaman Informasi Model (/model)
│           └── ap.tsx              # Manajemen sensor ruangan
├── Backend/                        # Flask REST API + Scikit-Learn Inference + SQLAlchemy
│   ├── Dockerfile                  # Multi-stage python:3.12-slim
│   └── ...
├── Simulator/                      # Proyek baru: IoT Sensor Simulator (interval 30 detik)
│   ├── Dockerfile                  # Multi-stage python:3.12-slim / alpine
│   └── ...
├── docker-compose.yml              # Orkestrasi mysql, phpmyadmin, backend, simulator, frontend
└── .env.example                    # Template environment variables untuk VPS
```

---

## 3. Spesifikasi Machine Learning & Dataset (`UTS_PPD.ipynb` & `ocupancy_dataset.csv`)

### 3.1. Profil Dataset
- **Sumber:** `deploy-flask/docs/latihan/ocupancy_dataset.csv`
- **Jumlah Data:** `20.560` baris, `7` kolom (`date`, `Temperature`, `Humidity`, `Light`, `CO2`, `HumidityRatio`, `Occupancy`), `0` *missing values*.
- **Distribusi Kelas Target (`Occupancy`):**
  - `0` (**Tidak Ada Orang / Kosong**): `15.810` baris (`76.90%`)
  - `1` (**Ada Orang / Terisi**): `4.750` baris (`23.10%`)

### 3.2. Statistik Deskriptif, Batas Range Valid, & Korelasi 5 Fitur ML

| Fitur | Satuan | Min (Batas Bawah) | Q1 (25%) | Median (50%) | Mean | Q3 (75%) | Max (Batas Atas) | Std Dev | Korelasi ke `Occupancy` |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Temperature` | `°C` | `19.000000` | `20.200000` | `20.700000` | `20.906212` | `21.525000` | `24.408333` | `1.055315` | `0.555610` |
| `Humidity` | `%` | `16.745000` | `24.500000` | `27.290000` | `27.655925` | `31.290000` | `39.500000` | `4.982154` | `0.046240` |
| `Light` | `Lux` | `0.000000` | `0.000000` | `0.000000` | `130.756622` | `301.000000` | `1697.250000` | `210.430875` | `0.914850` |
| `CO2` | `ppm` | `412.750000` | `460.000000` | `565.416667` | `690.553276` | `804.666667` | `2076.500000` | `311.201281` | `0.501582` |
| `HumidityRatio` | `kg/kg` | `0.002674` | `0.003719` | `0.004292` | `0.004228` | `0.004832` | `0.006476` | `0.000768` | `0.257324` |

### 3.3. Preprocessing & Evaluasi 5 Model (`UTS_PPD.ipynb`)
- **Split Data:** `train_test_split(test_size=0.3, random_state=8)` → `14.392` baris latih, `6.168` baris uji.
- **Pipeline:** `StandardScaler()` + Classifier (`occupancy_model.joblib`).

| Model | Accuracy | Precision (Macro) | Recall (Macro) | F1-Score (Macro) | Confusion Matrix `[[TN, FP], [FN, TP]]` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Decision Tree (Entropy)** *(Aktif)* | **99.09%** (`0.990921`) | **0.9882** | **0.9863** | **0.9872** | `[[4716, 24], [32, 1396]]` |
| Random Forest | 99.08% (`0.990759`) | 0.9855 | 0.9886 | 0.9871 | `[[4705, 35], [22, 1406]]` |
| KNN (`n_neighbors=10`) | 98.95% (`0.989462`) | 0.9820 | 0.9887 | 0.9853 | `[[4693, 47], [18, 1410]]` |
| AdaBoost | 98.87% (`0.988651`) | 0.9778 | 0.9911 | 0.9843 | `[[4676, 64], [6, 1422]]` |
| Logistic Regression | 98.82% (`0.988165`) | 0.9769 | 0.9908 | 0.9836 | `[[4673, 67], [6, 1422]]` |

---

## 4. Spesifikasi Perubahan Frontend (`occupancy-prediction/Frontend`)

### 4.1. Peta / Denah Lantai 2 (`src/components/ui/denah.tsx`) & Status Biner (`src/components/ui/status-level.tsx`)
- **Aturan Peta (Tetap):** `CANVAS_WIDTH = 2400`, `CANVAS_HEIGHT = 1200`, `DENAH_GAP = 10`, seluruh `51` ruangan pada `RAW_ROOMS`, `6` area void pada `DENAH_KOSONG_AREAS`, serta `11` ruangan terpantau pada `MONITORED_ROOM_IDS` (`CM201`, `CU204`, `CU205`, `CU206`, `CU207`, `CU208`, `HU202A`, `HU206`, `HU207`, `HU208`, `HU209`) **tidak boleh diubah koordinat maupun dimensinya**.
- **Penyederhanaan Status Okupansi Biner:**
  - Mengubah `StatusLevelType` dari `'crowded' | 'high' | 'medium' | 'low'` menjadi **`'occupied' | 'empty'`**:
    - `occupied` → Label: **"Ada Orang"** (warna indikator `destructive` / `primary` atau hijau-biru sesuai kontras peta, `Occupancy = 1`).
    - `empty` → Label: **"Tidak Ada Orang"** (warna indikator `success` / netral terang, `Occupancy = 0`).
  - Ruangan tanpa sensor tetap tampil sebagai **Tanpa Sensor (Statis)** (`#DEDEDE`).
  - Menghapus seluruh tampilan estimasi jumlah kepala (`~X Orang` / `estimated_count`) dan menggantinya dengan status biner (`Ada Orang` / `Tidak Ada Orang`) serta `Confidence (%)` hasil prediksi ML.

### 4.2. Dialog Rincian Ruangan (`src/components/pages/dashboard/room-detail-dialog.tsx` & `MetricsGrid`)
- Mengganti 5 kartu metrik jaringan dengan **5 Kartu Fitur Sensor ML** lengkap dengan nilai terkini, satuan, dan *mini sparkline* tren historis ruangan:
  1. **Temperature** (`°C`, warna `orange`)
  2. **Humidity** (`%`, warna `blue`)
  3. **Light** (`Lux`, warna `teal`)
  4. **CO2** (`ppm`, warna `rose`)
  5. **Humidity Ratio** (`kg/kg`, warna `purple`)
- Header `MetricsGrid` menampilkan nama ruangan, badge status biner (**Ada Orang** / **Tidak Ada Orang**), serta **Confidence (%)** model ML.

### 4.3. Halaman Grafik Per Ruangan (`src/routes/_dashboard/grafik.tsx` & `src/components/pages/grafik/`)
- Mempertahankan `RoomPicker` (Semua Ruangan / 11 ruangan terpantau), `TimeRangePicker`, dan `AutoRefreshCountdown` (polling 30 detik).
- Mengganti `TrafficTrendCard` dan `ActiveClientsCard` dengan grafik *time-series* berbasis Recharts untuk 5 fitur ML:
  1. **Grafik Suhu & Kelembapan**: Area/Line chart `Temperature` (°C) & `Humidity` (%).
  2. **Grafik Pencahayaan & CO2**: Area/Line chart dual-axis `Light` (Lux) & `CO2` (ppm).
  3. **Grafik Rasio Kelembapan**: Area chart `HumidityRatio` (kg/kg).
  4. **Grafik Timeline Okupansi Biner (`OccupancyTimelineCard`)**: Bar chart diskrit bernilai `0` (**Tidak Ada Orang**) dan `1` (**Ada Orang**) per interval waktu, dengan tooltip yang menampilkan status, *confidence* (%), dan ringkasan nilai sensor pada waktu tersebut.

### 4.4. Halaman Informasi Model (`/model` — `src/routes/_dashboard/model.tsx`)
- **Navigasi:** Menambahkan item menu **"Model"** pada `Sidebar` (`src/components/ui/sidebar.tsx`) yang mengarah ke `/model`.
- **Referensi Desain Figma (`node-id=13-72`):**
  - Judul: **"Informasi Model"**, subjudul: *"Lihat informasi model machine learning yang digunakan"*.
  - Header kartu: Nama Model aktif (`Decision Tree (Entropy)` + pipeline `StandardScaler`), tanggal/waktu deployment, dan ukuran dataset (`20.560` baris).
  - **Grid 6 Kartu Indikator Utama (3 kolom × 2 baris)** sesuai struktur Figma `13:72`, dengan isi indikator yang disesuaikan dengan model klasifikasi biner pada `UTS_PPD.ipynb`:
    1. **Accuracy:** `99.09%`
    2. **F1-Score (Macro):** `0.9872`
    3. **Precision (Macro):** `0.9882`
    4. **Recall (Macro):** `0.9863`
    5. **Specificity (TNR):** `99.49%` *(menggantikan MAE regresi karena model adalah klasifikasi biner)*
    6. **Error Rate / RMSE:** `0.91%` Error (`0.0953` RMSE klasifikasi)
  - **Peningkatan Visual (sesuai design system Frontend):**
    - Matriks Konfusi 2×2 (`TN: 4716`, `FP: 24`, `FN: 32`, `TP: 1396`) untuk kelas **Tidak Ada Orang (0)** vs **Ada Orang (1)**.
    - Tabel Perbandingan 5 Model dari `UTS_PPD.ipynb` (`Decision Tree`, `Random Forest`, `KNN`, `AdaBoost`, `Logistic Regression`).
    - Daftar 5 Fitur Input beserta korelasinya terhadap `Occupancy`.

### 4.5. Penghapusan Halaman Alert di Frontend & Penyesuaian Manajemen Sensor (`/ap`)
- **Penghapusan Halaman Alert (FE):** Halaman `/alert` dihapus sepenuhnya dari Frontend:
  - Menghapus route `src/routes/_dashboard/alert.tsx` beserta komponen khusus alert (`src/components/pages/alert/`).
  - Menghapus item menu **Alert** dari daftar navigasi `Sidebar` (`defaultNavItems` dan tipe `NavItemId` / `NavRoutePath` di `src/components/ui/sidebar.tsx`), sehingga menu navigasi hanya terdiri dari **Dashboard**, **Grafik**, **Model**, dan **AP Management**.
  - Menghapus komponen `DashboardAlert` (*alert banner* `CROWDED`) dari `src/routes/_dashboard/dashboard.tsx` karena sistem hanya mendeteksi okupansi biner tanpa alert keramaian.
- **Manajemen Sensor (`/ap`):** Mengelola daftar node sensor pada 11 ruangan terpantau (`room_id`, `sensor_id`, `status`).

---

## 5. Spesifikasi Proyek Simulasi (`occupancy-prediction/Simulator`)

Proyek **`Simulator`** adalah layanan Python mandiri yang menyimulasikan pengiriman data sensor lingkungan dari ke-11 ruangan terpantau ke Backend setiap **30 detik**.

### 5.1. Aturan Ketat Rentang Data (*Strict Dataset Range Enforcement*)
Setiap nilai yang dikirimkan **wajib** berada di dalam rentang `min` dan `max` dari `deploy-flask/docs/latihan/ocupancy_dataset.csv`:
- `Temperature`: `[19.0, 24.408333]`
- `Humidity`: `[16.745, 39.5]`
- `Light`: `[0.0, 1697.25]`
- `CO2`: `[412.75, 2076.5]`
- `HumidityRatio`: `[0.002674, 0.006476]`

### 5.2. Mekanisme Kerja Simulator
1. Memuat `ocupancy_dataset.csv` (atau konfigurasi rentang statistiknya) saat startup.
2. Setiap **30 detik**, untuk masing-masing dari 10 ruangan (`CM201`, `CU204`, `CU205`, `CU206`, `CU207`, `CU208`, `HU206`, `HU207`, `HU208`, `HU209`):
   - Memilih sampel baris acak terstratifikasi (bergantian antara kondisi `Occupancy=1` dan `Occupancy=0` secara natural) atau melakukan *bounded random walk* dengan fungsi `clamp(value, min_val, max_val)` sehingga kombinasi ke-5 fitur tetap realistis dan **tidak pernah keluar dari range dataset**.
   - Mengirimkan payload JSON ke Backend melalui `POST /api/v1/ingest`.
3. Mencatat log pengiriman (sukses/gagal, status prediksi yang dikembalikan Backend, dan timestamp) ke stdout untuk pemantauan container.

---

## 6. Spesifikasi Database MySQL & Kontrak REST API Backend

### 6.1. Skema Database MySQL 8.0
1. **`users`**: `id`, `name`, `email` (unique), `password_hash`, `created_at`, `updated_at`.
2. **`rooms`**: `id`, `room_id` (unique, misal `CM201`), `sensor_id`, `ip_address`, `connection_status` (`ONLINE`/`OFFLINE`/`UNKNOWN`), `last_poll_at`, `created_at`, `updated_at`.
3. **`sensor_readings`**: `id`, `room_id` (FK/index), `temperature` (`DOUBLE`), `humidity` (`DOUBLE`), `light` (`DOUBLE`), `co2` (`DOUBLE`), `humidity_ratio` (`DOUBLE`), `occupancy` (`TINYINT(1)`: `0` atau `1`), `confidence` (`DOUBLE`), `recorded_at` (`DATETIME`), dengan indeks komposit `(room_id, recorded_at)`.
4. **`model_metadata`**: `id`, `model_name`, `version`, `deployed_at`, `accuracy`, `precision_macro`, `recall_macro`, `f1_macro`, `specificity`, `confusion_matrix_json`, `comparison_json`, `is_active`.

### 6.2. Kontrak Endpoint REST API (`Backend`)
- **Ingest Simulator:** `POST /api/v1/ingest` — Menerima `{ room_id, temperature, humidity, light, co2, humidity_ratio }`, memvalidasi rentang dataset, menjalankan inferensi `occupancy_model.joblib`, menyimpan ke `sensor_readings`, memperbarui `last_poll_at` pada `rooms`, dan mengembalikan hasil prediksi + confidence.
- **Dashboard Overview:** `GET /api/v1/dashboard/overview` — Mengembalikan status okupansi biner terbaru (`OCCUPIED` / `EMPTY`) dan confidence untuk 11 ruangan.
- **Room Live Detail:** `GET /api/v1/rooms/<room_id>/live` — Mengembalikan nilai terkini 5 fitur ML, status biner, confidence, dan metadata sensor ruangan.
- **Grafik History:** `GET /api/v1/grafik?room_id=&from=&to=&range=&limit=` — Mengembalikan deret waktu 5 fitur ML dan `occupancy` (`0`/`1`) dari MySQL.
- **Model Info:** `GET /api/v1/model/info` — Mengembalikan metrik model aktif, matriks konfusi, perbandingan 5 model, dan statistik fitur.
- **Admin Sensor & Auth:** `GET/POST/PUT/DELETE /api/v1/admin/ap`, serta `/api/login`, `/api/register`, `/api/logout`, `/api/user`.

---

## 7. Spesifikasi Deployment VPS, Multi-Stage Dockerfile, & Docker Compose

Seluruh layanan dijalankan menggunakan **Docker Compose** dengan **Multi-stage `Dockerfile`** untuk memastikan ukuran *image* minimal, tanpa *build tools* di *runtime stage*, dan berjalan sebagai *non-root user*.

### 7.1. Rancangan Multi-Stage `Dockerfile`
1. **`Frontend/Dockerfile`:**
   - Stage `base` (`node:22-alpine` + `pnpm`), Stage `deps` (`pnpm install --frozen-lockfile`), Stage `builder` (`pnpm build`), Stage `runner` (`node:22-alpine`, hanya menyalin `.output`, user `nitrojs`, expose `3000`).
2. **`Backend/Dockerfile`:**
   - Stage `builder` (`python:3.12-slim`): menginstal dependensi sistem kompilasi jika perlu, membuat `/opt/venv`, dan menginstal `requirements.txt` (`flask`, `gunicorn`, `scikit-learn`, `pandas`, `numpy`, `joblib`, `sqlalchemy`, `pymysql`) dengan `--no-cache-dir`.
   - Stage `runner` (`python:3.12-slim`): hanya menyalin `/opt/venv`, kode aplikasi, dan artifak `occupancy_model.joblib` + `analysis_summary.json`, berjalan dengan user non-root `appuser`, menjalankan `gunicorn -w 2 -b 0.0.0.0:8000 app:app`.
3. **`Simulator/Dockerfile`:**
   - Stage `builder` (`python:3.12-slim`): menginstal `requests` (atau `httpx`) ke `/opt/venv`.
   - Stage `runner` (`python:3.12-slim`): hanya menyalin `/opt/venv`, skrip simulator, dan `ocupancy_dataset.csv`, berjalan dengan user non-root `simuser`.

### 7.2. Rancangan `docker-compose.yml`
Seluruh service wajib menggunakan kebijakan **`restart: always`** agar otomatis bangkit kembali setelah VPS reboot maupun *crash*:
- **`mysql`**: `image: mysql:8.0`, volume persisten `mysql_data:/var/lib/mysql`, healthcheck `mysqladmin ping -h localhost`, network internal `occupancy_net`, `restart: always`.
- **`phpmyadmin`**: `image: phpmyadmin:5-apache`, `depends_on: mysql (condition: service_healthy)`, env `PMA_HOST=mysql` & `PMA_PORT=3306`, port ekspos `${PMA_PORT:-8080}:80` (disarankan di balik reverse proxy / firewall VPS atau dibatasi aksesnya), network `occupancy_net`, `restart: always`.
- **`backend`**: Build `./Backend`, `depends_on: mysql (condition: service_healthy)`, expose/internal port `8000`, env `DATABASE_URL=mysql+pymysql://...`, `restart: always`.
- **`simulator`**: Build `./Simulator`, `depends_on: backend (condition: service_healthy)`, env `BACKEND_URL=http://backend:8000/api/v1/ingest`, `INTERVAL_SECONDS=30`, `restart: always`.
- **`frontend`**: Build `./Frontend`, `depends_on: backend (condition: service_healthy)`, port `3000:3000`, env `SERVER_URL=http://backend:8000`, `restart: always`.

---

## 8. Kriteria Penerimaan (Acceptance Criteria)

1. **Peta & Okupansi Biner:** Denah Lantai 2 di `/dashboard` mempertahankan 100% posisi 51 ruangan dan 6 area kosong, namun hanya menampilkan status **Ada Orang** (`1`) dan **Tidak Ada Orang** (`0`) untuk 11 ruangan bersensor.
2. **Penghapusan Halaman Alert di FE:** Route `/alert`, menu **Alert** di `Sidebar`, serta banner `DashboardAlert` sudah dihapus dari Frontend.
3. **Rincian & Grafik Fitur ML:** `RoomDetailDialog` dan `/grafik` menampilkan 5 fitur (`Temperature`, `Humidity`, `Light`, `CO2`, `HumidityRatio`) serta timeline okupansi biner `0`/`1`.
4. **Halaman Model (`/model`):** Dapat diakses dari Sidebar, menampilkan 6 kartu indikator utama sesuai Figma `node-id=13-72` dengan metrik akurat dari `UTS_PPD.ipynb` (`Decision Tree (Entropy)` — Accuracy `99.09%`), matriks konfusi, dan tabel perbandingan 5 model.
5. **Simulator 30 Detik:** Mengirim data 11 ruangan setiap 30 detik ke Backend dan 100% nilai sensor berada di dalam rentang `min`–`max` `ocupancy_dataset.csv`.
6. **MySQL, phpMyAdmin, & Docker Multi-Stage:** `docker compose up -d --build` berjalan lancar di VPS dengan `restart: always` di semua service, seluruh data tersimpan di MySQL, **phpMyAdmin** dapat login dan melihat tabel MySQL, serta setiap `Dockerfile` menggunakan multi-stage build yang ringkas.

