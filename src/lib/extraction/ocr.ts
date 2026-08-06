import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const TESSERACT_BIN = process.env.TESSERACT_BIN ?? "tesseract";
const OCR_LANGUAGES = "ind+eng";
const OCR_RENDER_DPI = "300";
const OCR_TIMEOUT_MS = 120_000;
const UNLIMITED_OCR_DEFAULT_MODEL = "baidu/Unlimited-OCR";
const UNLIMITED_OCR_DEFAULT_TIMEOUT_MS = 180_000;
const UNLIMITED_OCR_DEFAULT_MAX_TOKENS = 8_192;

export type OcrProvider = "tesseract" | "unlimited";

export type OcrPageResult = {
  text: string;
  provider: OcrProvider;
};

type UnlimitedOcrConfig = {
  endpoint: URL;
  model: string;
  apiKey: string | null;
  timeoutMs: number;
  maxTokens: number;
};

function readPositiveInteger(
  name: string,
  fallback: number,
  maximum: number,
) {
  const raw = process.env[name]?.trim();

  if (!raw) {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value <= 0 || value > maximum) {
    throw new Error(`${name} must be an integer between 1 and ${maximum}.`);
  }

  return value;
}

export function activeOcrProvider(): OcrProvider {
  const configured = process.env.OCR_PROVIDER?.trim().toLowerCase();
  const provider =
    configured || (process.env.UNLIMITED_OCR_BASE_URL ? "unlimited" : "tesseract");

  if (provider !== "tesseract" && provider !== "unlimited") {
    throw new Error('OCR_PROVIDER must be either "tesseract" or "unlimited".');
  }

  return provider;
}

function unlimitedOcrConfig(): UnlimitedOcrConfig {
  const rawBaseUrl = process.env.UNLIMITED_OCR_BASE_URL?.trim();

  if (!rawBaseUrl) {
    throw new Error(
      "UNLIMITED_OCR_BASE_URL is required when OCR_PROVIDER=unlimited.",
    );
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(rawBaseUrl.endsWith("/") ? rawBaseUrl : `${rawBaseUrl}/`);
  } catch {
    throw new Error("UNLIMITED_OCR_BASE_URL must be a valid URL.");
  }

  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new Error("UNLIMITED_OCR_BASE_URL must use http or https.");
  }

  const endpoint = new URL(baseUrl);
  const basePath = endpoint.pathname.replace(/\/+$/, "");

  if (basePath.endsWith("/v1/chat/completions")) {
    endpoint.pathname = basePath;
  } else if (basePath.endsWith("/v1")) {
    endpoint.pathname = `${basePath}/chat/completions`;
  } else {
    endpoint.pathname = `${basePath}/v1/chat/completions`;
  }

  endpoint.search = "";
  endpoint.hash = "";

  return {
    endpoint,
    model:
      process.env.UNLIMITED_OCR_MODEL?.trim() || UNLIMITED_OCR_DEFAULT_MODEL,
    apiKey: process.env.UNLIMITED_OCR_API_KEY?.trim() || null,
    timeoutMs: readPositiveInteger(
      "UNLIMITED_OCR_TIMEOUT_MS",
      UNLIMITED_OCR_DEFAULT_TIMEOUT_MS,
      3_600_000,
    ),
    maxTokens: readPositiveInteger(
      "UNLIMITED_OCR_MAX_TOKENS",
      UNLIMITED_OCR_DEFAULT_MAX_TOKENS,
      32_768,
    ),
  };
}

export function cleanUnlimitedOcrOutput(raw: string) {
  return raw
    .replace(/<\|det\|>[\s\S]*?<\|\/det\|>/g, " ")
    .replaceAll("<|ref|>", "")
    .replaceAll("<|/ref|>", "")
    .trim();
}

function readUnlimitedOcrContent(payload: unknown) {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("choices" in payload) ||
    !Array.isArray(payload.choices)
  ) {
    return null;
  }

  const firstChoice = payload.choices[0];

  if (
    typeof firstChoice !== "object" ||
    firstChoice === null ||
    !("message" in firstChoice) ||
    typeof firstChoice.message !== "object" ||
    firstChoice.message === null ||
    !("content" in firstChoice.message) ||
    typeof firstChoice.message.content !== "string"
  ) {
    return null;
  }

  return firstChoice.message.content;
}

export async function ocrImageWithUnlimited(
  imageBytes: Uint8Array,
  mimeType = "image/png",
) {
  const config = unlimitedOcrConfig();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }

  const response = await fetch(config.endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "<image>document parsing." },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${Buffer.from(imageBytes).toString("base64")}`,
              },
            },
          ],
        },
      ],
      max_tokens: config.maxTokens,
      temperature: 0,
      skip_special_tokens: false,
      vllm_xargs: {
        ngram_size: 35,
        window_size: 128,
      },
    }),
    signal: AbortSignal.timeout(config.timeoutMs),
  });

  if (!response.ok) {
    const details = (await response.text())
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 300);
    throw new Error(
      `Unlimited-OCR responded with status ${response.status}${details ? `: ${details}` : "."}`,
    );
  }

  const content = readUnlimitedOcrContent(await response.json());

  if (!content) {
    throw new Error("Unlimited-OCR returned an invalid chat completion.");
  }

  const text = cleanUnlimitedOcrOutput(content);

  if (!text) {
    throw new Error("Unlimited-OCR returned an empty document.");
  }

  return text;
}

async function ocrImageWithTesseract(imagePath: string, outputBase: string) {
  await execFileAsync(
    TESSERACT_BIN,
    [imagePath, outputBase, "-l", OCR_LANGUAGES, "--psm", "3"],
    { timeout: OCR_TIMEOUT_MS },
  );

  return readFile(`${outputBase}.txt`, "utf8");
}

// Render one PDF page with poppler, then route it through the configured OCR
// provider. Timeouts prevent corrupt documents or a stalled model server from
// wedging a BullMQ worker indefinitely.
export async function ocrPdfPage(
  pdfBytes: Uint8Array,
  pageNumber: number,
): Promise<OcrPageResult> {
  const workDir = await mkdtemp(path.join(tmpdir(), "candidai-ocr-"));

  try {
    const pdfPath = path.join(workDir, "input.pdf");
    const imagePrefix = path.join(workDir, "page");
    await writeFile(pdfPath, pdfBytes);

    await execFileAsync(
      "pdftoppm",
      [
        "-f",
        String(pageNumber),
        "-l",
        String(pageNumber),
        "-r",
        OCR_RENDER_DPI,
        "-gray",
        "-png",
        pdfPath,
        imagePrefix,
      ],
      { timeout: OCR_TIMEOUT_MS },
    );

    // poppler pads the page suffix based on total page count.
    const imageName = (await readdir(workDir)).find(
      (name) => name.startsWith("page") && name.endsWith(".png"),
    );

    if (!imageName) {
      throw new Error(`Page ${pageNumber} could not be rendered for OCR.`);
    }

    const provider = activeOcrProvider();
    const imagePath = path.join(workDir, imageName);
    const outputBase = path.join(workDir, "ocr");
    const text =
      provider === "unlimited"
        ? await ocrImageWithUnlimited(await readFile(imagePath))
        : await ocrImageWithTesseract(imagePath, outputBase);

    return { text, provider };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
