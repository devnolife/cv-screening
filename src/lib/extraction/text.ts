const LIGATURES: Record<string, string> = {
  "\uFB00": "ff",
  "\uFB01": "fi",
  "\uFB02": "fl",
  "\uFB03": "ffi",
  "\uFB04": "ffl",
};

export function normalizeExtractedText(raw: string) {
  let text = raw.normalize("NFKC");

  for (const [ligature, replacement] of Object.entries(LIGATURES)) {
    text = text.replaceAll(ligature, replacement);
  }

  return (
    text
      .replace(/\r\n?/g, "\n")
      // De-hyphenate words broken across line ends: "penga-\nlaman" -> "pengalaman"
      .replace(/([A-Za-z\u00C0-\u024F])-\n([a-z\u00C0-\u024F])/g, "$1$2")
      // Collapse letter-spaced words from designed CVs before whitespace is
      // squeezed: "S K I L L S" -> "SKILLS". Word gaps use wider spacing, so
      // "S Y A M S U L  A L A M" becomes "SYAMSUL  ALAM".
      .replace(
        /(?<![\p{L}\p{N}])(\p{Lu}(?: \p{Lu}){2,})(?![ ]?[\p{L}\p{N}])/gu,
        (match) => match.replaceAll(" ", ""),
      )
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim()
  );
}

export type PageTriage = {
  needsOcr: boolean;
  reason: "empty" | "sparse" | "garbled" | "ok";
};

// Decide per page whether the embedded text layer is trustworthy or the
// page must go through OCR.
export function triagePageText(text: string): PageTriage {
  const cleaned = text.replace(/\s+/g, " ").trim();

  if (cleaned.length === 0) {
    return { needsOcr: true, reason: "empty" };
  }

  if (cleaned.length < 120) {
    return { needsOcr: true, reason: "sparse" };
  }

  const letters = cleaned.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  const replacementChars = cleaned.match(/\uFFFD/g)?.length ?? 0;
  const letterRatio = letters / cleaned.length;

  if (letterRatio < 0.55 || replacementChars / cleaned.length > 0.01) {
    return { needsOcr: true, reason: "garbled" };
  }

  return { needsOcr: false, reason: "ok" };
}
