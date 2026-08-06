import { NextResponse } from "next/server";
import { z } from "zod";

import { DEMO_ORGANIZATION_ID } from "@/lib/demo";
import { withTenant } from "@/lib/tenant";

const paramsSchema = z.object({
  uploadId: z.string().uuid(),
});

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
        error: true,
        applicationId: true,
        application: { select: { candidateId: true } },
        updatedAt: true,
      },
    }),
  );

  if (!upload) {
    return NextResponse.json({ error: "Upload not found." }, { status: 404 });
  }

  const { application, ...rest } = upload;

  return NextResponse.json({
    ...rest,
    candidateId: application?.candidateId ?? null,
    updatedAt: upload.updatedAt.toISOString(),
  });
}
