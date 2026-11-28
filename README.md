# Scheme Saathi (स्कीम साथी · ಸ್ಕೀಮ್ ಸಾಥಿ)

**Scheme Saathi** is a trilingual (**English**, **Hindi**, and **Kannada**) scholarship eligibility navigator for Indian students. Students can upload up to 5 supporting documents (income certificate, caste/EWS certificate, marksheet, or admission bonafide), review and edit extracted profile details with full source provenance, check deterministic eligibility across verified central scholarship schemes, ask grounded follow-up questions, and print or export a personal action plan with `.ics` calendar reminders.cloud link is  https://scheme-saathi-571245493573.asia-south1.run.app

> **Disclaimer**: Guidance only, not an official authority. Always verify final eligibility rules and active deadlines on the official government portal.

---

## Architecture Overview

1. **Strict Separation of AI Perception & Deterministic Rules**:
   - **Deterministic Eligibility Engine (`src/shared/eligibility.ts` + `src/data/schemes.json`)**: Eligibility (`Eligible`, `Possibly eligible`, `Not Eligible`) is computed **100% in deterministic TypeScript code** against verified rules in `src/data/schemes.json`. Gemini never decides or alters eligibility. Any missing or low-confidence field produces `Unknown` for rules depending on that field and `Possibly eligible` when no other rule fails.
   - **Server-Side Gemini Pipeline (`src/server/geminiService.ts` + `models.js`)**: All Gemini calls execute strictly on the Express backend using `process.env.GEMINI_API_KEY` (never exposed to browser code) with structured JSON `responseSchema` outputs and zero sampling overrides (`temperature`, `topP`, and `topK` are never set).
   - **Centralized Model Constants (`models.js`)**:
     - `DEFAULT_MODEL = "gemini-4-hydrogen"`
     - `ESCALATION_MODEL = "gemini-4-neon"`
   - **Resilience (`executeWithRetryAndEscalation`)**: Every Gemini call runs on `DEFAULT_MODEL`, retries once automatically with backoff on failure, and escalates to `ESCALATION_MODEL` before surfacing a specific classified error (`timeout`, `rate_limit`, `api_key_error`, `unreadable_file`, `wrong_document_type`, `server_error`) and a manual `Retry` button.

2. **Privacy & Upload Hardening**:
   - **In-Memory Only (`multer.memoryStorage()`)**: Uploaded files are processed once in memory and never written to disk. Document contents and personal values are never logged; server logs record only step names and error types.
   - **Magic-Byte & Duplicate Verification (`src/shared/magicBytes.ts`)**: Accepts only `image/png`, `image/jpeg`, and `application/pdf` verified by binary file signatures (max 5 MB/file, max 5 files/request) and blocks duplicate uploads (same normalized name + byte size).
   - **Code-Level Field Validation (`src/shared/validation.ts`)**: Enforces `0 <= income <= 100,000,000`, `0 <= percentage <= 100`, and strict category/course/gender/disability allowlists. Invalid or low-confidence extractions become `"unknown"` and are flagged for review.
   - **HTTP Hardening (`server.ts`)**: Protected with `helmet` and `express-rate-limit` (20 AI requests per 10 minutes per IP), plus proactive server-side official URL reachability checks (`GET /api/schemes/link-status`).

3. **Transparency & Actionability**:
   - **Rule Evidence & `"How I decided"` Panel**: Every rule displays the rule name, required value, student's value, `Pass`/`Fail`/`Unknown`, and exact document provenance (`<fileName> (<Document Type>)` or `Entered manually`), alongside a per-scheme collapsible audit drawer showing gate output, field confidence, rules applied, and models used.
   - **Grounded Q&A & Printable Action Plan**: Includes an `"Ask about my results"` assistant grounded strictly in the student's profile, rule results, and `schemes.json` (refusing out-of-scope questions with official portal links), plus a print-ready Action Plan view and RFC 5545 `.ics` deadline calendar export.

---

## Local Setup & Development

### Prerequisites
- **Node.js 22+** and `npm`
- A valid **`GEMINI_API_KEY`** from Google AI Studio

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and set your Gemini API key:
```bash
cp .env.example .env
```
Edit `.env`:
```env
GEMINI_API_KEY="your_actual_gemini_api_key"
```

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

### 4. Run Unit Tests & Typecheck
```bash
npx --yes tsx --test src/shared/logic.test.ts
npm run lint
npm run build
```
See [`TESTING.md`](./TESTING.md) for the full 11-scenario verification matrix (including synthetic sample students A/B/C, blurry scans, prompt-injection resistance, cross-document conflicts, and trilingual checks).

---

## Deploying to Google Cloud Run

Scheme Saathi includes a production-ready `Dockerfile`, `.dockerignore`, and `GET /healthz` probe endpoint with zero AI Studio-only runtime dependencies. In production (`NODE_ENV=production`), `server.ts` serves the compiled Vite bundle from `dist/` and listens on `process.env.PORT` (default `8080`).

### Option A: Deploy Directly from Source with `gcloud run deploy`
```bash
gcloud run deploy scheme-saathi \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars NODE_ENV=production \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
```
*(Or pass `--set-env-vars NODE_ENV=production,GEMINI_API_KEY="your_key"` if not using Secret Manager yet.)*

### Option B: Build & Test the Container Locally with Docker
```bash
docker build -t scheme-saathi:latest .
docker run --rm -p 8080:8080 -e GEMINI_API_KEY="your_key" scheme-saathi:latest
```
Verify container health:
```bash
curl http://localhost:8080/healthz
# {"status":"ok"}
```
