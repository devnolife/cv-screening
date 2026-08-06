import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import {
  DEMO_JOB_ID,
  DEMO_ORGANIZATION_ID,
  DEMO_USER_ID,
} from "@/lib/demo";
import {
  applicationStatusByStage,
  stageByApplicationStatus,
} from "@/lib/pipeline";
import { withTenant } from "@/lib/tenant";
import { pipelineStages } from "@/types/dashboard";

const paramsSchema = z.object({
  applicationId: z.string().uuid(),
});

const requestSchema = z.object({
  status: z.enum(pipelineStages),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ applicationId: string }> },
) {
  const parsedParams = paramsSchema.safeParse(await context.params);

  if (!parsedParams.success) {
    return NextResponse.json(
      { error: "Invalid application identifier." },
      { status: 400 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch (error: unknown) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 },
      );
    }

    throw error;
  }

  const parsedRequest = requestSchema.safeParse(payload);

  if (!parsedRequest.success) {
    return NextResponse.json(
      { error: "Select a valid pipeline stage." },
      { status: 400 },
    );
  }

  const result = await withTenant(DEMO_ORGANIZATION_ID, async (transaction) => {
    const existing = await transaction.application.findFirst({
      where: {
        id: parsedParams.data.applicationId,
        orgId: DEMO_ORGANIZATION_ID,
        jobId: DEMO_JOB_ID,
      },
      select: {
        id: true,
        status: true,
        updatedAt: true,
      },
    });

    if (!existing) {
      return null;
    }

    const nextStatus = applicationStatusByStage[parsedRequest.data.status];

    if (existing.status === nextStatus) {
      return {
        status: stageByApplicationStatus[existing.status],
        updatedAt: existing.updatedAt.toISOString(),
      };
    }

    const updated = await transaction.application.update({
      where: {
        id_orgId: {
          id: existing.id,
          orgId: DEMO_ORGANIZATION_ID,
        },
      },
      data: {
        status: nextStatus,
      },
      select: {
        status: true,
        updatedAt: true,
      },
    });

    await transaction.auditLog.create({
      data: {
        orgId: DEMO_ORGANIZATION_ID,
        actorId: DEMO_USER_ID,
        action: "application.status_changed",
        entityType: "application",
        entityId: existing.id,
        metadata: {
          from: stageByApplicationStatus[existing.status],
          to: stageByApplicationStatus[updated.status],
        },
      },
    });

    return {
      status: stageByApplicationStatus[updated.status],
      updatedAt: updated.updatedAt.toISOString(),
    };
  });

  if (!result) {
    return NextResponse.json(
      { error: "Application not found." },
      { status: 404 },
    );
  }

  revalidatePath("/");

  return NextResponse.json(result);
}
