import { ApplicationStatus } from "@/generated/prisma/client";
import type { PipelineStage } from "@/types/dashboard";

export const applicationStatusByStage: Record<
  PipelineStage,
  ApplicationStatus
> = {
  New: ApplicationStatus.NEW,
  Shortlist: ApplicationStatus.SHORTLIST,
  Interview: ApplicationStatus.INTERVIEW,
  Offer: ApplicationStatus.OFFER,
  Reject: ApplicationStatus.REJECT,
};

export const stageByApplicationStatus: Record<
  ApplicationStatus,
  PipelineStage
> = {
  [ApplicationStatus.NEW]: "New",
  [ApplicationStatus.SHORTLIST]: "Shortlist",
  [ApplicationStatus.INTERVIEW]: "Interview",
  [ApplicationStatus.OFFER]: "Offer",
  [ApplicationStatus.REJECT]: "Reject",
};
