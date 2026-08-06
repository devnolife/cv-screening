import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import {
  ApplicationStatus,
  JobStatus,
  Plan,
  PrismaClient,
  ProcessingStatus,
  UserRole,
} from "../src/generated/prisma/client";
import {
  DEMO_JOB_ID,
  DEMO_ORGANIZATION_ID,
  DEMO_USER_ID,
} from "../src/lib/demo";

const connectionString = process.env.DIRECT_DATABASE_URL;

if (!connectionString) {
  throw new Error("DIRECT_DATABASE_URL is required to seed the database.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const candidates = [
  {
    id: "40000000-0000-4000-8000-000000000001",
    applicationId: "50000000-0000-4000-8000-000000000001",
    slug: "aulia-rahman",
    initials: "AR",
    name: "Aulia Rahman",
    email: "aulia.rahman@example.com",
    headline: "ML Engineer",
    yearsExperience: 6,
    location: "Bandung",
    score: 93,
    status: ApplicationStatus.SHORTLIST,
    confidence: 0.96,
    skills: [
      "Python",
      "LLM Ops",
      "MLOps",
      "vLLM",
      "Kubernetes",
      "RAG",
      "Observability",
    ],
    updatedMinutesAgo: 2,
    summary:
      "Strong fit for the applied-LLM remit. Has shipped production retrieval systems, managed GPU inference, and led a compact platform team.",
    reviewerNote:
      "Best technical fit in this batch. Validate stakeholder-facing communication during interview.",
    experience: [
      {
        period: "2023 - now",
        title: "Senior Machine Learning Engineer",
        company: "Kata.ai",
      },
      {
        period: "2020 - 2023",
        title: "ML Engineer",
        company: "Traveloka",
      },
      {
        period: "2018 - 2020",
        title: "Data Scientist",
        company: "Jabar Digital Service",
      },
    ],
    signals: [
      "Built a RAG platform used by 11 internal teams",
      "Hands-on with vLLM, Kubernetes, and model observability",
      "Experience level sits above the role minimum",
    ],
    flags: ["No material red flags detected"],
    education: [
      {
        degree: "B.Eng, Informatics",
        institution: "ITB",
      },
    ],
    languages: ["Indonesian", "English"],
    scoreBreakdown: {
      skills: 96,
      experience: 94,
      education: 84,
      roleFit: 95,
    },
  },
  {
    id: "40000000-0000-4000-8000-000000000002",
    applicationId: "50000000-0000-4000-8000-000000000002",
    slug: "nabila-sari",
    initials: "NS",
    name: "Nabila Sari",
    email: "nabila.sari@example.com",
    headline: "Data Scientist",
    yearsExperience: 5,
    location: "Jakarta",
    score: 88,
    status: ApplicationStatus.NEW,
    confidence: 0.91,
    skills: ["Python", "NLP", "SQL", "Experimentation", "Evaluation", "Classification"],
    updatedMinutesAgo: 7,
    summary:
      "A thoughtful NLP practitioner with solid experimentation discipline and recent experience taking models to production.",
    reviewerNote:
      "Promising fundamentals. Ask for a deeper architecture walkthrough of her last deployment.",
    experience: [
      {
        period: "2022 - now",
        title: "Data Scientist",
        company: "Mekari",
      },
      {
        period: "2019 - 2022",
        title: "Data Analyst",
        company: "Astra International",
      },
    ],
    signals: [
      "Strong Indonesian-language NLP portfolio",
      "Clear record of experimentation and evaluation",
      "Recent ownership of a deployed classification service",
    ],
    flags: ["No direct GPU-serving experience listed"],
    education: [
      {
        degree: "M.Sc, Data Science",
        institution: "UI",
      },
    ],
    languages: ["Indonesian", "English"],
    scoreBreakdown: {
      skills: 91,
      experience: 86,
      education: 92,
      roleFit: 85,
    },
  },
  {
    id: "40000000-0000-4000-8000-000000000003",
    applicationId: "50000000-0000-4000-8000-000000000003",
    slug: "bagas-pratama",
    initials: "BP",
    name: "Bagas Pratama",
    email: "bagas.pratama@example.com",
    headline: "Backend Engineer",
    yearsExperience: 7,
    location: "Yogyakarta",
    score: 82,
    status: ApplicationStatus.INTERVIEW,
    confidence: 0.87,
    skills: ["Go", "Kubernetes", "Python", "Observability", "Distributed Systems"],
    updatedMinutesAgo: 12,
    summary:
      "Excellent systems profile with meaningful data-platform exposure. AI-specific depth is thinner but the execution profile is compelling.",
    reviewerNote:
      "Use a case study to test ML product judgment, not just distributed-systems depth.",
    experience: [
      {
        period: "2021 - now",
        title: "Staff Backend Engineer",
        company: "Sirclo",
      },
      {
        period: "2017 - 2021",
        title: "Software Engineer",
        company: "Bukalapak",
      },
    ],
    signals: [
      "Operated high-throughput services at scale",
      "Strong Kubernetes and observability experience",
      "Has supported data engineering teams closely",
    ],
    flags: ["Limited evidence of model evaluation ownership"],
    education: [
      {
        degree: "B.Eng, Computer Science",
        institution: "UGM",
      },
    ],
    languages: ["Indonesian", "English"],
    scoreBreakdown: {
      skills: 83,
      experience: 94,
      education: 82,
      roleFit: 71,
    },
  },
  {
    id: "40000000-0000-4000-8000-000000000004",
    applicationId: "50000000-0000-4000-8000-000000000004",
    slug: "karina-wijaya",
    initials: "KW",
    name: "Karina Wijaya",
    email: "karina.wijaya@example.com",
    headline: "AI Product Engineer",
    yearsExperience: 4,
    location: "Jakarta",
    score: 79,
    status: ApplicationStatus.NEW,
    confidence: 0.84,
    skills: [
      "TypeScript",
      "OpenAI",
      "React",
      "Product Discovery",
      "Node.js",
      "UX Research",
      "LLM Integration",
    ],
    updatedMinutesAgo: 21,
    summary:
      "A product-minded engineer who has integrated LLM capabilities into customer-facing workflows and can bridge UX with implementation.",
    reviewerNote:
      "High collaboration signal. Technical depth is worth calibrating against the infrastructure-heavy parts of the role.",
    experience: [
      {
        period: "2024 - now",
        title: "AI Product Engineer",
        company: "Paper.id",
      },
      {
        period: "2021 - 2024",
        title: "Full-stack Engineer",
        company: "Ajaib",
      },
    ],
    signals: [
      "Shipped LLM features with product teams",
      "Clear evidence of user-research collaboration",
      "Strong full-stack delivery background",
    ],
    flags: ["LLM experience is API-led rather than self-hosted"],
    education: [
      {
        degree: "B.Sc, Information Systems",
        institution: "Binus",
      },
    ],
    languages: ["Indonesian", "English", "Mandarin"],
    scoreBreakdown: {
      skills: 84,
      experience: 76,
      education: 78,
      roleFit: 81,
    },
  },
  {
    id: "40000000-0000-4000-8000-000000000005",
    applicationId: "50000000-0000-4000-8000-000000000005",
    slug: "rendy-saputra",
    initials: "RS",
    name: "Rendy Saputra",
    email: "rendy.saputra@example.com",
    headline: "Data Engineer",
    yearsExperience: 6,
    location: "Surabaya",
    score: 74,
    status: ApplicationStatus.OFFER,
    confidence: 0.82,
    skills: ["Spark", "Airflow", "Python", "Kafka", "Data Modeling", "Feature Stores"],
    updatedMinutesAgo: 36,
    summary:
      "A dependable data-platform specialist with adjacent ML experience and a good record building reliable batch and streaming pipelines.",
    reviewerNote:
      "Strong alternate profile if the role shifts toward data platform ownership.",
    experience: [
      {
        period: "2021 - now",
        title: "Lead Data Engineer",
        company: "Xendit",
      },
      {
        period: "2018 - 2021",
        title: "Data Engineer",
        company: "Blibli",
      },
    ],
    signals: [
      "Built governed data pipelines for multiple product domains",
      "Strong reliability and on-call ownership evidence",
      "Worked with feature-store integrations",
    ],
    flags: ["Role alignment is stronger for data infrastructure"],
    education: [
      {
        degree: "B.Eng, Information Technology",
        institution: "ITS",
      },
    ],
    languages: ["Indonesian", "English"],
    scoreBreakdown: {
      skills: 77,
      experience: 86,
      education: 77,
      roleFit: 59,
    },
  },
  {
    id: "40000000-0000-4000-8000-000000000006",
    applicationId: "50000000-0000-4000-8000-000000000006",
    slug: "sinta-apsari",
    initials: "SA",
    name: "Sinta Apsari",
    email: "sinta.apsari@example.com",
    headline: "Research Engineer",
    yearsExperience: 3,
    location: "Jakarta",
    score: 69,
    status: ApplicationStatus.REJECT,
    confidence: 0.79,
    skills: ["PyTorch", "NLP", "Research", "Evaluation", "Multilingual NLP"],
    updatedMinutesAgo: 60,
    summary:
      "Thoughtful research background and a relevant thesis portfolio, but less evidence of end-to-end product deployment than required.",
    reviewerNote:
      "Keep in the talent pool for research-oriented roles later this year.",
    experience: [
      {
        period: "2023 - now",
        title: "Research Engineer",
        company: "National Research and Innovation Agency",
      },
      {
        period: "2021 - 2023",
        title: "Research Assistant",
        company: "University Lab",
      },
    ],
    signals: [
      "Good applied NLP research record",
      "Strong written communication",
      "Relevant multilingual benchmark work",
    ],
    flags: ["Production software delivery is below the target level"],
    education: [
      {
        degree: "M.Sc, Computer Science",
        institution: "ITB",
      },
    ],
    languages: ["Indonesian", "English"],
    scoreBreakdown: {
      skills: 75,
      experience: 61,
      education: 91,
      roleFit: 57,
    },
  },
];

async function main() {
  const seededAt = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT set_config('app.current_org_id', ${DEMO_ORGANIZATION_ID}, true)
    `;

    await tx.organization.upsert({
      where: { id: DEMO_ORGANIZATION_ID },
      create: {
        id: DEMO_ORGANIZATION_ID,
        name: "GSI Digital",
        slug: "gsi-digital",
        plan: Plan.GROWTH,
        quotaCvMonth: 1000,
        retentionDays: 180,
      },
      update: {
        name: "GSI Digital",
        slug: "gsi-digital",
        plan: Plan.GROWTH,
        quotaCvMonth: 1000,
        retentionDays: 180,
      },
    });

    await tx.user.upsert({
      where: { id: DEMO_USER_ID },
      create: {
        id: DEMO_USER_ID,
        orgId: DEMO_ORGANIZATION_ID,
        email: "andi@gsi.example",
        name: "Andi Akbar",
        passwordHash: "!demo-authentication-disabled!",
        role: UserRole.ADMIN,
      },
      update: {
        email: "andi@gsi.example",
        name: "Andi Akbar",
        role: UserRole.ADMIN,
      },
    });

    await tx.job.upsert({
      where: { id: DEMO_JOB_ID },
      create: {
        id: DEMO_JOB_ID,
        orgId: DEMO_ORGANIZATION_ID,
        title: "AI Engineer",
        department: "Product & Data",
        description:
          "Build and operate production AI systems for GSI Digital's next generation of products.",
        location: "Jakarta",
        workplace: "Hybrid",
        status: JobStatus.ACTIVE,
        rubric: {
          skills: 0.35,
          experience: 0.3,
          education: 0.15,
          roleFit: 0.2,
        },
        publishedAt: new Date(seededAt.getTime() - 4 * 24 * 60 * 60 * 1000),
      },
      update: {
        title: "AI Engineer",
        department: "Product & Data",
        description:
          "Build and operate production AI systems for GSI Digital's next generation of products.",
        location: "Jakarta",
        workplace: "Hybrid",
        status: JobStatus.ACTIVE,
        rubric: {
          skills: 0.35,
          experience: 0.3,
          education: 0.15,
          roleFit: 0.2,
        },
      },
    });

    for (const candidate of candidates) {
      const updatedAt = new Date(
        seededAt.getTime() - candidate.updatedMinutesAgo * 60 * 1000,
      );

      await tx.candidate.upsert({
        where: { id: candidate.id },
        create: {
          id: candidate.id,
          orgId: DEMO_ORGANIZATION_ID,
          slug: candidate.slug,
          name: candidate.name,
          email: candidate.email,
          headline: candidate.headline,
          yearsExperience: candidate.yearsExperience,
          location: candidate.location,
          summary: candidate.summary,
          skills: candidate.skills,
          experience: candidate.experience,
          education: candidate.education,
          certifications: [],
          languages: candidate.languages,
          profile: {
            initials: candidate.initials,
          },
          updatedAt,
        },
        update: {
          name: candidate.name,
          email: candidate.email,
          headline: candidate.headline,
          yearsExperience: candidate.yearsExperience,
          location: candidate.location,
          summary: candidate.summary,
          skills: candidate.skills,
          experience: candidate.experience,
          education: candidate.education,
          certifications: [],
          languages: candidate.languages,
          profile: {
            initials: candidate.initials,
          },
          updatedAt,
        },
      });

      await tx.application.upsert({
        where: { id: candidate.applicationId },
        create: {
          id: candidate.applicationId,
          orgId: DEMO_ORGANIZATION_ID,
          jobId: DEMO_JOB_ID,
          candidateId: candidate.id,
          scoreTotal: candidate.score,
          scoreBreakdown: candidate.scoreBreakdown,
          redFlags: candidate.flags,
          aiReasons: candidate.signals,
          confidence: candidate.confidence,
          processingStatus: ProcessingStatus.READY,
          status: candidate.status,
          reviewerNote: candidate.reviewerNote,
          scoredAt: updatedAt,
          updatedAt,
        },
        update: {
          scoreTotal: candidate.score,
          scoreBreakdown: candidate.scoreBreakdown,
          redFlags: candidate.flags,
          aiReasons: candidate.signals,
          confidence: candidate.confidence,
          processingStatus: ProcessingStatus.READY,
          status: candidate.status,
          reviewerNote: candidate.reviewerNote,
          scoredAt: updatedAt,
          updatedAt,
        },
      });

      await tx.scoringLog.upsert({
        where: { id: candidate.applicationId },
        create: {
          id: candidate.applicationId,
          orgId: DEMO_ORGANIZATION_ID,
          applicationId: candidate.applicationId,
          model: "candidai-demo-v1",
          promptVersion: "demo-rubric-v1",
          promptTokens: 0,
          outputTokens: 0,
          latencyMs: 0,
          rawResponse: {
            score: candidate.score,
            breakdown: candidate.scoreBreakdown,
            reasons: candidate.signals,
            flags: candidate.flags,
          },
          createdAt: updatedAt,
        },
        update: {
          rawResponse: {
            score: candidate.score,
            breakdown: candidate.scoreBreakdown,
            reasons: candidate.signals,
            flags: candidate.flags,
          },
        },
      });
    }

    const month = new Date(
      Date.UTC(seededAt.getUTCFullYear(), seededAt.getUTCMonth(), 1),
    );

    await tx.usageCounter.upsert({
      where: {
        orgId_month: {
          orgId: DEMO_ORGANIZATION_ID,
          month,
        },
      },
      create: {
        orgId: DEMO_ORGANIZATION_ID,
        month,
        cvProcessed: candidates.length,
      },
      update: {
        cvProcessed: candidates.length,
      },
    });
  });
}

main()
  .then(async () => {
    console.log(`Seeded ${candidates.length} candidates for the CandidAI demo.`);
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
