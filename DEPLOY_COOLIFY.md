# How to Deploy on Coolify

This project is configured to be deployed on Coolify using **Docker Compose**.

## Prerequisites

1.  A Coolify instance running.
2.  This repository pushed to a Git provider (GitHub/GitLab/etc).
3.  A PostgreSQL database (provisioned via Coolify or external).
4.  Cloudflare R2 Bucket credentials.
5.  Groq or OpenRouter API keys.
6.  Google Service Account JSON for Vision API.

## Step-by-Step Deployment

### 1. Create a New Project in Coolify

1.  Go to your Coolify Dashboard.
2.  Click **+ New Resource**.
3.  Select **Git Repository** (or "Public Repository" if it's public).
4.  Select your repository and branch (e.g., `main`).

### 2. Configuration

Coolify will detect the `docker-compose.yml` file.

1.  Select **Docker Compose** as the build pack if asked.
2.  Go to the **Configuration** tab of the new resource.
3.  You need to set the following **Environment Variables** in Coolify:

#### Backend Services Variables

| Variable               | Description                                                                                                    |
| :--------------------- | :------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`         | Check your Postgres service in Coolify for the connection string (e.g. `postgresql://user:pass@host:5432/db`). |
| `R2_ACCOUNT_ID`        | Cloudflare Account ID.                                                                                         |
| `R2_ACCESS_KEY_ID`     | Cloudflare R2 Access Key ID.                                                                                   |
| `R2_SECRET_ACCESS_KEY` | Cloudflare R2 Secret Access Key.                                                                               |
| `R2_BUCKET_NAME`       | Name of your R2 bucket (e.g., `fir-analysis-pdfs`).                                                            |
| `R2_PUBLIC_URL`        | (Optional) Public URL for the bucket (e.g., `https://pub-xxxx.r2.dev`).                                        |
| `GROQ_KEY_1`           | Your Groq API Key.                                                                                             |

#### AI Service Variables

| Variable                  | Description                                                                                                                                              |
| :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CREDENTIALS_JSON` | **CRITICAL**: Open `ai_service/google_credentials.json` on your local machine, copy the **entire content**, and paste it as the value for this variable. |

#### Frontend Variables

| Variable              | Description                                                                                                                                                                                                                                        |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | The public URL where your **backend** will be accessible. In Coolify, you must assign a domain to the `backend` service (e.g., `https://api.yourdomain.com`). Use that URL here. **Note**: If you change this URL, you must redeploy the frontend. |

### 3. Exposing Ports & Domains

In Coolify, you need to map domains to the services defined in `docker-compose.yml`:

1.  **Frontend**: Map your main domain (e.g., `https://yourdomain.com`) to the `frontend` service (Port `3000`).
2.  **Backend**: Map your API domain (e.g., `https://api.yourdomain.com`) to the `backend` service (Port `5001`).
3.  **AI Service**: Internal only. No need to expose publicly unless debugging (Port `8000`).

### 4. Deploy

Click **Deploy**. Coolify will build the images and start the services.

## Troubleshooting

- **"Google credentials not found"**: Ensure you copied the JSON content correctly into `GOOGLE_CREDENTIALS_JSON` variable.
- **"Database not configured"**: Ensure `DATABASE_URL` is correct and the database is running.
- **Frontend API Errors**: Check that `NEXT_PUBLIC_API_URL` points to the valid https URL of the backend, not `localhost` or `http://backend:5001`.
