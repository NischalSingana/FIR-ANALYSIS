FROM python:3.9-slim

WORKDIR /app

# Install system dependencies (e.g., for OpenCV or other libs if needed)
# Install system dependencies (e.g., for OpenCV or other libs if needed)
RUN apt-get update && apt-get install -y \
    build-essential \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements
COPY requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Expose port (assuming 8000 based on previous context)
EXPOSE 8000

# Start the service
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
