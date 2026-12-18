FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /srv/skillmatch
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home --uid 10001 skillmatch \
    && mkdir -p storage && chown skillmatch:skillmatch storage
COPY backend/requirements.txt backend/constraints.txt ./backend/
RUN python -m pip install --no-cache-dir --only-binary=:all: -r backend/requirements.txt -c backend/constraints.txt \
    && python -m pip check
COPY scripts/fetch_model.py scripts/
ARG INCLUDE_MODEL=true
# The installer creates owner-only temporary files. The API runs as a separate user.
RUN if [ "$INCLUDE_MODEL" = "true" ]; then \
    python scripts/fetch_model.py && chmod 0444 models-cache/model.onnx models-cache/tokenizer.json; fi
COPY backend/app/ backend/app/
COPY data/ data/
COPY evaluation/results/benchmark.json evaluation/results/
ENV DATABASE_URL=sqlite:////srv/skillmatch/storage/skillmatch.db
USER skillmatch
RUN if [ "$INCLUDE_MODEL" = "true" ]; then \
    test -r models-cache/model.onnx && test -r models-cache/tokenizer.json; fi
EXPOSE 8000
HEALTHCHECK --interval=20s --timeout=5s --start-period=35s --retries=4 \
    CMD python -c "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/api/health',timeout=4)"
CMD ["python","-m","uvicorn","app.main:app","--app-dir","backend","--host","0.0.0.0","--port","8000","--no-access-log"]
