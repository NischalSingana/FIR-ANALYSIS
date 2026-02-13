# FIR Analysis System (AI-Powered)

This project is a full-stack web application designed to analyze road accident FIR documents (PDFs). It uses OCR and NLP to extract structured data from typed and scanned documents (English + Telugu) and provides an analytics dashboard.

## Tech Stack

- **Frontend**: Next.js (App Router), Tailwind CSS, Recharts
- **Backend**: Node.js, Express, PostgreSQL
- **AI Service**: Python, FastAPI, Tesseract OCR, SpaCy, Google Vision (Fallback)

## Project Structure

- `frontend/`: Next.js web application
- `backend/`: Node.js API server
- `ai_service/`: Python FastAPI service for OCR/NLP
- `database/`: SQL schema and migration scripts

---

## Setup Instructions

### 1. Database Setup (PostgreSQL)

1.  Ensure PostgreSQL is installed and running.
2.  Create a database named `fir_db`.
3.  Run the schema script:
    ```bash
    psql -U postgres -d fir_db -f database/schema.sql
    ```

### 2. Backend Setup (Node.js)

1.  Navigate to `backend/`:
    ```bash
    cd backend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Create a `.env` file in `backend/` with the following:
    ```env
    PORT=5000
    DB_USER=postgres
    DB_PASSWORD=your_password
    DB_HOST=localhost
    DB_NAME=fir_db
    DB_PORT=5432
    AI_SERVICE_URL=http://localhost:8000/process_fir
    ```
4.  Start the server:
    ```bash
    npm start
    ```

### 3. AI Service Setup (Python)

1.  Navigate to `ai_service/`:
    ```bash
    cd ai_service
    ```
2.  Create a virtual environment and activate it:
    ```bash
    python -m venv venv
    source venv/bin/activate  # On Windows: venv\Scripts\activate
    ```
3.  Install dependencies:
    ```bash
    pip install -r requirements.txt
    ```
4.  Install Tesseract OCR (System dependency):
    - **Mac**: `brew install tesseract`
    - **Ubuntu**: `sudo apt install tesseract-ocr`
    - **Windows**: Download installer from GitHub.
5.  Start the service:
    ```bash
    python main.py
    ```

### 4. Frontend Setup (Next.js)

1.  Navigate to `frontend/`:
    ```bash
    cd frontend
    ```
2.  Install dependencies:
    ```bash
    npm install
    # Important: Install missing UI/Chart libraries
    npm install lucide-react recharts axios
    ```
3.  Start the development server:
    ```bash
    npm run dev
    ```
4.  Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Features

- **Upload FIR**: Drag and drop PDF files.
- **AI Processing**: Automatically extracts Date, Location, Severity, Victims, etc.
- **Dashboard**: Visualize accident hotspots, severity analysis, and time trends.
- **Search**: Filter FIRs by various criteria.
