import { normalizeExtractedText } from "@/lib/extraction/text";

export type SkillLevel = { name: string; level: number };

export type ParsedCvProfile = {
  name: string;
  email: string | null;
  phone: string | null;
  headline: string;
  location: string;
  yearsExperience: number;
  summary: string;
  skills: string[];
  skillLevels: SkillLevel[];
  languages: string[];
  experience: Array<{ period: string; title: string; company: string }>;
  education: Array<{ degree: string; institution: string }>;
};

const KNOWN_SKILLS = [
  "Python", "TypeScript", "JavaScript", "Go", "Java", "Kotlin", "Rust", "C++",
  "SQL", "PostgreSQL", "MySQL", "Redis", "MongoDB", "Kafka", "Spark", "Airflow",
  "React", "Next.js", "Node.js", "Vue", "Angular", "Tailwind",
  "Docker", "Kubernetes", "Terraform", "AWS", "GCP", "Azure", "CI/CD", "Linux",
  "PyTorch", "TensorFlow", "scikit-learn", "Pandas", "NumPy",
  "NLP", "Computer Vision", "MLOps", "LLM", "RAG", "vLLM", "LangChain",
  "OpenAI", "Hugging Face", "Machine Learning", "Deep Learning",
  "Data Engineering", "ETL", "Power BI", "Tableau", "Excel",
  "Figma", "UX Research", "Agile", "Scrum",
];

const CITY_NAMES = [
  "Jakarta", "Bandung", "Surabaya", "Yogyakarta", "Semarang", "Medan",
  "Makassar", "Denpasar", "Malang", "Bogor", "Depok", "Tangerang", "Bekasi",
  "Solo", "Surakarta", "Palembang", "Balikpapan", "Batam", "Pekanbaru",
];

const HEADLINE_KEYWORDS = [
  "engineer", "developer", "scientist", "analyst", "designer", "manager",
  "architect", "consultant", "specialist", "lead", "researcher", "administrator",
];

const NAME_STOPWORDS = [
  "curriculum", "vitae", "resume", "cv", "profile", "contact", "email",
  "phone", "address", "linkedin", "github", "bachelor", "master", "sarjana",
  "magister", "university", "universitas", "institut", "education", "summary",
];

// Lines that describe education, not work: degrees, schools, GPA. Used to
// keep education periods out of experience/years detection and headlines.
const DEGREE_HINT =
  /\b(bachelor|masters?|magister|sarjana|diploma|associate|ph\.?d|doktor|gpa|ipk|s-?[123]|d-?[34]|b\.?(?:eng|sc|com)|m\.?(?:eng|sc|kom)|jurusan|fakultas|faculty|major in|graduated|lulus(?:an)?|smk|sma|pendidikan|education)\b/i;
const SCHOOL_HINT =
  /\b(universit(?:as|y)|univ\.?|institut(?:e)?|politeknik|polytechnic|akademi|academy|sekolah)\b/i;

// Words used to re-split all-caps titles that lose their spaces in designed
// PDFs (e.g. "BACKENDDEVELOPER" -> "BACKEND DEVELOPER").
const COLLAPSED_TITLE_WORDS = [
  "backend", "frontend", "fullstack", "full", "stack", "software", "web",
  "mobile", "data", "machine", "learning", "deep", "devops", "cloud",
  "security", "network", "system", "systems", "database", "game", "ios",
  "android", "ui", "ux", "qa", "ai", "ml", "senior", "junior", "lead",
  "principal", "staff", "head", "chief", "product", "project", "program",
  "digital", "marketing", "graphic", "developer", "development", "engineer",
  "engineering", "designer", "design", "scientist", "analyst", "analytics",
  "architect", "manager", "management", "consultant", "specialist",
  "researcher", "administrator", "officer", "intern",
];

// Split a collapsed all-caps token into known title words via DP; returns
// null when the token is not fully covered by the dictionary.
function segmentCollapsedCaps(token: string): string | null {
  const lowered = token.toLowerCase();
  const best: Array<string[] | null> = new Array(lowered.length + 1).fill(null);
  best[0] = [];

  for (let i = 0; i < lowered.length; i += 1) {
    if (!best[i]) continue;
    for (const word of COLLAPSED_TITLE_WORDS) {
      if (!lowered.startsWith(word, i)) continue;
      const next = i + word.length;
      if (!best[next] || best[next]!.length > best[i]!.length + 1) {
        best[next] = [...best[i]!, word];
      }
    }
  }

  const result = best[lowered.length];
  return result && result.length >= 1 ? result.join(" ") : null;
}

function hasEducationContext(lines: string[], index: number) {
  for (
    let i = Math.max(0, index - 1);
    i <= Math.min(lines.length - 1, index + 1);
    i += 1
  ) {
    if (DEGREE_HINT.test(lines[i]) || SCHOOL_HINT.test(lines[i])) return true;
  }
  return false;
}

const FILE_NAME_STOPWORDS = new Set([
  "cv", "resume", "curriculum", "vitae", "ats", "final", "fix", "new", "baru",
  "update", "updated", "terbaru", "copy", "salinan", "draft", "versi",
  "version", "file", "dokumen", "document", "lamaran", "kerja", "job",
  "apply", "application", "portfolio", "profil", "profile",
]);

// "Resume Syamsul Alam.pdf" -> "Syamsul Alam". Designed CVs often lose the
// spacing inside the candidate name, so the file name is the best fallback.
function nameFromFileName(fileName: string | null | undefined) {
  if (!fileName) return null;

  const words = fileName
    .replace(/\.[A-Za-z0-9]+$/, "")
    .replace(/[({[].*?[)}\]]/g, " ")
    .split(/[\s_\-.]+/)
    .filter((word) => /^\p{L}{2,}$/u.test(word))
    .filter((word) => !FILE_NAME_STOPWORDS.has(word.toLowerCase()));

  if (words.length < 2 || words.length > 4) return null;

  return words
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_PATTERN = /(?:\+62|62|0)[-\s.]?8[0-9]{1,3}[-\s.]?[0-9]{3,4}[-\s.]?[0-9]{3,5}/;
const PERIOD_PATTERN =
  /((?:19|20)\d{2})\s*(?:-|–|—|s\/d|sampai|to|until)\s*((?:19|20)\d{2}|now|present|sekarang|current)/i;

// Box drawing, block elements, and geometric shapes used as rating bars in
// designed CVs (e.g. "Figma ████████░░ 95%"), plus bullet-style fillers.
const RATING_BAR_CHAR = /[\u2500-\u25FF\u2b1a-\u2b1c\u2022\u00b7*]/;
const SKILL_LEVEL_LINE = /^(.{2,48}?)\s*[:\-–—]?\s*\(?(\d{1,3})\s*%\)?$/;

const LEVEL_LANGUAGE_NAMES: Record<string, string> = {
  "bahasa indonesia": "Indonesian",
  indonesia: "Indonesian",
  indonesian: "Indonesian",
  "bahasa inggris": "English",
  inggris: "English",
  english: "English",
  mandarin: "Mandarin",
  chinese: "Mandarin",
  "bahasa jawa": "Javanese",
  jawa: "Javanese",
  "bahasa sunda": "Sundanese",
  sunda: "Sundanese",
  jepang: "Japanese",
  japanese: "Japanese",
  korea: "Korean",
  korean: "Korean",
  jerman: "German",
  german: "German",
  prancis: "French",
  french: "French",
  arab: "Arabic",
  arabic: "Arabic",
};

// Extract "skill + proficiency" rows that designed CVs render as progress
// bars, e.g. "Figma ████████████████████░ 95%" or plain "React - 40%".
function detectSkillLevels(lines: string[]) {
  const skillLevels: SkillLevel[] = [];
  const languages: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of lines) {
    if (skillLevels.length >= 16) break;

    // Require a run of bar glyphs so a single list bullet does not count.
    const barChars = rawLine.match(
      new RegExp(RATING_BAR_CHAR.source, "g"),
    )?.length;
    const hadBar = (barChars ?? 0) >= 3;
    const cleaned = rawLine
      .replace(new RegExp(RATING_BAR_CHAR.source, "g"), " ")
      .replace(/\s{2,}/g, " ")
      .trim();

    const match = cleaned.match(SKILL_LEVEL_LINE);
    if (!match) continue;

    const name = match[1].replace(/[.:;,]+$/g, "").trim();
    const level = Number(match[2]);

    if (name.length < 2 || level > 100) continue;
    if (/^[\d\s.%/-]+$/.test(name)) continue;
    if (EMAIL_PATTERN.test(name) || PERIOD_PATTERN.test(name)) continue;

    const words = name.split(/\s+/);

    if (hadBar) {
      // A rating bar is a strong signal; only cap the name length.
      if (words.length > 4) continue;
    } else {
      // Without a bar, require a known skill or a short capitalized label so
      // sentences like "meningkatkan penjualan 40%" are not misread.
      const known = KNOWN_SKILLS.some(
        (skill) => skill.toLowerCase() === name.toLowerCase(),
      );
      const shortLabel =
        words.length <= 2 &&
        words.every((word) => /^[A-Z0-9\u00C0-\u00DE]/.test(word));
      if (!known && !shortLabel) continue;
    }

    const languageName = LEVEL_LANGUAGE_NAMES[name.toLowerCase()];
    const key = (languageName ?? name).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    if (languageName) {
      languages.push(languageName);
    } else {
      skillLevels.push({ name, level });
    }
  }

  return { skillLevels, languages };
}

function isNameContinuation(line: string) {
  const cleaned = line.replace(/[^\p{L}\s'-]+$/gu, "").trim();
  if (!cleaned) return null;

  const words = cleaned.split(/\s+/);
  if (words.length < 1 || words.length > 3) return null;
  if (/[0-9@/:|·,.]/.test(cleaned)) return null;

  const lowered = cleaned.toLowerCase();
  if (NAME_STOPWORDS.some((word) => lowered.includes(word))) return null;
  if (HEADLINE_KEYWORDS.some((word) => lowered.includes(word))) return null;
  if (words.some((word) => CITY_NAMES.some((city) => city.toLowerCase() === word.toLowerCase()))) {
    return null;
  }
  if (lowered === "indonesia") return null;

  const titleCased = words.every((word) =>
    /^[A-Z\u00C0-\u00DE][a-z\u00DF-\u00FF'-]+$/.test(word),
  );
  return titleCased ? words : null;
}

function detectName(
  lines: string[],
  email: string | null,
  fileName?: string | null,
) {
  const window = lines.slice(0, 25);

  for (const [index, line] of window.entries()) {
    const words = line.trim().split(/\s+/);

    if (words.length < 2 || words.length > 4) continue;
    if (/[0-9@/:|]/.test(line)) continue;

    const lowered = line.toLowerCase();
    if (NAME_STOPWORDS.some((word) => lowered.includes(word))) continue;
    if (HEADLINE_KEYWORDS.some((word) => lowered.includes(word))) continue;
    if (DEGREE_HINT.test(line) || SCHOOL_HINT.test(line)) continue;

    const titleCased = words.every((word) => /^[A-Z\u00C0-\u00DE]/.test(word));
    if (titleCased) {
      // Designed CVs often wrap a long name onto the next line.
      const continuation =
        index + 1 < lines.length ? isNameContinuation(lines[index + 1]) : null;
      const allWords =
        continuation && words.length + continuation.length <= 5
          ? [...words, ...continuation]
          : words;

      return allWords
        .map((word) => word[0] + word.slice(1).toLowerCase())
        .join(" ");
    }
  }

  // Fall back to the email local part: "aulia.rahman@x" -> "Aulia Rahman".
  const emailLocal = email ? email.split("@")[0] : "";
  if (emailLocal.length >= 5 && /[._-]/.test(emailLocal)) {
    return emailLocal
      .replace(/[._-]+/g, " ")
      .trim()
      .replace(/\b\p{L}/gu, (char) => char.toUpperCase());
  }

  // Many CVs carry the candidate name in the file name instead.
  const fromFile = nameFromFileName(fileName);
  if (fromFile) return fromFile;

  if (emailLocal.length >= 5) {
    return emailLocal[0].toUpperCase() + emailLocal.slice(1);
  }

  return "Unknown Candidate";
}

function detectHeadline(lines: string[]) {
  for (const line of lines.slice(0, 25)) {
    const cleaned = line.trim();
    if (cleaned.length < 4 || cleaned.length > 60) continue;
    if (EMAIL_PATTERN.test(cleaned) || PERIOD_PATTERN.test(cleaned)) continue;
    if (DEGREE_HINT.test(cleaned) || SCHOOL_HINT.test(cleaned)) continue;

    const lowered = cleaned.toLowerCase();
    if (HEADLINE_KEYWORDS.some((word) => lowered.includes(word))) {
      const normalized = cleaned.replace(/\s{2,}/g, " ");
      // Designed PDFs can collapse all-caps titles into one token
      // ("BACKENDDEVELOPER"); re-split it against known title words.
      if (/^[A-Z]{8,30}$/.test(normalized)) {
        const segmented = segmentCollapsedCaps(normalized);
        if (segmented) {
          return segmented.replace(/\b\p{L}/gu, (char) => char.toUpperCase());
        }
        continue;
      }
      // Title-case shouty all-caps headlines ("BACKEND DEVELOPER").
      if (normalized === normalized.toUpperCase()) {
        return normalized
          .toLowerCase()
          .replace(/\b\p{L}/gu, (char) => char.toUpperCase());
      }
      return normalized;
    }

    if (/^[A-Z]{8,30}$/.test(cleaned)) {
      const segmented = segmentCollapsedCaps(cleaned);
      if (
        segmented &&
        HEADLINE_KEYWORDS.some((word) => segmented.includes(word))
      ) {
        return segmented.replace(/\b\p{L}/gu, (char) => char.toUpperCase());
      }
    }
  }

  return "Professional";
}

function detectYearsExperience(text: string, lines: string[]) {
  const explicit = text.match(
    /(\d{1,2})\+?\s*(?:tahun|years?|yrs?)(?:\s+of)?\s+(?:pengalaman|experience|exp)\b/i,
  );
  if (explicit) {
    return Math.min(40, Number(explicit[1]));
  }

  const currentYear = new Date().getFullYear();
  let earliest: number | null = null;
  let latest: number | null = null;

  for (const [index, line] of lines.entries()) {
    // Education periods ("Universitas X 2020 - 2026") are not work
    // experience, so periods in an education context are ignored.
    if (hasEducationContext(lines, index)) continue;

    for (const match of line.matchAll(new RegExp(PERIOD_PATTERN.source, "gi"))) {
      const start = Number(match[1]);
      const end = /now|present|sekarang|current/i.test(match[2])
        ? currentYear
        : Number(match[2]);

      if (start >= 1980 && start <= currentYear && end >= start) {
        earliest = earliest === null ? start : Math.min(earliest, start);
        latest = latest === null ? end : Math.max(latest, end);
      }
    }
  }

  if (earliest !== null && latest !== null) {
    return Math.min(40, Math.max(0, Math.min(latest, currentYear) - earliest));
  }

  return 0;
}

function detectExperience(lines: string[]) {
  const entries: ParsedCvProfile["experience"] = [];

  for (let index = 0; index < lines.length && entries.length < 6; index += 1) {
    const match = lines[index].match(PERIOD_PATTERN);
    if (!match) continue;
    if (hasEducationContext(lines, index)) continue;

    const period = `${match[1]} - ${
      /now|present|sekarang|current/i.test(match[2]) ? "now" : match[2]
    }`;

    // Job title and company usually sit on the same line or the two lines
    // around the period.
    const context = [
      lines[index].replace(PERIOD_PATTERN, " "),
      lines[index - 1] ?? "",
      lines[index + 1] ?? "",
    ]
      .map((line) => line.replace(/[|•·]+/g, " ").replace(/\s{2,}/g, " ").trim())
      .filter((line) => line.length >= 3 && !EMAIL_PATTERN.test(line));

    const titleLine =
      context.find((line) =>
        HEADLINE_KEYWORDS.some((word) => line.toLowerCase().includes(word)),
      ) ?? context[0];
    const companyLine =
      context.find((line) => line !== titleLine && line.length <= 60) ?? "";

    entries.push({
      period,
      title: (titleLine ?? "Role not detected").slice(0, 80),
      company: (companyLine || "Company not detected").slice(0, 80),
    });
  }

  return entries;
}

function detectEducation(lines: string[]) {
  const entries: ParsedCvProfile["education"] = [];
  const degreePattern =
    /\b(S1|S2|S3|D3|D4|B\.?(?:Eng|Sc|A|Com)|M\.?(?:Eng|Sc|A|BA|Kom)|Ph\.?D|Sarjana|Magister|Bachelor|Master)\b/i;
  const institutionPattern =
    /\b(Universitas|University|Institut|Institute|Politeknik|Polytechnic|Sekolah Tinggi|ITB|UI|UGM|ITS|IPB|Binus|Telkom)\b/i;

  for (let index = 0; index < lines.length && entries.length < 3; index += 1) {
    if (!degreePattern.test(lines[index])) continue;

    const institutionLine = [lines[index], lines[index + 1] ?? "", lines[index - 1] ?? ""].find(
      (line) => institutionPattern.test(line),
    );

    entries.push({
      degree: lines[index].replace(/\s{2,}/g, " ").trim().slice(0, 80),
      institution: institutionLine
        ? institutionLine.replace(/\s{2,}/g, " ").trim().slice(0, 80)
        : "Institution not detected",
    });
  }

  return entries;
}

function detectSummary(lines: string[], name: string) {
  const started = lines.findIndex((line) => line.includes(name.split(" ")[0]));

  for (const line of lines.slice(Math.max(0, started + 1))) {
    const cleaned = line.trim();
    if (
      cleaned.length >= 80 &&
      !EMAIL_PATTERN.test(cleaned) &&
      !PERIOD_PATTERN.test(cleaned)
    ) {
      return cleaned.slice(0, 400);
    }
  }

  return "No summary was found in the CV. Review the original document.";
}

export function parseCvProfile(
  rawText: string,
  options?: { fileName?: string | null },
): ParsedCvProfile {
  const text = normalizeExtractedText(rawText);
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const email = text.match(EMAIL_PATTERN)?.[0] ?? null;
  const phone = text.match(PHONE_PATTERN)?.[0]?.replace(/[\s.]+/g, "") ?? null;
  const name = detectName(lines, email, options?.fileName);

  const { skillLevels, languages: levelLanguages } = detectSkillLevels(lines);

  const knownSkills = KNOWN_SKILLS.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![A-Za-z0-9+#])${escaped}(?![A-Za-z0-9+#])`, "i").test(text);
  });

  const skills = [
    ...knownSkills,
    ...skillLevels
      .map((entry) => entry.name)
      .filter(
        (skill) =>
          !knownSkills.some(
            (known) => known.toLowerCase() === skill.toLowerCase(),
          ),
      ),
  ].slice(0, 12);

  const languages = [
    ...(/(bahasa indonesia|indonesian|indonesia\s*\((?:native|natif))/i.test(text)
      ? ["Indonesian"]
      : []),
    ...(/(english|bahasa inggris)/i.test(text) ? ["English"] : []),
    ...(/(mandarin|chinese)/i.test(text) ? ["Mandarin"] : []),
    ...levelLanguages,
  ].filter((language, index, all) => all.indexOf(language) === index);

  return {
    name,
    email,
    phone,
    headline: detectHeadline(lines),
    location:
      CITY_NAMES.find((city) => new RegExp(`\\b${city}\\b`, "i").test(text)) ??
      "Indonesia",
    yearsExperience: detectYearsExperience(text, lines),
    summary: detectSummary(lines, name),
    skills,
    skillLevels,
    languages: languages.length > 0 ? languages : ["Indonesian"],
    experience: detectExperience(lines),
    education: detectEducation(lines),
  };
}
