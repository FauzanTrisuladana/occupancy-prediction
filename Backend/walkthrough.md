# Walkthrough Praktikum Pertemuan 10 — Model Deployment (Flask)

Dokumentasi ringkas hasil pengerjaan praktikum berdasarkan [langkah-pertemuan 10.md](langkah-pertemuan%2010.md), mencakup proyek latihan (Hepatitis C) dan proyek tugas & analisis (Room Occupancy Detection) pada direktori terpisah.

---

## 1. Struktur Repositori

```text
deploy-flask/
├── .gitignore
├── walkthrough.md
├── langkah-pertemuan 10.md
├── docs/
│   ├── perintah.sh                         # Seluruh perintah terminal per checkpoint
│   ├── latihan/
│   │   ├── ocupancy_dataset.csv            # Dataset Room Occupancy (20.560 baris)
│   │   └── UTS_PPD.ipynb                   # Notebook analisis & pemodelan UTS
│   └── output/                             # Log output terminal hasil perintah tee
│       ├── 01-verify-env.txt
│       ├── 01-setup-structure.txt
│       ├── 02-latihan-train-model.txt
│       ├── 03-latihan-flask-test.txt
│       ├── 04-tugas-train-eval.txt
│       ├── 05-tugas-flask-test.txt
│       └── 06-final-verify.txt
├── latihan/                                # Proyek Latihan: Prediksi Penyakit Hepatitis C
│   ├── create_model/
│   │   ├── hcvdat0.csv
│   │   ├── train_hcv_dt.py
│   │   └── dt_model.model
│   └── web/
│       ├── app.py
│       ├── dt_model.model
│       ├── static/
│       └── templates/
└── tugas/                                  # Proyek Tugas & Analisis: Room Occupancy Detection
    ├── create_model/
    │   ├── train_occupancy.py
    │   └── occupancy_model.joblib
    └── web/
        ├── app.py
        ├── artifacts/
        │   ├── occupancy_model.joblib
        │   └── analysis_summary.json
        ├── static/
        └── templates/
```

Folder *starter* lama (`create_model/`, `web/`, termasuk aset gambar/CNN `cat_dog` dan teks yang tidak digunakan pada modul tabular) telah dibersihkan agar repositori fokus pada kedua proyek ini.

---

## 2. Environment & Dependensi

- **Python**: `Python 3.12.16` di dalam `.venv/`
- **Pustaka utama**: `Flask 3.1.3`, `scikit-learn 1.9.1`, `pandas 3.1.1`, `numpy 2.5.4`, `joblib 1.6.0` (tanpa `"tensorflow[and-gpu]"` karena tidak menggunakan GPU *dedicated* dan kedua model menggunakan `scikit-learn`).
- Log verifikasi tersimpan di [docs/output/01-verify-env.txt](docs/output/01-verify-env.txt) dan [docs/output/01-setup-structure.txt](docs/output/01-setup-structure.txt).

---

## 3. Proyek Latihan (`latihan/`) — Hepatitis C Disease Prediction

1. **Training & Serialisasi ([latihan/create_model/train_hcv_dt.py](latihan/create_model/train_hcv_dt.py))**
   - Dataset [hcvdat0.csv](latihan/create_model/hcvdat0.csv) (`615` baris -> `589` baris setelah `dropna()`).
   - Relabeling kelas target: `0` (*Blood Donor / Suspect*), `1` (*Hepatitis*), `2` (*Fibrosis*), `3` (*Cirrhosis*), serta encoding kolom `Sex` (`{'f': 0, 'm': 1}`).
   - Urutan kolom fitur disinkronkan: `['Sex', 'Age', 'ALB', 'ALP', 'ALT', 'AST', 'BIL', 'CHE', 'CHOL', 'CREA', 'GGT', 'PROT']`.
   - Model `DecisionTreeClassifier(random_state=0)` disimpan ke `dt_model.model` (in-sample accuracy `1.0000`) dan disalin ke `latihan/web/dt_model.model`.

2. **Aplikasi Flask & Pengujian ([latihan/web/app.py](latihan/web/app.py))**
   - Berjalan di `http://127.0.0.1:5000` (endpoint `/`, `/tabular/`, dan `/tabular/result/`).
   - Helper `_to_float()` dan `_encode_sex()` memastikan tipe data input dari form HTML sesuai dengan data latih.
   - **Hasil Uji (`curl`)** di [docs/output/03-latihan-flask-test.txt](docs/output/03-latihan-flask-test.txt):
     - `GET /tabular/` -> `HTTP 200`
     - `POST /tabular/result/` (`Age=30, Sex=1, ALB=39, ALP=100, ALT=28, AST=143, BIL=15, CHE=5, CHOL=4, CREA=72, GGT=400, PROT=73`) -> `HTTP 200`, prediksi **`Cirrhosis`**.

---

## 4. Proyek Tugas & Analisis (`tugas/`) — Room Occupancy Detection

1. **Training, Evaluasi 5 Model, & Pipeline ([tugas/create_model/train_occupancy.py](tugas/create_model/train_occupancy.py))**
   - Menggunakan dataset [docs/latihan/ocupancy_dataset.csv](docs/latihan/ocupancy_dataset.csv) (`20.560` baris, `0` *missing values*, distribusi kelas `0`: `15.810`, `1`: `4.750`) dan 5 fitur (`Temperature`, `Humidity`, `Light`, `CO2`, `HumidityRatio`), split 70/30 (`train=14392`, `test=6168`, `random_state=8`).
   - Hasil evaluasi pada *test set* menggunakan `Pipeline(StandardScaler + Classifier)` ([docs/output/04-tugas-train-eval.txt](docs/output/04-tugas-train-eval.txt)):

     | Model | Accuracy | Precision (Macro) | Recall (Macro) | F1-Score (Macro) |
     | :--- | :---: | :---: | :---: | :---: |
     | Logistic Regression | 0.9882 | 0.9769 | 0.9908 | 0.9836 |
     | KNN (k=10) | 0.9895 | 0.9820 | 0.9887 | 0.9853 |
     | **Decision Tree (Entropy)** | **0.9909** | **0.9882** | **0.9863** | **0.9872** |
     | Random Forest | 0.9908 | 0.9855 | 0.9886 | 0.9871 |
     | AdaBoost | 0.9887 | 0.9778 | 0.9911 | 0.9843 |

   - Model terbaik terpilih (**`Decision Tree (Entropy)`**) disimpan dalam bentuk *pipeline* ke [tugas/web/artifacts/occupancy_model.joblib](tugas/web/artifacts/occupancy_model.joblib), dan ringkasan metrik + statistik dataset disimpan ke [tugas/web/artifacts/analysis_summary.json](tugas/web/artifacts/analysis_summary.json).

2. **Dashboard Flask & Pengujian ([tugas/web/app.py](tugas/web/app.py))**
   - Berjalan di `http://127.0.0.1:5001` (`GET /` dan `POST /predict`).
   - Menampilkan ringkasan dataset, tabel perbandingan 5 model, statistik fitur, tombol preset `Preset Occupied` / `Preset Kosong`, validasi input numerik (`HTTP 400`), serta hasil prediksi dan persentase *confidence*.
   - **Hasil Uji (`curl`)** di [docs/output/05-tugas-flask-test.txt](docs/output/05-tugas-flask-test.txt):
     - `GET /` -> `HTTP 200`
     - `POST /predict` (sampel `Occupied`) -> `HTTP 200`, **`Occupied (Terisi)`** (`Confidence: 100.0%`)
     - `POST /predict` (sampel `Not Occupied`) -> `HTTP 200`, **`Not Occupied (Kosong)`** (`Confidence: 100.0%`)
     - `POST /predict` (input non-numerik `Temperature=abc`) -> `HTTP 400`

---

## 5. Cara Menjalankan Aplikasi Secara Lokal

1. **Jalankan Proyek Latihan (HCV)** — buka `http://127.0.0.1:5000/tabular/`:
   ```bash
   .venv/bin/python latihan/web/app.py
   ```
2. **Jalankan Proyek Tugas & Analisis (Occupancy)** — buka `http://127.0.0.1:5001/`:
   ```bash
   .venv/bin/python tugas/web/app.py
   ```

Seluruh perintah yang dapat dijalankan ulang tersedia pada [docs/perintah.sh](docs/perintah.sh).
