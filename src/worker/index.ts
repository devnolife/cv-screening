import "dotenv/config";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { Worker } from "bullmq";

import { EnrichmentStatus, ProcessingStatus } from "@/generated/prisma/client";
import {
  activeSearchProvider,
  searchWeb,
  type SearchResult,
} from "@/lib/enrichment/search";
import {
  buildSearchQueries,
  discoverLinks,
} from "@/lib/enrichment/discover";
import { extractCvText } from "@/lib/extraction/extract";
import { activeOcrProvider } from "@/lib/extraction/ocr";
import { parseCvProfile } from "@/lib/extraction/parse";
import { prisma } from "@/lib/prisma";
import {
  CV_EXTRACT_QUEUE,
  redisConnection,
  type CvExtractJob,
} from "@/lib/queue/cv-extract";
import { ENRICH_QUEUE, type EnrichJob } from "@/lib/queue/enrich";
import { withTenant } from "@/lib/tenant";

const uploadDir = process.env.UPLOAD_DIR;

if (!uploadDir) {
  throw new Error("UPLOAD_DIR is required to run the extraction worker.");
}

function readConcurrency(name: string, fallback: number) {
  const raw = process.env[name]?.trim();

  if (!raw) {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value < 1 || value > 64) {
    throw new Error(`${name} must be an integer between 1 and 64.`);
  }

  return value;
}

const cvExtractConcurrency = readConcurrency("CV_EXTRACT_CONCURRENCY", 2);
const enrichConcurrency = readConcurrency("ENRICH_CONCURRENCY", 1);
const ocrProvider = activeOcrProvider();

function slugify(name: string, fileHash: string) {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return `${base || "candidate"}-${fileHash.slice(0, 6)}`;
}

async function setStatus(
  orgId: string,
  uploadId: string,
  status: ProcessingStatus,
) {
  await withTenant(orgId, (tx) =>
    tx.cvUpload.update({
      where: { id_orgId: { id: uploadId, orgId } },
      data: { status },
    }),
  );
}

async function processUpload({ uploadId, orgId }: CvExtractJob) {
  const upload = await withTenant(orgId, (tx) =>
    tx.cvUpload.findFirst({
      where: { id: uploadId, orgId },
    }),
  );

  if (!upload) {
    throw new Error(`Upload ${uploadId} was not found for its organization.`);
  }

  if (upload.status === ProcessingStatus.READY) {
    return;
  }

  const fileBytes = await readFile(path.join(uploadDir!, upload.storagePath));

  await setStatus(orgId, uploadId, ProcessingStatus.EXTRACTING);
  const extraction = await extractCvText(
    new Uint8Array(fileBytes),
    upload.fileType === "pdf" ? "pdf" : "docx",
  );

  await setStatus(orgId, uploadId, ProcessingStatus.PARSING);
  const profile = parseCvProfile(extraction.text, {
    fileName: upload.fileName,
  });
  const extractionMethod = extraction.ocrProvider
    ? `${extraction.method}:${extraction.ocrProvider}`
    : extraction.method;

  await withTenant(orgId, async (tx) => {
    const candidate = await tx.candidate.upsert({
      where: { orgId_fileHash: { orgId, fileHash: upload.fileHash } },
      create: {
        orgId,
        slug: slugify(profile.name, upload.fileHash),
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        headline: profile.headline,
        yearsExperience: profile.yearsExperience,
        location: profile.location,
        summary: profile.summary,
        skills: profile.skills,
        experience: profile.experience,
        education: profile.education,
        certifications: [],
        languages: profile.languages,
        profile: {
          source: "heuristic-parser-v1",
          skillLevels: profile.skillLevels,
        },
        fileUrl: upload.storagePath,
        fileHash: upload.fileHash,
      },
      update: {
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        headline: profile.headline,
        yearsExperience: profile.yearsExperience,
        location: profile.location,
        summary: profile.summary,
        skills: profile.skills,
        experience: profile.experience,
        education: profile.education,
        languages: profile.languages,
        profile: {
          source: "heuristic-parser-v1",
          skillLevels: profile.skillLevels,
        },
        fileUrl: upload.storagePath,
      },
    });

    const application = await tx.application.upsert({
      where: {
        jobId_candidateId: {
          jobId: upload.jobId,
          candidateId: candidate.id,
        },
      },
      create: {
        orgId,
        jobId: upload.jobId,
        candidateId: candidate.id,
        processingStatus: ProcessingStatus.READY,
      },
      update: {
        processingStatus: ProcessingStatus.READY,
      },
      select: { id: true },
    });

    await tx.cvUpload.update({
      where: { id_orgId: { id: uploadId, orgId } },
      data: {
        status: ProcessingStatus.READY,
        applicationId: application.id,
        extractionMethod,
        pageCount: extraction.pageCount,
        ocrPageCount: extraction.ocrPageCount,
        extractedChars: extraction.text.length,
        rawText: extraction.text,
        error: null,
      },
    });

    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    await tx.usageCounter.upsert({
      where: { orgId_month: { orgId, month: monthStart } },
      create: { orgId, month: monthStart, cvProcessed: 1 },
      update: { cvProcessed: { increment: 1 } },
    });

    await tx.auditLog.create({
      data: {
        orgId,
        action: "cv.extracted",
        entityType: "cv_upload",
        entityId: uploadId,
        metadata: {
          method: extractionMethod,
          ocrProvider: extraction.ocrProvider,
          pageCount: extraction.pageCount,
          ocrPageCount: extraction.ocrPageCount,
          applicationId: application.id,
        },
      },
    });
  });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function processEnrichment({ candidateId, orgId }: EnrichJob) {
  const candidate = await withTenant(orgId, (tx) =>
    tx.candidate.findFirst({
      where: { id: candidateId, orgId },
      select: { name: true, location: true, headline: true },
    }),
  );

  if (!candidate) {
    throw new Error(`Candidate ${candidateId} was not found for its organization.`);
  }

  await withTenant(orgId, (tx) =>
    tx.candidateEnrichment.update({
      where: { candidateId_orgId: { candidateId, orgId } },
      data: { status: EnrichmentStatus.SEARCHING },
    }),
  );

  const subject = {
    name: candidate.name,
    location: candidate.location,
    headline: candidate.headline,
  };

  const queries = buildSearchQueries(subject);
  const results: SearchResult[] = [];
  const failures: string[] = [];

  for (const [index, query] of queries.entries()) {
    if (index > 0) {
      await sleep(600 + Math.floor(Math.random() * 900));
    }

    try {
      results.push(...(await searchWeb(query)));
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }

  if (results.length === 0 && failures.length === queries.length) {
    throw new Error(`All search queries failed: ${failures[0]}`);
  }

  const links = discoverLinks(subject, results);

  await withTenant(orgId, async (tx) => {
    await tx.candidateEnrichment.update({
      where: { candidateId_orgId: { candidateId, orgId } },
      data: {
        status: EnrichmentStatus.READY,
        provider: activeSearchProvider(),
        query: queries.join(" | ").slice(0, 500),
        links,
        error: null,
        searchedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        orgId,
        action: "candidate.enriched",
        entityType: "candidate",
        entityId: candidateId,
        metadata: {
          provider: activeSearchProvider(),
          resultCount: results.length,
          linkCount: links.length,
        },
      },
    });
  });
}

const worker = new Worker<CvExtractJob>(
  CV_EXTRACT_QUEUE,
  async (job) => {
    await processUpload(job.data);
  },
  {
    connection: redisConnection(),
    prefix: "bull",
    concurrency: cvExtractConcurrency,
  },
);

worker.on("completed", (job) => {
  console.log(`[worker] extracted upload ${job.data.uploadId}`);
});

worker.on("failed", async (job, error) => {
  console.error(
    `[worker] upload ${job?.data.uploadId ?? "unknown"} failed: ${error.message}`,
  );

  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    try {
      await withTenant(job.data.orgId, (tx) =>
        tx.cvUpload.update({
          where: {
            id_orgId: { id: job.data.uploadId, orgId: job.data.orgId },
          },
          data: {
            status: ProcessingStatus.FAILED,
            error: error.message.slice(0, 500),
          },
        }),
      );
    } catch (updateError) {
      console.error("[worker] could not record failure state", updateError);
    }
  }
});

const enrichWorker = new Worker<EnrichJob>(
  ENRICH_QUEUE,
  async (job) => {
    await processEnrichment(job.data);
  },
  {
    connection: redisConnection(),
    prefix: "bull",
    concurrency: enrichConcurrency,
  },
);

enrichWorker.on("completed", (job) => {
  console.log(`[worker] enriched candidate ${job.data.candidateId}`);
});

enrichWorker.on("failed", async (job, error) => {
  console.error(
    `[worker] enrichment ${job?.data.candidateId ?? "unknown"} failed: ${error.message}`,
  );

  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    try {
      await withTenant(job.data.orgId, (tx) =>
        tx.candidateEnrichment.update({
          where: {
            candidateId_orgId: {
              candidateId: job.data.candidateId,
              orgId: job.data.orgId,
            },
          },
          data: {
            status: EnrichmentStatus.FAILED,
            error: error.message.slice(0, 500),
          },
        }),
      );
    } catch (updateError) {
      console.error("[worker] could not record enrichment failure", updateError);
    }
  }
});

console.log(
  `[worker] listening on ${CV_EXTRACT_QUEUE} (concurrency=${cvExtractConcurrency}, ocr=${ocrProvider}) and ${ENRICH_QUEUE} (concurrency=${enrichConcurrency})`,
);

async function shutdown() {
  await worker.close();
  await enrichWorker.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
