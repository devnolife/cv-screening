import { NextResponse } from "next/server";
import { z } from "zod";

import { EnrichmentStatus } from "@/generated/prisma/client";
import { DEMO_ORGANIZATION_ID } from "@/lib/demo";
import { parseStoredLinks } from "@/lib/enrichment/discover";
import { enrichQueue } from "@/lib/queue/enrich";
import { withTenant } from "@/lib/tenant";

const paramsSchema = z.object({
  candidateId: z.string().uuid(),
});

const REFRESH_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

type EnrichmentRecord = {
  status: EnrichmentStatus;
  provider: string | null;
  links: unknown;
  error: string | null;
  searchedAt: Date | null;
};

function serialize(enrichment: EnrichmentRecord | null) {
  if (!enrichment) {
    return { status: null, links: [], provider: null, error: null, searchedAt: null };
  }

  return {
    status: enrichment.status,
    links: parseStoredLinks(enrichment.links),
    provider: enrichment.provider,
    error: enrichment.error,
    searchedAt: enrichment.searchedAt?.toISOString() ?? null,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ candidateId: string }> },
) {
  const parsed = paramsSchema.safeParse(await context.params);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid candidate identifier." },
      { status: 400 },
    );
  }

  const result = await withTenant(DEMO_ORGANIZATION_ID, async (tx) => {
    const candidate = await tx.candidate.findFirst({
      where: { id: parsed.data.candidateId, orgId: DEMO_ORGANIZATION_ID },
      select: { id: true },
    });

    if (!candidate) {
      return null;
    }

    return {
      enrichment: await tx.candidateEnrichment.findFirst({
        where: {
          candidateId: parsed.data.candidateId,
          orgId: DEMO_ORGANIZATION_ID,
        },
        select: {
          status: true,
          provider: true,
          links: true,
          error: true,
          searchedAt: true,
        },
      }),
    };
  });

  if (!result) {
    return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  }

  return NextResponse.json(serialize(result.enrichment));
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ candidateId: string }> },
) {
  const parsed = paramsSchema.safeParse(await context.params);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid candidate identifier." },
      { status: 400 },
    );
  }

  const candidateId = parsed.data.candidateId;

  const outcome = await withTenant(DEMO_ORGANIZATION_ID, async (tx) => {
    const candidate = await tx.candidate.findFirst({
      where: { id: candidateId, orgId: DEMO_ORGANIZATION_ID },
      select: { id: true },
    });

    if (!candidate) {
      return { kind: "missing" as const };
    }

    const existing = await tx.candidateEnrichment.findFirst({
      where: { candidateId, orgId: DEMO_ORGANIZATION_ID },
      select: {
        status: true,
        provider: true,
        links: true,
        error: true,
        searchedAt: true,
      },
    });

    if (
      existing &&
      (existing.status === EnrichmentStatus.PENDING ||
        existing.status === EnrichmentStatus.SEARCHING)
    ) {
      return { kind: "running" as const, enrichment: existing };
    }

    if (
      existing?.status === EnrichmentStatus.READY &&
      existing.searchedAt &&
      Date.now() - existing.searchedAt.getTime() < REFRESH_COOLDOWN_MS
    ) {
      return { kind: "cached" as const, enrichment: existing };
    }

    const enrichment = await tx.candidateEnrichment.upsert({
      where: {
        candidateId_orgId: { candidateId, orgId: DEMO_ORGANIZATION_ID },
      },
      create: {
        orgId: DEMO_ORGANIZATION_ID,
        candidateId,
        status: EnrichmentStatus.PENDING,
      },
      update: {
        status: EnrichmentStatus.PENDING,
        error: null,
      },
      select: {
        status: true,
        provider: true,
        links: true,
        error: true,
        searchedAt: true,
      },
    });

    return { kind: "queued" as const, enrichment };
  });

  if (outcome.kind === "missing") {
    return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
  }

  if (outcome.kind === "cached") {
    return NextResponse.json(serialize(outcome.enrichment), { status: 200 });
  }

  if (outcome.kind === "queued") {
    await enrichQueue().add(
      "enrich",
      { candidateId, orgId: DEMO_ORGANIZATION_ID },
      { jobId: `${candidateId}-${Date.now()}` },
    );
  }

  return NextResponse.json(serialize(outcome.enrichment), { status: 202 });
}
