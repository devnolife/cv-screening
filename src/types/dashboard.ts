export const pipelineStages = [
  "New",
  "Shortlist",
  "Interview",
  "Offer",
  "Reject",
] as const;

export type PipelineStage = (typeof pipelineStages)[number];

export type WebPresenceLink = {
  kind: "linkedin" | "github" | "portfolio" | "other";
  url: string;
  title: string;
  snippet: string;
  confidence: number;
};

export type WebPresence = {
  status: "PENDING" | "SEARCHING" | "READY" | "FAILED";
  searchedAt: string | null;
  links: WebPresenceLink[];
};

export type DashboardCandidate = {
  id: string;
  applicationId: string;
  candidateId: string;
  initials: string;
  name: string;
  role: string;
  location: string;
  score: number | null;
  confidence: number | null;
  status: PipelineStage;
  skills: string[];
  updatedAt: string;
  summary: string;
  note: string;
  experience: Array<{
    period: string;
    title: string;
    company: string;
  }>;
  signals: string[];
  flags: string[];
  education: string;
  languages: string;
  webPresence: WebPresence | null;
};

export type DashboardData = {
  organization: {
    name: string;
    initials: string;
    activeJobCount: number;
  };
  user: {
    firstName: string;
    initials: string;
  };
  job: {
    title: string;
    department: string;
    location: string;
    workplace: string;
    postedLabel: string;
    candidateCount: number;
    averageScore: number;
    shortlistedCount: number;
  };
  candidates: DashboardCandidate[];
};
