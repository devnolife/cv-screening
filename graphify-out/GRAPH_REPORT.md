# Graph Report - .  (2026-07-25)

## Corpus Check
- Corpus is ~32,309 words - fits in a single context window. You may not need a graph.

## Summary
- 330 nodes · 492 edges · 18 communities (16 shown, 2 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]
- [[_COMMUNITY_Community 14|Community 14]]
- [[_COMMUNITY_Community 17|Community 17]]

## God Nodes (most connected - your core abstractions)
1. `withTenant()` - 18 edges
2. `compilerOptions` - 16 edges
3. `scripts` - 12 edges
4. `parseCvProfile()` - 11 edges
5. `ocrPdfPage()` - 7 edges
6. `processEnrichment()` - 6 edges
7. `getDashboardData()` - 6 edges
8. `normalizeExtractedText()` - 6 edges
9. `design-taste-frontend` - 5 edges
10. `processUpload()` - 5 edges

## Surprising Connections (you probably didn't know these)
- `PATCH()` --calls--> `withTenant()`  [EXTRACTED]
  src/app/api/applications/[applicationId]/status/route.ts → src/lib/tenant.ts
- `setStatus()` --calls--> `withTenant()`  [EXTRACTED]
  src/worker/index.ts → src/lib/tenant.ts
- `processUpload()` --calls--> `withTenant()`  [EXTRACTED]
  src/worker/index.ts → src/lib/tenant.ts
- `processUpload()` --calls--> `extractCvText()`  [EXTRACTED]
  src/worker/index.ts → src/lib/extraction/extract.ts
- `processUpload()` --calls--> `parseCvProfile()`  [EXTRACTED]
  src/worker/index.ts → src/lib/extraction/parse.ts

## Hyperedges (group relationships)
- **** — cv-extract-queue, cv-extract-worker, text-extraction, cv-parsing, candidate-table [INFERRED]
- **** — enrich-queue, enrich-worker, web-search, link-discovery, candidate-enrichment-table [INFERRED]
- **** — redis, cv-extract-queue, enrich-queue, bullmq [INFERRED]
- **** — tenant-isolation, organization-table, postgresql, prisma [INFERRED]
- **** —  [EXTRACTED]
- **** —  [EXTRACTED]
- **** —  [EXTRACTED]
- **** —  [EXTRACTED]
- **** —  [EXTRACTED]
- **** —  [EXTRACTED]

## Communities (18 total, 2 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.00
Nodes (39): GET /api/uploads/[uploadId]/result, POST /api/uploads, GET /api/uploads/[uploadId], Application Table (job x candidate), Audit Log (enrichment + cv.extracted action), Batch Upload Form (multipart/form-data), BullMQ candidai-cv-extract Queue, BullMQ candidai-enrich Queue (+31 more)

### Community 1 - "Community 1"
Cohesion: 0.00
Nodes (25): HomePage(), Dashboard(), scoreLabel(), stageClassNames, stageLabels, UploadOutcome, webKindLabels, DashboardPage() (+17 more)

### Community 2 - "Community 2"
Cohesion: 0.00
Nodes (25): BullMQ Queue, bullmq, EnrichmentRecord, GET(), paramsSchema, POST(), serialize(), withTenant() (+17 more)

### Community 3 - "Community 3"
Cohesion: 0.00
Nodes (27): buildSearchQueries(), classifyUrl(), DiscoveredLink, discoverLinks(), EnrichmentSubject, LinkKind, scoreResult(), tokenize() (+19 more)

### Community 4 - "Community 4"
Cohesion: 0.00
Nodes (23): Applications Table, Bing RSS Search, CandidAI MVP, Candidate Enrichments Table, Candidates Table, CV Extract Queue, CV Extraction Worker, CV Profile Parser (+15 more)

### Community 5 - "Community 5"
Cohesion: 0.00
Nodes (19): extractCvText(), extractDocx(), ExtractionResult, extractPdf(), activeOcrProvider(), cleanUnlimitedOcrOutput(), execFileAsync, ocrImageWithTesseract() (+11 more)

### Community 6 - "Community 6"
Cohesion: 0.00
Nodes (21): CITY_NAMES, COLLAPSED_TITLE_WORDS, detectEducation(), detectExperience(), detectHeadline(), detectName(), detectSkillLevels(), detectSummary() (+13 more)

### Community 7 - "Community 7"
Cohesion: 0.00
Nodes (18): metadata, viewport, nextConfig, next, devDependencies, eslint, eslint-config-next, @eslint/eslintrc (+10 more)

### Community 8 - "Community 8"
Cohesion: 0.00
Nodes (19): name, overrides, @hono/node-server, postcss, private, scripts, build, db:deploy (+11 more)

### Community 9 - "Community 9"
Cohesion: 0.00
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 10 - "Community 10"
Cohesion: 0.00
Nodes (15): asNumber(), asString(), formatBytes(), initialsFor(), parseCandidate(), parseResult(), statusMeta(), StepId (+7 more)

### Community 11 - "Community 11"
Cohesion: 0.00
Nodes (18): dependencies, dotenv, lucide-react, mammoth, pg, @prisma/adapter-pg, @prisma/client, react (+10 more)

### Community 12 - "Community 12"
Cohesion: 0.00
Nodes (7): computedHash, skillPath, source, sourceType, skills, design-taste-frontend, version

### Community 13 - "Community 13"
Cohesion: 0.00
Nodes (4): compat, __dirname, eslintConfig, __filename

## Knowledge Gaps
- **112 isolated node(s):** `config`, `name`, `version`, `private`, `type` (+107 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.