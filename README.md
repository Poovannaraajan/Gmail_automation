# Internship Intelligence & Automation System

An end-to-end automated pipeline that monitors university placement emails, uses a Large Language Model (LLM) to intelligently extract job details and required tech skills from email attachments, and visualizes the hiring trends on a sleek React BI Dashboard.

## 🏗️ Architecture

```mermaid
flowchart TD
    %% Define Styles
    classDef node fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#f8fafc;
    classDef llm fill:#4c1d95,stroke:#8b5cf6,stroke-width:2px,color:#f8fafc;
    classDef db fill:#064e3b,stroke:#10b981,stroke-width:2px,color:#f8fafc;
    classDef ui fill:#0f766e,stroke:#06b6d4,stroke-width:2px,color:#f8fafc;
    classDef aws fill:#9a3412,stroke:#f97316,stroke-width:2px,color:#f8fafc;

    %% Nodes
    A[Gmail API: Last 7 Hrs] -->|Cron: Every 6 Hrs| B("Node.js: index.js")
    S3[(AWS S3 Bucket)] -.->|Restore state/| B
    B -->|Download New JDs| C["Runner Temp: Internships/"]
    B -->|Update Queue| D[(processed / unprocessed JSON)]
    C -->|Upload New Files| S3
    D -->|Upload state/| S3

    S3 -->|"Cron: Every 24 Hrs (Only Unextracted)"| P("sync-pending-internships.js")
    P --> E("Node.js: extractBiData.js")
    E -->|pdf-parse / mammoth| F[Raw Document Text]
    F -->|Zero-Shot Prompt| G{Groq LLM API}
    G -->|Extracts Company, Role, Skills| H[(frontend/public/bi_data.json)]

    H -->|Backup| S3
    H -->|Commit & Auto-Deploy| GP[GitHub Pages]
    GP -->|fetch| I[Vite + React App]
    I --> J[Chart.js BI Dashboard]

    %% Apply Styles
    class A,B,E,F,P node;
    class G llm;
    class C,D,H db;
    class I,J,GP ui;
    class S3 aws;
```

## ✨ Features

- **Automated Email Scraping**: Continuously monitors a Gmail inbox for placement-related emails, strictly querying the last 7 hours of emails via dynamic timestamps to prevent rate limiting.
- **Local Document Parsing**: Uses native Node.js libraries (`pdf-parse`, `mammoth`) to silently rip text from downloaded `.pdf` and `.docx` attachments without needing external conversion APIs.
- **AI-Powered Data Extraction**: Leverages the Groq API (running `llama` / `qwen` models) for blazing-fast zero-shot classification to verify B.Tech CSE eligibility, extract the hiring company, the specific job role, and an array of required tech skills.
- **Amazon S3 Integration**: Persists downloaded `Internships/` documents, email tracking state (`processed_emails.json`, `unprocessed_emails.json`), and `bi_data.json` in AWS S3—downloading only unextracted files for daily BI processing.
- **GitHub Actions CI/CD & GitHub Pages**: Runs `scheduled-email-fetch.yml` every 6 hours, `scheduled-bi-extraction.yml` every 24 hours, and automatically rebuilds and publishes the dashboard to GitHub Pages whenever `bi_data.json` updates.
- **Modern React Frontend**: A completely decoupled Vite + React application that renders interactive Doughnut and Bar charts (via `react-chartjs-2`), providing instant visualization of hiring trends and "hot skills".

## 🛠️ Tech Stack

- **Backend**: Node.js, Gmail API, Groq-SDK
- **Parsing**: `pdf-parse`, `mammoth`
- **Frontend**: React.js, Vite, Chart.js, Vanilla CSS (Glassmorphism UI)
- **CI/CD & Cloud**: GitHub Actions, AWS S3, GitHub Pages (plus optional AWS EC2 deploy)

## 📁 Directory Structure

```text
.
├── .github/workflows/
│   ├── ci.yml                       # Backend & frontend CI checks across Node 20.x / 22.x
│   ├── deploy-frontend.yml          # GitHub Pages / S3 frontend deployment
│   ├── deploy-ec2.yml               # Optional SSH deployment to AWS EC2
│   ├── scheduled-email-fetch.yml    # 6-hour Gmail fetch & S3 upload
│   └── scheduled-bi-extraction.yml  # 24-hour differential S3 sync & BI extraction
├── docs/
│   └── CI_CD.md                     # GitHub Secrets, Variables, and S3 setup guide
├── Internships/                     # Downloaded JD PDFs, DOCXs, and TXTs (gitignored, stored in S3)
├── frontend/                        # Decoupled React + Vite Web Application
│   ├── public/
│   │   └── bi_data.json             # LLM JSON output (Database for frontend)
│   ├── src/
│   │   ├── App.jsx                  # Main Dashboard Logic & Fetch
│   │   └── App.css                  # Dark-mode Premium UI Styling
├── scripts/
│   ├── syntax-check.js              # Syntax check for backend files
│   └── sync-pending-internships.js  # Downloads only unextracted S3 files for BI
├── src/
│   ├── ai/
│   │   └── classifier.js            # Groq LLM extraction prompts & schemas
│   ├── bi/
│   │   └── extractBiData.js         # Reads local docs, queries LLM, updates bi_data.json
│   ├── gmail/
│   │   └── gmailClient.js           # Gmail API authentication and 7-hour queries
│   └── index.js                     # Entry point for the 6-hour email fetcher
├── test/
│   └── backend.test.js              # Node unit tests for backend & S3 sync helper
├── processed_emails.json            # Cache for processed email IDs
├── unprocessed_emails.json          # Queue for rate-limited emails
└── .env                             # Environment keys (Groq, Gmail, Ports)
```

## 🚀 Setup & Execution

### 1. Environment Variables
Copy the `.env.example` file to `.env` and fill in your credentials:
```bash
cp .env.example .env
```
Or create a `.env` file manually in the root directory:
```env
GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback

GROQ_API_KEY=your_groq_api_key
INTERNSHIP_FOLDER=./Internships
```
*(On first run, the Gmail OAuth flow will prompt you to authorize and will generate `token.json`).*

### 2. Running the Backend Extractors
```bash
# 1. Fetch recent emails and download documents
node src/index.js

# 2. Extract Data from downloaded documents to feed the BI dashboard
node src/bi/extractBiData.js
```
*Note: In cloud automation via GitHub Actions, `scheduled-email-fetch.yml` runs every 6 hours and `scheduled-bi-extraction.yml` runs every 24 hours. See [docs/CI_CD.md](docs/CI_CD.md) for required secrets and variables.*

### 3. Launching the BI Dashboard
```bash
cd frontend
npm install
npm run dev
```
Navigate to `http://localhost:5173`. Click the **Refresh Data** button to dynamically load the latest insights from `bi_data.json`.
