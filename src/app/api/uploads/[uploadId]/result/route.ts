import { NextResponse } from "next/server";
import { z } from "zod";

import { DEMO_ORGANIZATION_ID } from "@/lib/demo";
import { withTenant } from "@/lib/tenant";

const paramsSchema = z.object({
  uploadId: z.string().uuid(),
});

const RAW_TEXT_LIMIT = 20_000;

export async function GET(
  _request: Request,
  context: { params: Promise<{ uploadId: string }> },
) {
  const parsed = paramsSchema.safeParse(await context.params);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid upload identifier." },
      { status: 400 },
    );
  }

  const upload = await withTenant(DEMO_ORGANIZATION_ID, (tx) =>
    tx.cvUpload.findFirst({
      where: { id: parsed.data.uploadId, orgId: DEMO_ORGANIZATION_ID },
      select: {
        id: true,
        fileName: true,
        status: true,
        extractionMethod: true,
        pageCount: true,
        ocrPageCount: true,
        extractedChars: true,
        rawText: true,
        error: true,
        application: {
          select: {
            candidate: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                headline: true,
                yearsExperience: true,
                location: true,
                summary: true,
                skills: true,
                languages: true,
                profile: true,
              },
            },
          },
        },
      },
    }),
  );

  if (!upload) {
    return NextResponse.json({ error: "Upload not found." }, { status: 404 });
  }

  const rawText = upload.rawText ?? null;
  const candidate = upload.application?.candidate ?? null;

  let skillLevels: Array<{ name: string; level: number }> = [];
  if (candidate?.profile && typeof candidate.profile === "object") {
    const rawLevels = (candidate.profile as Record<string, unknown>)
      .skillLevels;
    if (Array.isArray(rawLevels)) {
      skillLevels = rawLevels.filter(
        (entry): entry is { name: string; level: number } =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as Record<string, unknown>).name === "string" &&
          typeof (entry as Record<string, unknown>).level === "number",
      );
    }
  }

  return NextResponse.json({
    id: upload.id,
    fileName: upload.fileName,
    status: upload.status,
    extractionMethod: upload.extractionMethod,
    pageCount: upload.pageCount,
    ocrPageCount: upload.ocrPageCount,
    extractedChars: upload.extractedChars,
    error: upload.error,
    rawText: rawText === null ? null : rawText.slice(0, RAW_TEXT_LIMIT),
    rawTextTruncated: rawText !== null && rawText.length > RAW_TEXT_LIMIT,
    candidate:
      candidate === null
        ? null
        : {
            id: candidate.id,
            name: candidate.name,
            email: candidate.email,
            phone: candidate.phone,
            headline: candidate.headline,
            yearsExperience: candidate.yearsExperience,
            location: candidate.location,
            summary: candidate.summary,
            skills: candidate.skills,
            languages: candidate.languages,
            skillLevels,
          },
  });
}
