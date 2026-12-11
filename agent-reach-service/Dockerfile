FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
RUN useradd --create-home reach
COPY server.py .
USER reach
ENV PORT=8080
EXPOSE 8080
CMD ["python", "server.py"]
