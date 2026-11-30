# Panduan Langkah Praktikum: Pertemuan 10 - Model Deployment (Flask)

Dokumen ini disusun berdasarkan **Modul Praktikum Penambangan Data (2025) Halaman 210–223** ([halaman 210](file:///home/fratsia/Kuliah/Semester 5/Praktikum Penambangan Data/modul/210.jpg) hingga [halaman 223](file:///home/fratsia/Kuliah/Semester 5/Praktikum Penambangan Data/modul/223.jpg)).

---

## 1. Tujuan Pembelajaran
1. Memahami konsep dasar **Model Deployment** dalam siklus hidup machine learning (*ML Lifecycle*).
2. Melakukan proses **Serialization** (penyimpanan) dan **Deserialization** (pemuatan kembali) model *Machine Learning* menggunakan pustaka `joblib` atau `pickle`.
3. Membangun layanan web (*Web Service*) sederhana menggunakan framework **Flask**.
4. Mengintegrasikan model *Machine Learning* ke dalam API/Web Service Flask sehingga mampu menerima input data baru dari pengguna dan memberikan hasil prediksi secara interaktif.

---

## 2. Dasar Teori Singkat
Dalam *Machine Learning Lifecycle*, pelatihan model yang akurat hanyalah sebagian dari proses. Agar model dapat digunakan oleh pengguna akhir atau sistem lain, model harus di-*deploy* ke lingkungan produksi.

Skema yang digunakan pada praktikum ini adalah **Client-Server Architecture via RESTful API / Web UI**:
1. **Client (Browser / Postman)** mengirim data masukan melalui HTTP Request (Form POST).
2. **Web Server (Flask)** menerima request, memproses format data masukan (konversi tipe data & penyusunan urutan fitur).
3. **Model Loading & Inference**: Flask memuat file model biner (`dt_model.model` via `joblib.load`) yang sudah dilatih sebelumnya tanpa perlu melatih ulang, lalu melakukan kalkulasi prediksi (`predict()`).
4. **Response**: Flask merender hasil prediksi kembali ke client melalui antarmuka web (`result.html`).

---

## 3. Kebutuhan Alat dan Bahan
- **Perangkat Keras**: Komputer / Laptop
- **Perangkat Lunak**:
  - Python 3 (disarankan Python 3.10 – 3.12)
  - Text Editor / IDE (VS Code / Cursor / dsb). *Catatan: Tidak disarankan menggunakan Jupyter Notebook untuk menjalankan web server Flask.*
  - Web Browser (Chrome / Firefox / Edge) atau Postman
- **Pustaka Python**:
  - `flask`
  - `pandas`
  - `numpy`
  - `scikit-learn`
  - `joblib`
  - *(Opsional)* `tensorflow` (jika menggunakan model deep learning)

---

## 4. Langkah-Langkah Percobaan Lengkap

### Langkah 0: Persiapan Lingkungan & Folder Proyek

1. **Siapkan Virtual Environment** (sangat disarankan agar pustaka tidak konflik):
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```
2. **Siapkan Struktur Folder**:
   Salin atau buat struktur folder berikut di dalam direktori kerja:
   ```text
   proyek-deployment/
   ├── create_model/
   │   └── tabular/
   │       ├── hcvdat0.csv
   │       └── ch9_tabular_save.py
   └── web/
       └── tabular_v2/
           ├── static/
           │   ├── css/
           │   └── ...
           ├── templates/
           │   ├── index.html
           │   └── result.html
           ├── tabular_api.py
           └── dt_model.model  (akan disalin setelah proses training)
   ```
   > *Catatan*: File dasar ini sudah tersedia pada folder proyek di [deploy-flask/create_model/tabular](file:///home/fratsia/Kuliah/Semester 5/Praktikum Penambangan Data/deploy-flask/create_model/tabular) dan [deploy-flask/web/tabular_v2](file:///home/fratsia/Kuliah/Semester 5/Praktikum Penambangan Data/deploy-flask/web/tabular_v2).

---

### Langkah 1: Instalasi Pustaka (Dependencies)

Jalankan perintah instalasi pustaka yang dibutuhkan di terminal:
```bash
pip install flask numpy scikit-learn pandas joblib
```
*(Jika ingin menyertakan tensorflow dengan GPU di WSL/Linux sesuai modul halaman 215)*:
```bash
pip install flask numpy scikit-learn pandas "tensorflow[and-gpu]" joblib
```

---

### Langkah 2: Pelatihan Model dan Serialisasi (*Model Training & Serialization*)

Langkah ini dilakukan untuk melatih model Decision Tree menggunakan dataset Hepatitis C (`hcvdat0.csv`) dan menyimpannya ke format file biner (`dt_model.model`).

1. Masuk ke direktori pembuatan model:
   ```bash
   cd "deploy-flask/create_model/tabular"
   # atau path sesuai direktori Anda
   ```

2. Pastikan file `ch9_tabular_save.py` memiliki kode lengkap sebagai berikut:
   ```python
   # -*- coding: utf-8 -*-
   import pandas as pd
   from sklearn import preprocessing
   from sklearn.tree import DecisionTreeClassifier
   import joblib

   # Fungsi untuk training dan export/dump model
   def dt(X, y):
       model = DecisionTreeClassifier(random_state=0)
       model = model.fit(X, y)
       filename = 'dt_model.model'
       joblib.dump(model, filename)
       print(f"Model berhasil disimpan ke: {filename}")

   if __name__ == '__main__':
       # 1. Membaca dataset
       pd.options.display.max_columns = None
       df_ori = pd.read_csv('hcvdat0.csv')
       
       # 2. Pembersihan missing value
       df_ori = df_ori.dropna()
       
       # 3. Memisahkan variabel fitur (X) dan target (y)
       df_X = df_ori.drop(['Unnamed: 0', 'Category'], axis=1)
       df_y = df_ori['Category']
       
       # 4. Relabelling class target menjadi label numerik
       df_y = df_y.replace('0=Blood Donor', 0)
       df_y = df_y.replace('0s=suspect Blood Donor', 0)
       df_y = df_y.replace('1=Hepatitis', 1)
       df_y = df_y.replace('2=Fibrosis', 2)
       df_y = df_y.replace('3=Cirrhosis', 3)
       
       # 5. Label Encoding untuk fitur kategorikal 'Sex'
       df_X_numb = df_X.drop(['Sex'], axis=1)
       le = preprocessing.LabelEncoder()
       df_X['Sex'] = le.fit_transform(df_X['Sex'])
       
       # 6. Menggabungkan kolom 'Sex' di awal dengan atribut numerik lainnya
       # Urutan kolom: ['Sex', 'Age', 'ALB', 'ALP', 'ALT', 'AST', 'BIL', 'CHE', 'CHOL', 'CREA', 'GGT', 'PROT']
       df_X_new = pd.concat([df_X['Sex'], df_X_numb], axis=1)
       
       # 7. Melatih dan menyimpan model
       print('Generate Decision Tree Model')
       dt(df_X_new, df_y)
   ```

3. Jalankan script tersebut melalui terminal:
   ```bash
   python ch9_tabular_save.py
   ```
   **Output yang diharapkan**:
   ```text
   Generate Decision Tree Model
   Model berhasil disimpan ke: dt_model.model
   ```
   File biner `dt_model.model` akan otomatis terbentuk di folder tersebut.

---

### Langkah 3: Menyalin File Model ke Direktori Aplikasi Flask

File model `dt_model.model` yang telah dilatih pada Langkah 2 harus dipindahkan/disalin ke dalam folder web Flask:
```bash
cp dt_model.model "../../web/tabular_v2/"
```
Pastikan file `dt_model.model` berada sejajar dengan file `tabular_api.py`.

---

### Langkah 4: Pembuatan Aplikasi Web Flask (`tabular_api.py`)

1. Buka folder `web/tabular_v2/`.
2. Periksa file `tabular_api.py`. Kode ini berfungsi sebagai penyedia layanan web dan inferensi model.
   Pastikan kode memuat helper konversi tipe data dan urutan kolom fitur yang sinkron dengan data latih:

   ```python
   # -*- coding: utf-8 -*-
   from typing import Optional
   import pandas as pd
   import joblib
   from flask import Flask, redirect, url_for, request, render_template

   app = Flask(__name__)

   # Endpoint Halaman Utama (Form Input)
   @app.route("/tabular/")
   def index():
       return render_template('index.html')

   # Endpoint Prediksi (Menerima POST Form & Memberikan Hasil)
   @app.route('/tabular/result/', methods=["POST"])
   def prediction_result():
       # 1. Mengambil parameter input dari Form HTML
       age = request.form.get('age')
       sex = request.form.get('sex')
       alb = request.form.get('alb')
       alp = request.form.get('alp')
       alt = request.form.get('alt')
       ast = request.form.get('ast')
       bil = request.form.get('bil')
       che = request.form.get('che')
       chol = request.form.get('chol')
       crea = request.form.get('crea')
       ggt = request.form.get('ggt')
       prot = request.form.get('prot')

       # 2. Deserialization: Memuat model biner yang telah dilatih
       filename = 'dt_model.model'
       loaded_model = joblib.load(filename)

       # 3. Helper konverter untuk memastikan tipe data sesuai
       def _to_float(x: Optional[str]) -> float:
           return float(x) if x is not None and x != '' else float('nan')

       def _encode_sex(x: Optional[str]) -> int:
           if x is None:
               return 0
           s = str(x).strip().lower()
           if s in ('m', 'male', '1', 'true'):
               return 1
           if s in ('f', 'female', '0', 'false'):
               return 0
           try:
               return int(float(s))
           except Exception:
               return 0

       sex_enc = _encode_sex(sex)

       # 4. Membuat DataFrame input sesuai URUTAN FITUR saat training
       # Urutan: 'Sex' di kolom pertama, diikuti fitur-fitur numerik
       columns_order = ['Sex', 'Age', 'ALB', 'ALP', 'ALT', 'AST', 'BIL', 'CHE', 'CHOL', 'CREA', 'GGT', 'PROT']
       df_input = pd.DataFrame(columns=columns_order)
       df_input.loc[0] = [
           sex_enc,
           _to_float(age),
           _to_float(alb),
           _to_float(alp),
           _to_float(alt),
           _to_float(ast),
           _to_float(bil),
           _to_float(che),
           _to_float(chol),
           _to_float(crea),
           _to_float(ggt),
           _to_float(prot)
       ]

       # 5. Menjalankan inferensi / prediksi
       result = loaded_model.predict(df_input)

       # 6. Pemetaan hasil numerik ke label diagnosis
       decision = 'Not defined'
       for i in result:
           int_result = int(i)
           if int_result == 0:
               decision = 'Suspect Blood Donor'
           elif int_result == 1:
               decision = 'Hepatitis'
           elif int_result == 2:
               decision = 'Fibrosis'
           elif int_result == 3:
               decision = 'Cirrhosis'
           else:
               decision = 'Not defined'

       # 7. Render hasil ke tampilan result.html
       return render_template(
           'result.html',
           age=age, sex=sex, alb=alb, alp=alp, alt=alt, ast=ast, bil=bil,
           che=che, chol=chol, crea=crea, ggt=ggt, prot=prot, status=decision
       )

   if __name__ == "__main__":
       # Menjalankan server WSGI Flask lokal pada port 5000
       app.run(host='127.0.0.1', port=5000, debug=True)
   ```

---

### Langkah 5: Menjalankan Server Flask & Menguji Hasil Prediksi

1. Masuk ke direktori web Flask:
   ```bash
   cd "deploy-flask/web/tabular_v2"
   ```
2. Jalankan aplikasi Flask:
   ```bash
   python tabular_api.py
   ```
   *Atau menggunakan perintah CLI Flask*:
   ```bash
   flask --app tabular_api run
   ```
   Terminal akan menampilkan output WSGI server:
   ```text
   * Serving Flask app 'tabular_api'
   * Debug mode: on
   * Running on http://127.0.0.1:5000
   ```

3. **Uji Antarmuka Web**:
   - Buka browser dan arahkan ke alamat URL: **`http://127.0.0.1:5000/tabular/`**
   - Anda akan melihat halaman antarmuka formulir input pasien (*Disease Prediction Form*).
   - Masukkan nilai uji contoh (misal: Age: 30, Sex: m/1, ALB: 39, ALP: 100, ALT: 28, AST: 143, BIL: 15, CHE: 5, CHOL: 4, CREA: 72, GGT: 400, PROT: 73).
   - Klik tombol **Submit**.
   - Halaman akan beralih ke endpoint **`/tabular/result/`** yang menampilkan rincian data input beserta diagnosa prediksi dari model (misalnya: `Cirrhosis`).

---

## 5. Tugas & Analisis Praktikum (Halaman 222)
Sesuai instruksi pada modul subbab 10.5:
> **"Silakan menggunakan dataset dari proyek kelompok untuk melakukan pelatihan model, kemudian buatlah dashboard dengan Flask. Setelah itu, buatlah laporan praktikumnya."**

Langkah yang harus dilakukan untuk Tugas Praktikum:
1. Ambil dataset yang digunakan pada **proyek kelompok** Anda.
2. Lakukan tahapan preprocessing, pemilihan fitur, dan pelatihan model terbaik yang telah disepakati di kelompok.
3. Simpan (*export/dump*) model terlatih menggunakan `joblib.dump()`.
4. Rancang antarmuka formulir input web sesuai fitur-fitur dataset kelompok Anda pada template Flask.
5. Bangun API/endpoint Flask untuk menerima input, memuat model, dan menampilkan hasil prediksi/dashboard.
6. Dokumentasikan arsitektur, potongan kode, tangkapan layar pengujian, serta analisis hasil ke dalam laporan praktikum.

---

## 6. Poin Kritis & Troubleshooting
- **Konsistensi Environment (Scikit-Learn Version)**: Pastikan versi pustaka `scikit-learn` saat melatih model sama persis dengan versi pada environment Flask saat menjalankan `joblib.load()`. Perbedaan versi library mayor sering menimbulkan peringatan `InconsistentVersionWarning` atau error deserialization.
- **Urutan Fitur (*Feature Ordering*)**: Pada model Scikit-Learn (Decision Tree), posisi indeks kolom sangat penting. Pastikan urutan kolom di `df_input` pada `tabular_api.py` persis sama dengan `df_X_new` pada script training `ch9_tabular_save.py`.
- **Tipe Data Input**: Data yang diambil dari `request.form.get()` bertipe string (`str`). Data harus dikonversi ke numerik (`float` atau `int`) sebelum diserahkan ke model agar tidak menghasilkan `ValueError`.
