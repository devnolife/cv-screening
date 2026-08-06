import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

import { ocrPdfPage, type OcrProvider } from "@/lib/extraction/ocr";
import { normalizeExtractedText, triagePageText } from "@/lib/extraction/text";

export type ExtractionResult = {
  text: string;
  method: "text-layer" | "ocr" | "mixed" | "docx";
  ocrProvider: OcrProvider | null;
  pageCount: number;
  ocrPageCount: number;
};

const MIN_DOCUMENT_CHARS = 180;

export async function extractPdf(bytes: Uint8Array): Promise<ExtractionResult> {
  // unpdf consumes the buffer it is given, so hand it a copy and keep the
  // original for the OCR renderer.
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { totalPages, text: pageTexts } = await extractText(pdf);

  const pages: string[] = [];
  let ocrPageCount = 0;
  let ocrProvider: OcrProvider | null = null;

  for (let index = 0; index < totalPages; index += 1) {
    const layerText = pageTexts[index] ?? "";
    const triage = triagePageText(layerText);

    if (!triage.needsOcr) {
      pages.push(layerText);
      continue;
    }

    const ocr = await ocrPdfPage(bytes, index + 1);
    ocrPageCount += 1;
    ocrProvider = ocr.provider;
    // Keep whichever source recovered more content from the page.
    pages.push(
      ocr.text.trim().length > layerText.trim().length ? ocr.text : layerText,
    );
  }

  const text = normalizeExtractedText(pages.join("\n\n"));

  if (text.length < MIN_DOCUMENT_CHARS) {
    throw new Error(
      "The document did not contain enough readable text after extraction.",
    );
  }

  const method =
    ocrPageCount === 0 ? "text-layer" : ocrPageCount === totalPages ? "ocr" : "mixed";

  return { text, method, ocrProvider, pageCount: totalPages, ocrPageCount };
}

export async function extractDocx(bytes: Uint8Array): Promise<ExtractionResult> {
  const { value } = await mammoth.extractRawText({
    buffer: Buffer.from(bytes),
  });
  const text = normalizeExtractedText(value);

  if (text.length < MIN_DOCUMENT_CHARS) {
    throw new Error(
      "The document did not contain enough readable text after extraction.",
    );
  }

  return {
    text,
    method: "docx",
    ocrProvider: null,
    pageCount: 1,
    ocrPageCount: 0,
  };
}

export async function extractCvText(
  bytes: Uint8Array,
  fileType: "pdf" | "docx",
): Promise<ExtractionResult> {
  return fileType === "pdf" ? extractPdf(bytes) : extractDocx(bytes);
}
