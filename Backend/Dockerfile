# Stage 1: Builder - install Python dependencies into isolated virtualenv
FROM python:3.12-slim AS builder

WORKDIR /build

COPY requirements.txt .
RUN python -m venv /opt/venv && \
    /opt/venv/bin/pip install --no-cache-dir --disable-pip-version-check -r requirements.txt

# Stage 2: Runtime - minimal clean image without build/pip caches
FROM python:3.12-slim AS runner

WORKDIR /app

RUN groupadd --system --gid 1001 appgroup && \
    useradd --system --uid 1001 --gid appgroup --no-create-home appuser

COPY --from=builder /opt/venv /opt/venv
COPY --chown=appuser:appgroup config.py db.py ml_service.py seed.py grafik_service.py app.py ./
COPY --chown=appuser:appgroup artifacts ./artifacts

USER appuser
EXPOSE 8009

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD ["/opt/venv/bin/python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8009/health', timeout=3)"]

CMD ["/opt/venv/bin/python", "-B", "-u", "-m", "gunicorn", "--worker-class", "gthread", "--workers", "1", "--threads", "64", "--bind", "0.0.0.0:8009", "--timeout", "60", "app:app"]
