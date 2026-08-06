import { createHash, randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { ProcessingStatus } from "@/generated/prisma/client";
import { DEMO_JOB_ID, DEMO_ORGANIZATION_ID } from "@/lib/demo";
import { cvExtractQueue } from "@/lib/queue/cv-extract";
import { withTenant } from "@/lib/tenant";

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const PENDING_STATUSES = [
  ProcessingStatus.UPLOADED,
  ProcessingStatus.EXTRACTING,
  ProcessingStatus.PARSING,
];

type UploadOutcome =
  | {
      kind: "accepted";
      upload: {
        id: string;
        status: ProcessingStatus;
        storagePath: string;
      };
    }
  | {
      kind: "duplicate";
      duplicate: {
        id: string;
        status: ProcessingStatus;
      };
    }
  | { kind: "quota" };

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function detectFileType(fileName: string, bytes: Buffer): "pdf" | "docx" | null {
  const extension = path.extname(fileName).toLowerCase();

  if (
    extension === ".pdf" &&
    bytes.subarray(0, 5).toString("latin1") === "%PDF-"
  ) {
    return "pdf";
  }

  if (
    extension === ".docx" &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    return "docx";
  }

  return null;
}

export async function POST(request: Request) {
  const uploadDir = process.env.UPLOAD_DIR;

  if (!uploadDir) {
    return NextResponse.json(
      { error: "File storage is not configured." },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Send the CV as multipart form data." },
      { status: 400 },
    );
  }

  const file = form.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: "Attach one CV in the file field." },
      { status: 400 },
    );
  }

  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "CV files are limited to 8 MB." },
      { status: 413 },
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const fileType = detectFileType(file.name, bytes);

  if (!fileType) {
    return NextResponse.json(
      { error: "Only PDF and DOCX CVs are supported." },
      { status: 400 },
    );
  }

  const fileHash = createHash("sha256").update(bytes).digest("hex");
  const uploadId = randomUUID();
  const storagePath = path.join(
    DEMO_ORGANIZATION_ID,
    `${uploadId}.${fileType}`,
  );

  let outcome: UploadOutcome;

  try {
    outcome = await withTenant(DEMO_ORGANIZATION_ID, async (tx) => {
      const existing = await tx.cvUpload.findFirst({
        where: {
          orgId: DEMO_ORGANIZATION_ID,
          jobId: DEMO_JOB_ID,
          fileHash,
        },
        select: { id: true, status: true, storagePath: true },
      });

      if (existing && existing.status !== ProcessingStatus.FAILED) {
        return { kind: "duplicate" as const, duplicate: existing };
      }

      const organization = await tx.organization.findUniqueOrThrow({
        where: { id: DEMO_ORGANIZATION_ID },
        select: { quotaCvMonth: true },
      });

      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);

      const [usage, pending] = await Promise.all([
        tx.usageCounter.findUnique({
          where: {
            orgId_month: { orgId: DEMO_ORGANIZATION_ID, month: monthStart },
          },
          select: { cvProcessed: true },
        }),
        tx.cvUpload.count({
          where: {
            orgId: DEMO_ORGANIZATION_ID,
            status: { in: PENDING_STATUSES },
          },
        }),
      ]);

      if ((usage?.cvProcessed ?? 0) + pending >= organization.quotaCvMonth) {
        return { kind: "quota" as const };
      }

      if (existing) {
        const reset = await tx.cvUpload.updateMany({
          where: {
            id: existing.id,
            orgId: DEMO_ORGANIZATION_ID,
            status: ProcessingStatus.FAILED,
          },
          data: {
            fileName: file.name.slice(0, 200),
            fileType,
            fileSize: bytes.length,
            status: ProcessingStatus.UPLOADED,
            applicationId: null,
            extractionMethod: null,
            pageCount: null,
            ocrPageCount: null,
            extractedChars: null,
            rawText: null,
            error: null,
          },
        });

        if (reset.count === 1) {
          return {
            kind: "accepted" as const,
            upload: {
              id: existing.id,
              status: ProcessingStatus.UPLOADED,
              storagePath: existing.storagePath,
            },
          };
        }

        const duplicate = await tx.cvUpload.findFirstOrThrow({
          where: {
            id: existing.id,
            orgId: DEMO_ORGANIZATION_ID,
          },
          select: { id: true, status: true },
        });

        return { kind: "duplicate" as const, duplicate };
      }

      const upload = await tx.cvUpload.create({
        data: {
          id: uploadId,
          orgId: DEMO_ORGANIZATION_ID,
          jobId: DEMO_JOB_ID,
          fileName: file.name.slice(0, 200),
          fileType,
          fileSize: bytes.length,
          fileHash,
          storagePath,
          status: ProcessingStatus.UPLOADED,
        },
        select: { id: true, status: true, storagePath: true },
      });

      return { kind: "accepted" as const, upload };
    });
  } catch (error: unknown) {
    if (!isUniqueConstraintError(error)) {
      throw error;
    }

    const duplicate = await withTenant(DEMO_ORGANIZATION_ID, (tx) =>
      tx.cvUpload.findFirst({
        where: {
          orgId: DEMO_ORGANIZATION_ID,
          jobId: DEMO_JOB_ID,
          fileHash,
        },
        select: { id: true, status: true },
      }),
    );

    if (!duplicate) {
      throw error;
    }

    outcome = { kind: "duplicate", duplicate };
  }

  if (outcome.kind === "duplicate") {
    return NextResponse.json(
      {
        error: "This CV was already uploaded for this role.",
        uploadId: outcome.duplicate.id,
        status: outcome.duplicate.status,
      },
      { status: 409 },
    );
  }

  if (outcome.kind === "quota") {
    return NextResponse.json(
      { error: "The monthly CV quota for this workspace has been reached." },
      { status: 429 },
    );
  }

  // The database row reserves quota and deduplication. Any storage or queue
  // failure is compensated by marking it FAILED so the same CV can be retried.
  const absolutePath = path.join(uploadDir, outcome.upload.storagePath);

  try {
    await mkdir(path.dirname(absolutePath), { recursive: true, mode: 0o700 });
    await writeFile(absolutePath, bytes, { mode: 0o600 });

    await cvExtractQueue().add("extract", {
      uploadId: outcome.upload.id,
      orgId: DEMO_ORGANIZATION_ID,
    });
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);

    try {
      await withTenant(DEMO_ORGANIZATION_ID, (tx) =>
        tx.cvUpload.update({
          where: {
            id_orgId: {
              id: outcome.upload.id,
              orgId: DEMO_ORGANIZATION_ID,
            },
          },
          data: {
            status: ProcessingStatus.FAILED,
            error: `Upload preparation failed: ${reason}`.slice(0, 500),
          },
        }),
      );
    } catch (recordError: unknown) {
      console.error("[uploads] could not record upload preparation failure", recordError);
    }

    try {
      await rm(absolutePath, { force: true });
    } catch (cleanupError: unknown) {
      console.error("[uploads] could not clean up failed upload", cleanupError);
    }

    console.error(
      `[uploads] could not prepare upload ${outcome.upload.id}`,
      error,
    );

    return NextResponse.json(
      { error: "The CV could not be stored or queued. Please try again." },
      { status: 503 },
    );
  }

  return NextResponse.json(
    { uploadId: outcome.upload.id, status: outcome.upload.status },
    { status: 202 },
  );
}
