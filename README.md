# Scheme Saathi (स्कीम साथी · ಸ್ಕೀಮ್ ಸಾಥಿ)

**Gemini reads and explains. Code decides.**

Scheme Saathi is a trilingual (**English**, **Hindi**, **Kannada**) scholarship eligibility navigator for Indian students. A student uploads their supporting documents, reviews and confirms what the AI extracted, and gets a transparent breakdown of scholarships they are **Eligible**, **Possibly eligible**, or **Not eligible** for—complete with rule-by-rule evidence, document provenance, missing document checklists, deadlines, and official portal links.

**Live Demo (Google Cloud Run):** https://scheme-saathi-571245493573.asia-south1.run.app

> **Disclaimer:** Guidance only, not an official authority. This is a hackathon prototype. Always verify final eligibility rules and active deadlines on the official government portal before applying.

Built for the **Google Gemini 4 Sprints** (*AI for India / Open Innovation*) using the Gemini API, Google AI Studio, and Google Cloud Run.

---

## Quick 60-Second Walkthrough (For Judges)

No personal documents needed—synthetic demo certificates run through the **exact same live server-side Gemini gate and extraction pipeline** as real uploads:

1. Open the [live demo](https://scheme-saathi-571245493573.asia-south1.run.app) and switch between **English**, **हिन्दी**, and **ಕನ್ನಡ** in the top-right selector at any step.
2. Under **Load sample student — SYNTHETIC SAMPLE DATA**, click **Student B — Borderline ("Possibly eligible")** (or **Student A — Clearly Eligible**).
3. Watch parallel per-file status streaming (`Reading` → `Done`), then click **Continue to Review**.
4. Inspect how smudged/unreadable marks and missing disability status are flagged as `unknown` rather than guessed, edit any field if desired, and click **Check Eligible Schemes**.
5. Explore the **Eligible / Possibly eligible / Not eligible** tabs, open **"How I decided"** on any card to inspect the gate output, field confidence, deterministic rules, and model used, ask a question in **"Ask about my results"**, or click **Print Action Plan** / **Export Deadlines (.ics)**.

---

## The Problem

Government scholarship rules in India are spread across dozens of portals, written in dense administrative English, and strict about income caps, categories, course levels, and supporting certificates. Students frequently cannot tell which schemes fit them, why they were filtered out, which certificates they still need, or when applications close—missing financial support they genuinely qualify for.

## The Solution

1. **Upload (or try synthetic sample data):** Upload up to 5 documents (income certificate, caste/EWS certificate, marksheet, or admission bonafide), pick one of three labelled synthetic sample students (`A`, `B`, `C`), or skip straight to manual entry.
2. **Gate and extract:** Gemini checks each uploaded file in parallel to verify it is a legible scholarship-related document, then extracts structured profile fields alongside confidence levels and source document names.
3. **Review and resolve conflicts:** The student inspects every extracted value, edits any mistake, and explicitly chooses which document to trust if two certificates report different values (for example, conflicting family incomes). **The student stays in control.**
4. **Deterministic eligibility check:** Pure TypeScript rules compare the confirmed profile against verified scheme criteria in `schemes.json` and classify each scheme as **Eligible**, **Possibly eligible**, or **Not eligible**.
5. **Understand and act:** Gemini generates plain-language explanations and personalized next steps in English, Hindi, or Kannada. Students can ask grounded follow-up questions, print a clean action plan, and export `.ics` calendar reminders.

---

## Key Features

- **Trilingual end-to-end UX:** Full interface, scheme rules, AI explanations, grounded Q&A, and printable action plans in **English**, **Hindi (हिन्दी)**, and **Kannada (ಕನ್ನಡ)**.
- **Parallel multi-document streaming:** Processes up to 5 files concurrently over streaming NDJSON with live per-file statuses (`Waiting`, `Reading`, `Done`, `Could not read`, `Wrong type`) and individual retry controls.
- **Cross-document conflict resolution:** Detects when two uploaded documents report different values for the same field, displays both values with their source filenames, and requires the student to choose before evaluation runs.
- **Rule-level evidence & provenance:** Every rule row shows the rule name, required threshold, student's value, `Pass` / `Fail` / `Unknown` badge, and exact provenance (`<filename> (<Document Type>)` or `Entered manually`).
- **Collapsible "How I decided" audit panel:** Per-scheme transparency drawer showing document gate results, extracted fields with confidence, deterministic rule evaluations, and which Gemini model handled each stage.
- **Honest uncertainty ("Possibly eligible"):** Missing or low-confidence fields become `unknown` instead of hallucinated guesses; if no other rule fails, the scheme surfaces under **Possibly eligible** with clear verification steps.
- **Three real-pipeline synthetic sample students:**
  - **Student A:** Clearly eligible for multiple scholarships.
  - **Student B:** Borderline profile with smudged percentage and missing PwD status to demonstrate `Possibly eligible`.
  - **Student C:** Above income/eligibility thresholds for most schemes.
- **Grounded "Ask about my results" assistant:** Answers strictly from the student's confirmed profile, deterministic rule outputs, and `schemes.json`—and directs out-of-scope questions to official portals.
- **Official portal health check & live status lookup:** Automatically checks official URLs so slow or unreachable portals show a warning instead of opening a blank tab, plus an optional **"Check official page"** lookup clearly badged *"Suggested update, not verified"* that never alters eligibility rules.
- **Printable Action Plan & `.ics` reminders:** Print-optimized summary of eligible/borderline schemes, required document checklists, verification dates, and RFC 5545 calendar export.

---

## Architecture Overview

### 1. Strict separation between AI perception and deterministic rules
- **Deterministic eligibility engine (`src/shared/eligibility.ts` + `src/data/schemes.json`):** Eligibility across 7 central scholarship schemes (NSP Central Sector, AICTE Pragati, AICTE Saksham, PM-YASASVI, Post-Matric SC, Post-Matric ST, and UGC National PG Merit) is computed **100% in deterministic TypeScript**. Gemini never decides or overrides eligibility.
- **Server-side Gemini pipeline (`src/server/geminiService.ts`, `models.js`):** All Gemini calls run on the Express server using `process.env.GEMINI_API_KEY`. The API key never appears in browser code. Every structured call enforces `responseSchema` JSON output, and no sampling parameters (`temperature`, `topP`, `topK`) are set.
- **Centralized model constants (`models.js`):**
  - `DEFAULT_MODEL = "gemini-4-hydrogen"` — primary model for document gating, field extraction, trilingual explanations, official-page status extraction, and grounded Q&A.
  - `ESCALATION_MODEL = "gemini-4-neon"` — automatic escalation fallback for difficult documents or transient model failures.
- **Automatic retry & escalation (`executeWithRetryAndEscalation`):** Each Gemini call runs on `DEFAULT_MODEL`, retries once automatically with backoff on failure, and escalates to `ESCALATION_MODEL` before surfacing a specific classified error (`timeout`, `rate_limit`, `api_key_error`, `unreadable_file`, `wrong_document_type`, `server_error`) with a manual **Retry** button.

### 2. Privacy and upload hardening
- **Zero disk persistence (`multer.memoryStorage()`):** Uploaded files exist only in memory for the duration of a single request and are never saved to disk or cloud storage. Server logs record only step names and classified error types—never document contents or extracted personal data.
- **Binary signature & duplicate checks (`src/shared/magicBytes.ts`):** Accepts only `image/png`, `image/jpeg`, and `application/pdf` verified via magic bytes (not file extensions or browser MIME headers). Enforces max 5 MB per file, max 5 files per request, and blocks duplicate uploads (matching normalized filename and byte size).
- **Code-level field validation (`src/shared/validation.ts`):** Enforces `0 <= income <= 100,000,000`, `0 <= percentage <= 100`, and strict allowlists for `category`, `course_level`, `gender`, and `disability`. Out-of-range or low-confidence values are coerced to `unknown` and flagged on the Review screen.
- **Prompt-injection resistance:** All text inside uploaded certificates is treated strictly as untrusted data, never instructions, and only schema-validated primitives reach the deterministic rules engine.
- **HTTP & SSRF hardening (`server.ts`):** Configured with `helmet` security headers, `express-rate-limit` (20 AI requests per 10 minutes per IP), and strict official-host allowlisting on server-side URL checks.

### 3. Request flow

```text
Browser (React 19 + Vite + Tailwind CSS)
  │
  ├── Step 1: Upload files (or synthetic PNGs) ──► POST /api/documents/analyze (streaming NDJSON)
  │                                                  ├─ Magic-byte, 5 MB size & duplicate checks (in memory)
  │                                                  ├─ Gemini 4 Hydrogen: Document Gate + Field Extraction
  │                                                  │    └─ Auto-retry once ─► escalate to Gemini 4 Neon
  │                                                  └─ Code validation + cross-document conflict detection
  │
  ├── Step 2: Student reviews, edits & resolves any conflicts in the browser
  │
  └── Step 3: Confirm profile ───────────────────► POST /api/eligibility/evaluate
                                                     ├─ Deterministic TypeScript rules + schemes.json
                                                     │    └─ Eligible / Possibly eligible / Not eligible
                                                     └─ Gemini 4 Hydrogen: Trilingual explanations & action plan
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons |
| Backend | Node.js 22, Express, TypeScript (`tsx` in dev, native Node 22 TS execution in prod) |
| AI | Google Gen AI SDK (`@google/genai`) — `gemini-4-hydrogen` & `gemini-4-neon` |
| Development | Google AI Studio |
| Cloud & Hosting | Google Cloud Run, Cloud Build, Artifact Registry, Secret Manager |
| Security & Testing | `helmet`, `express-rate-limit`, in-memory `multer`, `node:test` unit suite |

---

## Project Structure

```text
server.ts                          Express API, NDJSON streaming, rate limiting, static hosting
models.js / models.d.ts            Single source of truth for DEFAULT_MODEL and ESCALATION_MODEL
src/
  server/geminiService.ts          Server-only Gemini calls, schemas, retry + escalation wrapper
  shared/
    eligibility.ts                 Deterministic scholarship rules engine (zero AI calls)
    validation.ts                  Field bounds, allowlists, confidence & conflict merging
    magicBytes.ts                  PNG/JPEG/PDF binary signature & duplicate checks
    icsGenerator.ts                RFC 5545 .ics calendar export for scheme deadlines
    logic.test.ts                  9 unit tests covering rules, validation, signatures & retries
  data/schemes.json                7 central schemes with trilingual copy, deadlines & source URLs
  components/
    UploadStep.tsx                 Privacy notice, sample student picker, drag-drop & file statuses
    ReviewStep.tsx                 Editable profile form, confidence badges & conflict resolver
    ResultsStep.tsx                Result tabs, rule evidence, "How I decided" drawer & link checks
    GroundedChatPanel.tsx          Grounded "Ask about my results" follow-up Q&A
    PrintableActionPlan.tsx        Print-ready checklist & application roadmap
  utils/sampleDemoDocs.ts          Client-side synthetic certificate PNG generator (Students A/B/C)
  i18n/translations.ts             Complete English, Hindi, and Kannada UI dictionary
Dockerfile                         Production Node 22 container for Google Cloud Run
TESTING.md                         11 end-to-end verification scenarios & test report
```

---

## Local Setup and Development

### Prerequisites
- **Node.js 22.6+** and `npm` (Node 22.6+ is required if running `npm start` directly via native TypeScript stripping)
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/api-keys)

### 1. Install dependencies
```bash
npm install --legacy-peer-deps
```
*(Note: `--legacy-peer-deps` resolves an optional `esbuild` peer range mismatch in `vite@8`; the `Dockerfile` already includes this flag automatically.)*

### 2. Configure environment variables
```bash
cp .env.example .env
```
Open `.env` and set your Gemini API key:
```env
GEMINI_API_KEY="your_actual_gemini_api_key"
```
Never commit `.env` (it is ignored via `.gitignore`).

### 3. Start the development server
```bash
npm run dev
```
Open http://localhost:3000.

### 4. Run unit tests, typecheck, and production build
```bash
npx --yes tsx --test src/shared/logic.test.ts
npm run lint
npm run build
```
See [`TESTING.md`](./TESTING.md) for the 11 documented verification scenarios (blurry photos, spoofed file signatures, oversized uploads, duplicate blocking, conflicting income certificates, prompt-injection text inside a certificate, Sample Students A/B/C, retry + escalation behavior, and English/Hindi/Kannada checks).

---

## Deploying to Google Cloud Run

The repository includes a production `Dockerfile`, `.dockerignore`, and a `GET /healthz` health check endpoint with no AI Studio-only runtime dependencies. When `NODE_ENV=production`, `server.ts` serves the compiled Vite bundle from `dist/` and listens on `process.env.PORT` (default `8080`).

### Option A: Deploy from source with `gcloud` (recommended)

1. **Select your Google Cloud project and enable required APIs:**
```bash
gcloud config set project YOUR_PROJECT_ID
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com
```

2. **Store your Gemini API key in Secret Manager** (input is hidden so it never appears in shell history):
```bash
read -s -p "Paste Gemini API key, then press Enter: " K
printf '%s' "$K" | gcloud secrets create gemini-api-key --data-file=-
unset K
```
*(If `gemini-api-key` already exists, update it with `printf '%s' "$K" | gcloud secrets versions add gemini-api-key --data-file=-` instead.)*

3. **Grant the Cloud Run service account access to read the secret:**
```bash
PROJECT_NUMBER=$(gcloud projects describe YOUR_PROJECT_ID --format='value(projectNumber)')
gcloud secrets add-iam-policy-binding gemini-api-key \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

4. **Build and deploy to Cloud Run:**
```bash
gcloud run deploy scheme-saathi \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --max-instances 3 \
  --memory 1Gi \
  --set-env-vars NODE_ENV=production \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```
`--allow-unauthenticated` makes the web app publicly reachable for live judging, while `--max-instances 3` caps concurrency to protect API quota and billing.

### Option B: Build and verify the container locally with Docker
```bash
docker build -t scheme-saathi:latest .
docker run --rm -p 8080:8080 -e GEMINI_API_KEY="your_actual_gemini_api_key" scheme-saathi:latest
```
Verify the health probe:
```bash
curl http://localhost:8080/healthz
# {"status":"ok"}
```

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Server-side Gemini API key (never exposed to the client) |
| `NODE_ENV` | No | Set to `production` in Docker/Cloud Run to serve `dist/` and listen on `PORT` |
| `PORT` | No | HTTP port in production (set automatically by Cloud Run; defaults to `8080` in prod, `3000` in dev) |

---

## Known Limitations

- **Curated scheme catalog:** Currently covers 7 central government scholarships in `src/data/schemes.json`. Rules and deadlines change each academic cycle—every card displays its `Rules last verified` date and links directly to the official portal.
- **Document scan quality:** Extraction accuracy depends on image/PDF clarity; smudged or missing fields are intentionally marked `unknown` for student review rather than guessed.
- **External portal latency:** Live official-page checks depend on government websites being reachable and responsive at request time.
- **Stateless prototype by design:** No user accounts, saved sessions, or database storage—uploads are processed once in memory for privacy. Use the built-in synthetic sample students during public demos.

---

## Author & License

Built by **Sahil Hirole** for the **Google Gemini 4 Sprints**.  
Licensed under the **Apache-2.0 License**.

*Gemini reads and explains. Code decides.*
