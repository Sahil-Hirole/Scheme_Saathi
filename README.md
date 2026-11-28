# Scheme Saathi (स्कीम साथी · ಸ್ಕೀಮ್ ಸಾಥಿ)

**Gemini reads and explains. Code decides.**

Scheme Saathi is a trilingual (**English**, **Hindi**, **Kannada**) scholarship eligibility navigator for Indian students. A student uploads their documents, reviews what the AI extracted, and gets a clear list of scholarships they are eligible for, possibly eligible for, or not eligible for, with the reason for every result, the documents still needed, deadlines and official links.

**Live demo (Google Cloud Run):** https://scheme-saathi-571245493573.asia-south1.run.app

> **Disclaimer:** Guidance only, not an official authority. This is a hackathon prototype. Always verify eligibility rules and active deadlines on the official government portal before applying.

Built for the **Google Gemini 4 Sprints** (theme: AI for India / Open Innovation) with the Gemini API, Google AI Studio and Google Cloud Run.

---

## The Problem

Scholarship rules are long, English-heavy and spread across many portals. Students often cannot tell which schemes fit them, which documents they still need, or when the deadlines are, so they miss support they qualify for.

## The Solution

1. **Upload** up to 5 documents (income certificate, caste/EWS certificate, marksheet, admission bonafide), or load a synthetic sample student, or enter details manually.
2. **Gate and extract:** Gemini checks that each file is the right type and legible, then extracts profile fields with a confidence level and the source document for each.
3. **Review and correct:** the student reviews every field, fixes mistakes and resolves conflicts between documents. The student stays in control.
4. **Check eligibility:** deterministic code compares the confirmed profile with scheme rules and returns **Eligible**, **Possibly eligible** or **Not eligible**.
5. **Understand and act:** Gemini explains the results in plain language in the chosen language. The student can ask grounded follow-up questions, print an action plan, and export deadlines as calendar reminders (`.ics`).

---

## Key Features

- **Trilingual interface:** English, Hindi and Kannada.
- **Multi-document upload** with a per-file status (reading, done, could not read, wrong type) and retry.
- **Evidence for every rule:** the rule, the required value, the student's value, pass / fail / unknown, and which document the value came from (or "entered manually").
- **"How I decided" panel** per scheme: gate output, extracted fields with confidence, rules applied, and which model handled each step.
- **Honest uncertainty:** a missing or low-confidence field becomes "unknown", and the scheme shows "Possibly eligible" instead of a guess.
- **Synthetic sample students** (clearly labelled) that run through the same real Gemini calls.
- **Grounded "Ask about my results" assistant** that answers only from the student's profile, the rule results and the scheme data, and points to the official portal otherwise.
- **Printable action plan** with a document checklist, deadlines and official links, plus `.ics` calendar export.
- **Official link checks** so a slow or unavailable government page is flagged instead of showing a blank screen.
- **"Last verified" date** on every scheme.

---

## Architecture Overview

### 1. AI perception is separate from deterministic rules
- **Eligibility engine** (`src/shared/eligibility.ts` with `src/data/schemes.json`): eligibility is computed entirely in deterministic TypeScript. Gemini never decides or changes eligibility. A missing or low-confidence field makes the dependent rule `unknown`, and the scheme shows `Possibly eligible` when no other rule fails.
- **Server-side Gemini pipeline** (`src/server/geminiService.ts`, `models.js`): all Gemini calls run on the Express backend with the key from `GEMINI_API_KEY`. The key is never sent to the browser. Calls use structured output (`responseSchema`), and no sampling parameters (`temperature`, `topP`, `topK`) are set.
- **Model constants** (`models.js`): `DEFAULT_MODEL = "gemini-4-hydrogen"` for gating, extraction, explanations and chat, and `ESCALATION_MODEL = "gemini-4-neon"` for retries on difficult documents.
- **Resilience:** each call retries once with backoff, then escalates to the escalation model, and only then shows a specific error (`timeout`, `rate_limit`, `api_key_error`, `unreadable_file`, `wrong_document_type`, `server_error`) with a Retry button.

### 2. Privacy and upload hardening
- **In-memory only:** uploads use `multer.memoryStorage()`, are processed once and are never written to disk. Server logs record step names and error types only, never document contents or personal values.
- **File validation** (`src/shared/magicBytes.ts`): only PNG, JPEG and PDF are accepted, verified by file signature. Maximum 5 MB per file and 5 files per request. Duplicate uploads (same normalised name and size) are blocked.
- **Field validation** (`src/shared/validation.ts`): income must be between 0 and 100,000,000, percentage between 0 and 100, and category, course level, gender and disability must come from allowed lists. Invalid values become `unknown` and are flagged for review.
- **Untrusted document text:** text inside documents is treated as data, never as instructions, and only validated structured fields reach the rules engine.
- **HTTP hardening** (`server.ts`): `helmet` security headers and `express-rate-limit` (20 AI requests per 10 minutes per IP).

### 3. Transparency and actionability
- Every result shows rule-level evidence and a collapsible audit drawer.
- Official-page checks are labelled "Suggested update, not verified" and never change eligibility.
- The student reviews and approves extracted data before any check runs.

### Request flow

```
Browser (React + Vite)
   |  upload / review / results
   v
Express server on Cloud Run
   |-- validate files (signature, size, duplicates)
   |-- Gemini 4 Hydrogen: document gate + extraction (structured output)
   |        \-- retry once, then escalate to Gemini 4 Neon
   |-- validate extracted fields in code
   |-- rules engine + schemes.json  ->  Eligible / Possibly eligible / Not eligible
   \-- Gemini 4 Hydrogen: explanation, action plan, grounded Q&A (EN / HI / KN)
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Node.js 22, Express, TypeScript |
| AI | Gemini API (`@google/genai`), Gemini 4 Hydrogen and Neon |
| Build and dev tools | Google AI Studio |
| Hosting | Google Cloud Run, Cloud Build, Artifact Registry |
| Secrets | Google Secret Manager |
| Security | helmet, express-rate-limit, in-memory uploads |

---

## Project Structure (key files)

```
server.ts                      Express server, routes, hardening, static hosting
models.js                      Model constants (default and escalation)
src/server/geminiService.ts    Gemini calls: gate, extraction, explanations, chat
src/shared/eligibility.ts      Deterministic rules engine
src/shared/validation.ts       Field validation and allowed values
src/shared/magicBytes.ts       File signature checks
src/shared/logic.test.ts       Unit tests for shared logic
src/data/schemes.json          Scheme rules, deadlines, official links, last-verified dates
Dockerfile                     Cloud Run container
TESTING.md                     Test scenarios
```

---

## Local Setup and Development

### Prerequisites
- Node.js 22 or newer and `npm`
- A Gemini API key from Google AI Studio (https://aistudio.google.com/api-keys)

### 1. Install dependencies
```bash
npm install --legacy-peer-deps
```
The `--legacy-peer-deps` flag is needed because of a peer-dependency conflict between `vite` and `esbuild`.

### 2. Set environment variables
```bash
cp .env.example .env
```
Edit `.env`:
```env
GEMINI_API_KEY="your_actual_gemini_api_key"
```
Never commit `.env`. It is listed in `.gitignore`.

### 3. Run locally
```bash
npm run dev
```
Open http://localhost:3000.

### 4. Tests, typecheck and build
```bash
npx --yes tsx --test src/shared/logic.test.ts
npm run lint
npm run build
```
See [`TESTING.md`](./TESTING.md) for the manual test scenarios (sample students, blurry scans, wrong file types, duplicates, conflicting documents, prompt-injection text inside a document, and the three languages).

---

## Deploying to Google Cloud Run

The repo includes a `Dockerfile` and a `GET /healthz` endpoint. In production (`NODE_ENV=production`) the server serves the built Vite bundle from `dist/` and listens on `process.env.PORT` (default `8080`).

### Option A: Deploy from source with gcloud (recommended)

1. Set your project and enable the services:
```bash
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
```

2. Store your Gemini API key in Secret Manager (you will be prompted to paste it; nothing is shown):
```bash
read -s -p "Paste Gemini API key, then press Enter: " K
printf '%s' "$K" | gcloud secrets create gemini-api-key --data-file=-
unset K
```

3. Allow Cloud Run to read the secret:
```bash
PROJECT_NUMBER=$(gcloud projects describe YOUR_PROJECT_ID --format='value(projectNumber)')
gcloud secrets add-iam-policy-binding gemini-api-key \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

4. Deploy:
```bash
gcloud run deploy scheme-saathi \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --max-instances 3 \
  --memory 1Gi \
  --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

`--allow-unauthenticated` makes the service public, which is required for live judging. `--max-instances` limits cost, since the Gemini API is billed to the key owner.

### Option B: Build and test the container locally
```bash
docker build -t scheme-saathi:latest .
docker run --rm -p 8080:8080 -e GEMINI_API_KEY="your_key" scheme-saathi:latest
```
Check health:
```bash
curl http://localhost:8080/healthz
# {"status":"ok"}
```

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Gemini API key, read on the server only |
| `PORT` | No | Server port (Cloud Run sets this; default 8080 in production, 3000 in dev) |
| `NODE_ENV` | No | Set to `production` in the Docker image |

---

## Known Limitations

- Scheme rules cover a small set of central scholarships and must be re-verified against official portals before any real use. Every scheme shows its "last verified" date.
- Extraction quality depends on document legibility. Low-confidence fields are flagged for the student to review.
- Official-page checks depend on government sites being reachable and can be slow.
- This is a hackathon prototype: it has no user accounts, stores no history, and is not an official service.
- Uploads should use synthetic or sample data in demos.

---

## Author

Built by **Sahil Hirole** for the Google Gemini 4 Sprints.

*Gemini reads and explains. Code decides.*
