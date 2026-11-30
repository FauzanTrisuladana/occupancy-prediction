#!/usr/bin/env bash
# ==============================================================================
# DOKUMENTASI PERINTAH PRAKTIKUM PERTEMUAN 10 - MODEL DEPLOYMENT (FLASK)
# ==============================================================================

# ==============================================================================
# CHECKPOINT 1: SETUP ENVIRONMENT, PEMBERSIHAN STARTER, & STRUKTUR FOLDER
# ==============================================================================

# 1. Membuat virtual environment Python 3.12 dan menginstal dependensi (tanpa GPU)
uv venv --seed --python 3.12 .venv
.venv/bin/pip install flask numpy scikit-learn pandas joblib

# 2. Verifikasi versi Python dan paket terpasang
(.venv/bin/python --version && .venv/bin/pip list) 2>&1 | tee docs/output/01-verify-env.txt

# 3. Membuat folder terpisah (latihan & tugas), menyalin aset yang dipakai, dan menghapus folder starter lama
mkdir -p latihan/create_model latihan/web tugas/create_model tugas/web/artifacts tugas/web/templates
cp create_model/tabular/hcvdat0.csv latihan/create_model/hcvdat0.csv
cp -r web/tabular_v2/static web/tabular_v2/templates latihan/web/
cp -r web/tabular_v2/static tugas/web/
rm -rf create_model web .gitattributes

# 4. Memeriksa struktur direktori hasil pembersihan
find . -maxdepth 3 -not -path './.git*' -not -path './.venv*' | sort 2>&1 | tee docs/output/01-setup-structure.txt

# ==============================================================================
# CHECKPOINT 2: PROYEK LATIHAN (HCV) - TRAINING & SERIALISASI MODEL
# ==============================================================================

# 1. Melatih model Decision Tree pada latihan/create_model/ dan menyalin dt_model.model ke latihan/web/
.venv/bin/python latihan/create_model/train_hcv_dt.py 2>&1 | tee docs/output/02-latihan-train-model.txt
cp latihan/create_model/dt_model.model latihan/web/dt_model.model
ls -lh latihan/create_model/dt_model.model latihan/web/dt_model.model 2>&1 | tee -a docs/output/02-latihan-train-model.txt

# ==============================================================================
# CHECKPOINT 3: PROYEK LATIHAN (HCV) - APLIKASI WEB FLASK & PENGUJIAN
# ==============================================================================

# 1. Menjalankan server Flask latihan (port 5000) secara interaktif:
# .venv/bin/python latihan/web/app.py

# 2. Pengujian endpoint GET /tabular/ dan POST /tabular/result/ dengan curl
(
  .venv/bin/python latihan/web/app.py > /tmp/latihan_flask_server.log 2>&1 &
  SERVER_PID=$!
  trap "kill $SERVER_PID 2>/dev/null || true" EXIT
  for i in $(seq 1 20); do
    if curl -s -o /dev/null http://127.0.0.1:5000/tabular/; then break; fi
    sleep 0.5
  done
  echo "=== GET /tabular/ ==="
  curl -s -o /dev/null -w "HTTP_STATUS:%{http_code}\n" http://127.0.0.1:5000/tabular/
  echo "=== POST /tabular/result/ (Data Uji Panduan: Cirrhosis) ==="
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST http://127.0.0.1:5000/tabular/result/ \
    -d "age=30&sex=1&alb=39&alp=100&alt=28&ast=143&bil=15&che=5&chol=4&crea=72&ggt=400&prot=73" \
    | grep -E "Output prediction|Cirrhosis|Hepatitis|Fibrosis|Suspect Blood Donor|HTTP_STATUS" -A 1
  echo "=== Server Log ==="
  cat /tmp/latihan_flask_server.log
) 2>&1 | tee docs/output/03-latihan-flask-test.txt

# ==============================================================================
# CHECKPOINT 4: PROYEK TUGAS (OCCUPANCY) - TRAINING & EVALUASI 5 MODEL
# ==============================================================================

# 1. Melatih 5 model klasifikasi dari UTS_PPD.ipynb (ocupancy_dataset.csv), evaluasi, & simpan pipeline terbaik
.venv/bin/python tugas/create_model/train_occupancy.py 2>&1 | tee docs/output/04-tugas-train-eval.txt
ls -lh tugas/web/artifacts/ 2>&1 | tee -a docs/output/04-tugas-train-eval.txt

# ==============================================================================
# CHECKPOINT 5: PROYEK TUGAS (OCCUPANCY) - DASHBOARD FLASK & PENGUJIAN
# ==============================================================================

# 1. Menjalankan server Flask tugas (port 5001) secara interaktif:
# .venv/bin/python tugas/web/app.py

# 2. Pengujian endpoint GET / dan POST /predict (Occupied, Not Occupied, & Validasi 400)
(
  .venv/bin/python tugas/web/app.py > /tmp/tugas_flask_server.log 2>&1 &
  SERVER_PID=$!
  trap "kill $SERVER_PID 2>/dev/null || true" EXIT
  for i in $(seq 1 20); do
    if curl -s -o /dev/null http://127.0.0.1:5001/; then break; fi
    sleep 0.5
  done
  echo "=== GET / (Dashboard) ==="
  curl -s -o /dev/null -w "HTTP_STATUS:%{http_code}\n" http://127.0.0.1:5001/
  echo "=== POST /predict (Sampel Occupied = 1) ==="
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST http://127.0.0.1:5001/predict \
    -d "Temperature=23.7&Humidity=26.272&Light=585.2&CO2=749.2&HumidityRatio=0.00476416302416414" \
    | grep -E "Occupied \(Terisi\)|Not Occupied \(Kosong\)|Confidence:|Output Prediction|HTTP_STATUS" -A 1
  echo "=== POST /predict (Sampel Not Occupied = 0) ==="
  curl -s -w "\nHTTP_STATUS:%{http_code}\n" -X POST http://127.0.0.1:5001/predict \
    -d "Temperature=22.6&Humidity=25.0666666666667&Light=428.333333333333&CO2=849.333333333333&HumidityRatio=0.00424961035468154" \
    | grep -E "Occupied \(Terisi\)|Not Occupied \(Kosong\)|Confidence:|Output Prediction|HTTP_STATUS" -A 1
  echo "=== POST /predict (Validasi Input Non-Numerik -> HTTP 400) ==="
  curl -s -o /dev/null -w "HTTP_STATUS:%{http_code}\n" -X POST http://127.0.0.1:5001/predict \
    -d "Temperature=abc&Humidity=25&Light=0&CO2=420&HumidityRatio=0.004"
  echo "=== Server Log ==="
  cat /tmp/tugas_flask_server.log
) 2>&1 | tee docs/output/05-tugas-flask-test.txt

# ==============================================================================
# CHECKPOINT 6: VERIFIKASI AKHIR DOKUMENTASI & RIWAYAT GIT
# ==============================================================================

(
  echo "=== Daftar File Output Tee ==="
  ls -lh docs/output/
  echo "=== Riwayat Commit ==="
  git log --oneline -n 10
  echo "=== Status Working Tree ==="
  git status -s
) 2>&1 | tee docs/output/06-final-verify.txt





