# CandidAI

A focused recruiter workspace for AI-assisted CV screening. The MVP implements the primary HR workflow from the product requirements: ranked candidates, fit-score evidence, filtering, and durable pipeline actions.

## Run locally

Requirements:

- Node.js 20.19 or newer
- PostgreSQL 16 or newer
- Redis 7 or newer (BullMQ job queues)
- `poppler-utils` for rendering scanned PDF pages
- A self-hosted Unlimited-OCR vLLM service, or `tesseract-ocr` when using the local fallback

Create a database with separate migration and application roles. The migration role must own the database; the application role only needs to exist before the initial migration because the migration grants its table permissions.

```sql
CREATE ROLE candidai_admin LOGIN PASSWORD 'replace-with-a-secure-password';
CREATE ROLE candidai_app LOGIN PASSWORD 'replace-with-a-different-password';
CREATE DATABASE candidai_dev OWNER candidai_admin;
```

Copy `.env.example` to `.env`, replace both passwords, and point `UPLOAD_DIR` at a private directory. Then initialize the project:

```bash
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev     # web app
npm run worker  # background worker (separate terminal)
```

Open [http://localhost:3000](http://localhost:3000).

The worker consumes two queues: `candidai-cv-extract` (CV text extraction and parsing) and `candidai-enrich` (candidate web enrichment). Uploads stay `PENDING` and enrichment stays `SEARCHING` until a worker is running.

Useful database commands:

```bash
npm run db:migrate  # create and apply a development migration
npm run db:deploy   # apply committed migrations in production
npm run db:seed     # restore the deterministic six-candidate demo
npm run db:studio   # inspect local data
```

## CV ingestion

The Upload CVs button accepts up to 1,000 PDF and DOCX files per selection, with an 8 MB limit per file. Browser uploads are bounded to four concurrent requests; accepted files enter BullMQ instead of keeping hundreds of HTTP requests open while OCR runs. Each upload is validated by magic bytes, deduplicated per organization by SHA-256, checked against the organization's monthly quota, stored under `UPLOAD_DIR`, and queued for extraction.

The worker runs a layered ladder — native PDF text layer, OCR only for empty/sparse/garbled pages, and DOCX XML. Production OCR uses Baidu Unlimited-OCR through its vLLM OpenAI-compatible API; Markdown grounding coordinates are removed before the existing parser receives the text. The complete extracted text is persisted on the upload record (`raw_text`) so no CV content is lost and the upcoming LLM scoring stage can read the full document. Scores stay empty ("Awaiting scoring") until the LLM scoring milestone.

### Unlimited-OCR service

Run the official image on the GPU host. The custom logits processor and decoding options are required by the model:

```bash
docker run --rm --gpus device=1 --network host --ipc host \
  vllm/vllm-openai:unlimited-ocr \
  baidu/Unlimited-OCR \
  --trust-remote-code \
  --logits_processors vllm.model_executor.models.unlimited_ocr:NGramPerReqLogitsProcessor \
  --no-enable-prefix-caching \
  --mm-processor-cache-gb 0
```

Expose port 8000 only through the existing private network or SSH tunnel, then configure the worker:

```dotenv
OCR_PROVIDER=unlimited
UNLIMITED_OCR_BASE_URL=http://127.0.0.1:8000/v1
UNLIMITED_OCR_MODEL=baidu/Unlimited-OCR
CV_EXTRACT_CONCURRENCY=8
```

The official recipe states that BF16 inference needs at least 8 GB VRAM; one L40S has ample capacity. Start with worker concurrency 8 so vLLM can continuously batch requests, then increase toward 16 only after measuring VRAM, p95 latency, and queue depth. Native-text PDFs and DOCX files do not consume OCR GPU capacity. Transient OCR failures use the queue's three retries instead of silently returning lower-quality text.

For development without the model service:

```dotenv
OCR_PROVIDER=tesseract
TESSERACT_BIN=tesseract
```

The demo organization is seeded with a 1,000-CV monthly quota.

## Candidate web enrichment

"Find online profiles" in the candidate panel runs a manual, per-candidate web search (LinkedIn, GitHub, portfolio) with confidence scoring; links below the confidence floor are discarded. Results are cached for seven days and every link is labeled unverified — recruiters must confirm identity before contacting a candidate.

- Default provider is keyless Bing RSS; set `FIRECRAWL_API_KEY` to switch to the Firecrawl search API.
- Only search-result metadata (URL, title, snippet) is stored. The app never scrapes LinkedIn or other profile pages, in line with platform terms of service and Indonesian data-protection law (UU PDP).

## Data isolation

All business tables carry an organization identifier and enforce PostgreSQL row-level security. Server operations run in a transaction that sets `app.current_org_id`; requests cannot submit or override the tenant context. `DATABASE_URL` belongs to the restricted runtime role, while `DIRECT_DATABASE_URL` is reserved for migrations and seeding.

## Product direction

The production architecture is documented in [PRD.md](PRD.md): Next.js, PostgreSQL/pgvector, BullMQ/Redis, and a self-hosted vLLM deployment. PostgreSQL persistence, tenant isolation, queued CV ingestion, and candidate web enrichment are now active. Authentication and the LLM scoring model remain deliberate later milestones; until authentication is added, the demo organization and job are fixed server-side.
