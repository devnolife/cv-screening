import { DEMO_JOB_ID, DEMO_ORGANIZATION_ID } from "@/lib/demo";
import { withTenant } from "@/lib/tenant";

const SEED_PREFIX = "uipreview-";

const people = [
  {
    name: "Rani Kusuma Wardani",
    headline: "Senior Frontend Engineer",
    location: "Jakarta Selatan",
    skills: ["React", "TypeScript", "Design System", "Testing"],
    score: 92,
    status: "SHORTLIST" as const,
  },
  {
    name: "Bagas Prayoga",
    headline: "Fullstack Engineer",
    location: "Bandung",
    skills: ["Next.js", "Node.js", "PostgreSQL"],
    score: 86,
    status: "INTERVIEW" as const,
  },
  {
    name: "Anisa Rahmawati",
    headline: "Product Engineer",
    location: "Yogyakarta",
    skills: ["React", "GraphQL", "Analytics"],
    score: 78,
    status: "NEW" as const,
  },
  {
    name: "Dimas Aryo Nugroho",
    headline: "Frontend Engineer",
    location: "Surabaya (remote)",
    skills: ["Vue", "TypeScript", "Accessibility"],
    score: 71,
    status: "NEW" as const,
  },
  {
    name: "Salsabila Putri",
    headline: "UI Engineer",
    location: "Tangerang",
    skills: ["React", "CSS Architecture", "Motion"],
    score: 65,
    status: "REJECT" as const,
  },
];

async function main() {
  await withTenant(DEMO_ORGANIZATION_ID, async (tx) => {
    for (const [index, person] of people.entries()) {
      const slug = `${SEED_PREFIX}${index}`;
      const candidate = await tx.candidate.create({
        data: {
          orgId: DEMO_ORGANIZATION_ID,
          slug,
          name: person.name,
          email: `${slug}@example.test`,
          headline: person.headline,
          yearsExperience: 4 + index,
          location: person.location,
          summary:
            "Profil contoh sementara untuk meninjau tampilan dashboard. Berisi ringkasan singkat pengalaman dan fokus pekerjaan kandidat.",
          skills: person.skills,
          experience: [
            {
              period: "2022 - sekarang",
              title: person.headline,
              company: "PT Contoh Teknologi",
            },
            {
              period: "2019 - 2022",
              title: "Software Engineer",
              company: "Studio Digital Nusantara",
            },
          ],
          education: [
            { period: "2015 - 2019", title: "S1 Informatika", company: "Universitas Contoh" },
          ],
          languages: ["Indonesia", "Inggris"],
        },
      });

      await tx.application.create({
        data: {
          orgId: DEMO_ORGANIZATION_ID,
          jobId: DEMO_JOB_ID,
          candidateId: candidate.id,
          scoreTotal: person.score,
          aiReasons: [
            "Pengalaman relevan dengan stack yang dibutuhkan.",
            "Portofolio menunjukkan kepemilikan fitur end-to-end.",
          ],
          redFlags: index === 4 ? ["Masa kerja terakhir kurang dari 6 bulan."] : [],
          confidence: 0.82,
          processingStatus: "READY",
          status: person.status,
          reviewerNote: "Catatan contoh untuk pratinjau tampilan.",
          scoredAt: new Date(),
        },
      });
    }
  });

  console.log(`Seeded ${people.length} preview candidates.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
