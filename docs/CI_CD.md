# CI/CD Guide

This repository uses GitHub Actions for continuous integration, deployment, and scheduled data extraction.

## Workflows Overview

| Workflow | File | Triggers | Purpose |
| --- | --- | --- | --- |
| **CI** | `.github/workflows/ci.yml` | `push` / `pull_request` to `main`, manual | Backend syntax & `node --test` across Node `20.x` & `22.x`, frontend `oxlint` & `vite build` across `20.x` & `22.x`, and `npm audit --audit-level=high`. |
| **Deploy Frontend** | `.github/workflows/deploy-frontend.yml` | `push` to `main` (`frontend/**`), manual | Builds `frontend/` and deploys to GitHub Pages and/or AWS S3. |
| **Deploy Backend to AWS EC2** | `.github/workflows/deploy-ec2.yml` | `push` to `main` (`src/**`, `package*.json`), manual | SSHs into EC2, fast-forward pulls `main`, runs `npm ci --omit=dev`, and runs `npm run check`. |
| **Scheduled Email Fetch** | `.github/workflows/scheduled-email-fetch.yml` | Every 6 hours (`0 */6 * * *`), manual | Restores email state from S3, runs `src/index.js` (7-hour lookback), and uploads new `Internships/` files + state JSONs to S3. |
| **Scheduled BI Extraction** | `.github/workflows/scheduled-bi-extraction.yml` | Every 24 hours (`15 0 * * *`), manual | Downloads only unextracted `Internships/` files from S3, runs `src/bi/extractBiData.js`, uploads `bi_data.json` to S3, commits `frontend/public/bi_data.json`, and auto-redeploys GitHub Pages if changed. |

---

## GitHub Variables & Secrets

Configure these under **GitHub Repository → Settings → Secrets and variables → Actions**.

### 1. Frontend Deployment (`deploy-frontend.yml`)

#### Option A: GitHub Pages
1. In **Settings → Pages**, set **Source** to **GitHub Actions**.
2. Add **Repository Variable**:
   - `ENABLE_GITHUB_PAGES` = `true`
3. On deploy, the workflow sets `VITE_BASE_PATH=/<repo-name>/` so `App.jsx` fetches `${import.meta.env.BASE_URL}bi_data.json` cleanly under subpaths.

#### Option B: AWS S3 Static Hosting
Add **Repository Variables**:
- `AWS_S3_BUCKET` = `<your-s3-bucket-name>`
- `AWS_REGION` = `ap-south-1` (optional; defaults to `ap-south-1`)

Add **Repository Secrets**:
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`

> **Vercel / Netlify alternative:** If you prefer Vercel or Netlify, connect the GitHub repository in their dashboard with Root Directory set to `frontend`, Build Command `npm run build`, and Output Directory `dist` (no `VITE_BASE_PATH` needed).

---

### 2. Backend Deployment to AWS EC2 (`deploy-ec2.yml`)

Add **Repository Variables**:
- `EC2_DEPLOY_ENABLED` = `true`
- `EC2_APP_DIR` = `~/Gmail_automation` (optional; path to cloned repo on EC2)
- `EC2_PORT` = `22` (optional)

Add **Repository Secrets**:
- `EC2_HOST` — EC2 public IP or hostname
- `EC2_USER` — SSH username (e.g., `ubuntu` or `ec2-user`)
- `EC2_SSH_KEY` — Private SSH key contents (`.pem`)

Ensure `.env` and `token.json` already exist on the EC2 instance inside `EC2_APP_DIR`, along with your EC2 cron entries for `node src/index.js` and `node src/bi/extractBiData.js`.

---

### 3. Scheduled Workflows & S3 Data Storage (`scheduled-email-fetch.yml` & `scheduled-bi-extraction.yml`)

Add **Repository Variable**:
- `SCHEDULED_PIPELINE_ENABLED` = `true`

Add **Repository Secrets**:
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `GROQ_API_KEY`
- `GMAIL_TOKEN_JSON` — Full JSON contents of your local `token.json`

#### Storing `Internships/`, state files, and `bi_data.json` in AWS S3
To permanently store downloaded PDFs/DOCXs (`Internships/`), email state (`processed_emails.json`, `unprocessed_emails.json`), and `bi_data.json` in an S3 bucket:

1. Add **Repository Variables**:
   - `AWS_DATA_S3_BUCKET` = `<your-s3-bucket-name>` *(use `AWS_DATA_S3_BUCKET` instead of `AWS_S3_BUCKET` if your frontend stays on GitHub Pages and S3 is only for storage)*
   - `AWS_REGION` = `ap-south-1` *(optional; defaults to `ap-south-1`)*
2. Add **Repository Secrets**:
   - `AWS_ACCESS_KEY_ID`
   - `AWS_SECRET_ACCESS_KEY`

How the two schedules coordinate through S3:
- **`scheduled-email-fetch.yml` (every 6 hours):** Restores only `s3://<bucket>/state/` (`processed_emails.json` & `unprocessed_emails.json`), fetches emails from the last **7 hours** (`GMAIL_LOOKBACK_HOURS=7`), and uploads newly downloaded attachments to `s3://<bucket>/Internships/` plus updated `state/`.
- **`scheduled-bi-extraction.yml` (every 24 hours at `00:15 UTC`):** Lists `s3://<bucket>/Internships/`, downloads only files missing from `frontend/public/bi_data.json` via `scripts/sync-pending-internships.js`, runs `src/bi/extractBiData.js`, uploads `s3://<bucket>/bi_data.json`, commits `frontend/public/bi_data.json`, and calls `deploy-frontend.yml` via `workflow_call` to redeploy GitHub Pages if `bi_data.json` changed.

> [!IMPORTANT]
> **Google OAuth Refresh Token Expiry:** If your Google Cloud OAuth Consent Screen is in **Testing** status, refresh tokens expire after **7 days**. Publish the app to **Production** (or re-authorize and update `GMAIL_TOKEN_JSON` periodically) for long-running headless schedules.

---

## Local Verification Commands

```bash
# Backend checks & tests
npm run check
npm test

# Frontend lint & build
cd frontend
npm run lint
npm run build
```
