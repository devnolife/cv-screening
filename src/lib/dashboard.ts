import "server-only";

import {
  JobStatus,
  ProcessingStatus,
  type Prisma,
  UserRole,
} from "@/generated/prisma/client";
import { DEMO_JOB_ID, DEMO_ORGANIZATION_ID } from "@/lib/demo";
import { parseStoredLinks } from "@/lib/enrichment/discover";
import { stageByApplicationStatus } from "@/lib/pipeline";
import { withTenant } from "@/lib/tenant";
import type {
  DashboardCandidate,
  DashboardData,
  WebPresence,
} from "@/types/dashboard";

type ExperienceItem = DashboardCandidate["experience"][number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readExperience(value: Prisma.JsonValue): ExperienceItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (
      !isRecord(item) ||
      typeof item.period !== "string" ||
      typeof item.title !== "string" ||
      typeof item.company !== "string"
    ) {
      return [];
    }

    return [
      {
        period: item.period,
        title: item.title,
        company: item.company,
      },
    ];
  });
}

function readEducation(value: Prisma.JsonValue) {
  if (!Array.isArray(value)) {
    return "Belum tersedia";
  }

  const item = value.find(
    (entry) =>
      isRecord(entry) &&
      typeof entry.degree === "string" &&
      typeof entry.institution === "string",
  );

  if (
    !item ||
    !isRecord(item) ||
    typeof item.degree !== "string" ||
    typeof item.institution !== "string"
  ) {
    return "Belum tersedia";
  }

  return `${item.degree} - ${item.institution}`;
}

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function relativeTime(date: Date) {
  const elapsedMinutes = Math.max(
    1,
    Math.round((Date.now() - date.getTime()) / 60_000),
  );

  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m`;
  }

  const elapsedHours = Math.round(elapsedMinutes / 60);
  if (elapsedHours < 24) {
    return `${elapsedHours}h`;
  }

  return `${Math.round(elapsedHours / 24)}d`;
}

function postedLabel(date: Date | null) {
  if (!date) {
    return "Belum dipublikasikan";
  }

  const elapsedDays = Math.max(
    0,
    Math.round((Date.now() - date.getTime()) / 86_400_000),
  );

  if (elapsedDays === 0) {
    return "Diposting hari ini";
  }

  return `Diposting ${elapsedDays} hari lalu`;
}

function visibleSkills(skills: string[]) {
  const visible = skills.slice(0, 3);
  const remaining = skills.length - visible.length;

  return remaining > 0 ? [...visible, `+${remaining}`] : visible;
}

function readWebPresence(
  enrichment: {
    status: "PENDING" | "SEARCHING" | "READY" | "FAILED";
    links: Prisma.JsonValue;
    searchedAt: Date | null;
  } | null,
): WebPresence | null {
  if (!enrichment) {
    return null;
  }

  return {
    status: enrichment.status,
    searchedAt: enrichment.searchedAt?.toISOString() ?? null,
    links: parseStoredLinks(enrichment.links),
  };
}

export async function getDashboardData(): Promise<DashboardData> {
  return withTenant(DEMO_ORGANIZATION_ID, async (transaction) => {
    const organization = await transaction.organization.findUniqueOrThrow({
      where: { id: DEMO_ORGANIZATION_ID },
      select: {
        name: true,
        jobs: {
          where: { status: JobStatus.ACTIVE },
          select: { id: true },
        },
      },
    });

    const user = await transaction.user.findFirstOrThrow({
      where: {
        orgId: DEMO_ORGANIZATION_ID,
        role: UserRole.ADMIN,
      },
      orderBy: { createdAt: "asc" },
      select: {
        name: true,
      },
    });

    const job = await transaction.job.findFirstOrThrow({
      where: {
        id: DEMO_JOB_ID,
        orgId: DEMO_ORGANIZATION_ID,
      },
      select: {
        title: true,
        department: true,
        location: true,
        workplace: true,
        publishedAt: true,
        applications: {
          where: {
            processingStatus: ProcessingStatus.READY,
          },
          orderBy: [
            { scoreTotal: { sort: "desc", nulls: "last" } },
            { updatedAt: "desc" },
          ],
          select: {
            id: true,
            scoreTotal: true,
            confidence: true,
            status: true,
            reviewerNote: true,
            aiReasons: true,
            redFlags: true,
            updatedAt: true,
            candidate: {
              select: {
                id: true,
                slug: true,
                name: true,
                headline: true,
                yearsExperience: true,
                location: true,
                summary: true,
                skills: true,
                experience: true,
                education: true,
                languages: true,
                enrichment: {
                  select: {
                    status: true,
                    links: true,
                    searchedAt: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const candidates = job.applications.map(
      (application): DashboardCandidate => ({
        id: application.candidate.slug,
        applicationId: application.id,
        candidateId: application.candidate.id,
        initials: initialsFor(application.candidate.name),
        name: application.candidate.name,
        role: `${application.candidate.headline} · ${application.candidate.yearsExperience} yrs`,
        location: application.candidate.location,
        score: application.scoreTotal,
        confidence:
          application.confidence === null
            ? null
            : Math.round(application.confidence * 100),
        status: stageByApplicationStatus[application.status],
        skills: visibleSkills(application.candidate.skills),
        updatedAt: relativeTime(application.updatedAt),
        summary: application.candidate.summary,
        note: application.reviewerNote ?? "Belum ada catatan reviewer.",
        experience: readExperience(application.candidate.experience),
        signals: application.aiReasons,
        flags: application.redFlags,
        education: readEducation(application.candidate.education),
        languages: application.candidate.languages.join(", "),
        webPresence: readWebPresence(application.candidate.enrichment),
      }),
    );

    const scoredCandidates = candidates.filter(
      (candidate) => candidate.score !== null,
    );
    const averageScore =
      scoredCandidates.length > 0
        ? Math.round(
            scoredCandidates.reduce(
              (total, candidate) => total + (candidate.score ?? 0),
              0,
            ) / scoredCandidates.length,
          )
        : 0;

    return {
      organization: {
        name: organization.name,
        initials: initialsFor(organization.name),
        activeJobCount: organization.jobs.length,
      },
      user: {
        firstName: user.name.split(/\s+/)[0] ?? user.name,
        initials: initialsFor(user.name),
      },
      job: {
        title: job.title,
        department: job.department,
        location: job.location,
        workplace: job.workplace,
        postedLabel: postedLabel(job.publishedAt),
        candidateCount: candidates.length,
        averageScore,
        shortlistedCount: candidates.filter(
          (candidate) => candidate.status === "Shortlist",
        ).length,
      },
      candidates,
    };
  });
}
