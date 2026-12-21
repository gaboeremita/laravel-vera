FROM python:3.14-slim

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --root-user-action=ignore -r /app/requirements.txt

COPY runner.py /app/runner.py

# One thread for each calculation, since a container gets one CPU and few processes.
ENV OPENBLAS_NUM_THREADS=1 PYTHONWARNINGS=ignore

USER 65534:65534
WORKDIR /tmp
