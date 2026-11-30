# Stage 1: Builder - install lightweight HTTP client into isolated venv
FROM python:3.12-alpine AS builder

WORKDIR /build

COPY requirements.txt .
RUN python -m venv /opt/venv && \
    /opt/venv/bin/pip install --no-cache-dir --disable-pip-version-check -r requirements.txt

# Stage 2: Runtime - ultra-lightweight Alpine Python runner
FROM python:3.12-alpine AS runner

WORKDIR /app

RUN addgroup --system --gid 1001 simgroup && \
    adduser --system --uid 1001 --ingroup simgroup --no-create-home simuser

COPY --from=builder /opt/venv /opt/venv
COPY --chown=simuser:simgroup simulator.py ./
COPY --chown=simuser:simgroup data/ocupancy_dataset.csv ./data/ocupancy_dataset.csv

USER simuser

CMD ["/opt/venv/bin/python", "-B", "-u", "simulator.py"]
