# Stage 1: Builder - install lightweight HTTP client into isolated venv
FROM python:3.12-alpine AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Stage 2: Runtime - ultra-lightweight Alpine Python runner
FROM python:3.12-alpine AS runner

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    INTERVAL_SECONDS=30

WORKDIR /app

RUN addgroup --system --gid 1001 simgroup && \
    adduser --system --uid 1001 --ingroup simgroup --no-create-home simuser

COPY --from=builder /opt/venv /opt/venv
COPY --chown=simuser:simgroup simulator.py ./
COPY --chown=simuser:simgroup data/ocupancy_dataset.csv ./data/ocupancy_dataset.csv

USER simuser

CMD ["python", "simulator.py"]
