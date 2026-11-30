# Occupancy Sensor Simulator

Layanan simulator IoT yang mengirimkan data 5 fitur lingkungan (`Temperature`, `Humidity`, `Light`, `CO2`, `HumidityRatio`) untuk setiap ruangan terpantau ke Backend setiap **30 detik**.

## Jaminan Rentang Data
Seluruh nilai yang dibangkitkan bersumber dari `data/ocupancy_dataset.csv` dan di-`clamp` secara ketat agar selalu berada di dalam batas `[min, max]` dataset asli.

## Environment Variables
- `BACKEND_URL`: URL base Backend Flask (default: `http://backend:8000`)
- `INTERVAL_SECONDS`: Interval pengiriman per siklus dalam detik (default: `30`)
- `DATASET_PATH`: Path file CSV dataset (default: `data/ocupancy_dataset.csv`)
- `TZ`: Timezone timestamp (default: `Asia/Jakarta`)
