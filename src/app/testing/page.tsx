"use client";

import {
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  CloudUpload,
  CopyCheck,
  FileSearch,
  FileText,
  LayoutDashboard,
  LoaderCircle,
  MapPin,
  ScanText,
  Upload,
  UserRound,
  UsersRound,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import dashboardStyles from "@/components/review-dashboard.module.css";
import styles from "@/app/testing/testing.module.css";

type StepState = "pending" | "active" | "done" | "failed";

type UploadCandidate = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  headline: string;
  yearsExperience: number;
  location: string;
  summary: string;
  skills: string[];
  languages: string[];
  skillLevels: Array<{ name: string; level: number }>;
};

type UploadResult = {
  extractionMethod: string | null;
  pageCount: number | null;
  ocrPageCount: number | null;
  extractedChars: number | null;
  rawText: string | null;
  rawTextTruncated: boolean;
  candidate: UploadCandidate | null;
};

type UploadEntry = {
  key: string;
  fileName: string;
  fileSize: number;
  uploadId: string | null;
  status: string | null;
  duplicate: boolean;
  finished: boolean;
  failed: boolean;
  message: string | null;
  result: UploadResult | null;
  showRawText: boolean;
};

const steps = [
  { id: "upload", label: "Upload" },
  { id: "extract", label: "Ekstraksi" },
  { id: "parse", label: "Parsing" },
  { id: "done", label: "Selesai" },
] as const;

type StepId = (typeof steps)[number]["id"];

function stepStates(entry: UploadEntry): Record<StepId, StepState> {
  const state: Record<StepId, StepState> = {
    upload: "pending",
    extract: "pending",
    parse: "pending",
    done: "pending",
  };

  if (entry.uploadId === null && !entry.failed) {
    state.upload = "active";
    return state;
  }

  if (entry.uploadId === null && entry.failed) {
    state.upload = "failed";
    return state;
  }

  state.upload = "done";

  if (entry.failed && !entry.finished) {
    state.extract = "failed";
    return state;
  }

  switch (entry.status) {
    case "UPLOADED":
    case "EXTRACTING":
      state.extract = "active";
      break;
    case "PARSING":
    case "SCORING":
      state.extract = "done";
      state.parse = "active";
      break;
    case "READY":
      state.extract = "done";
      state.parse = "done";
      state.done = "done";
      break;
    case "FAILED":
      state.extract = entry.result?.rawText ? "done" : "failed";
      if (entry.result?.rawText) state.parse = "failed";
      break;
    default:
      state.extract = "active";
  }

  return state;
}

function formatBytes(size: number) {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${size} B`;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function parseCandidate(value: unknown): UploadCandidate | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || typeof record.name !== "string") {
    return null;
  }

  return {
    id: record.id,
    name: record.name,
    email: asString(record.email),
    phone: asString(record.phone),
    headline: asString(record.headline) ?? "",
    yearsExperience: asNumber(record.yearsExperience) ?? 0,
    location: asString(record.location) ?? "",
    summary: asString(record.summary) ?? "",
    skills: Array.isArray(record.skills)
      ? record.skills.filter((item): item is string => typeof item === "string")
      : [],
    languages: Array.isArray(record.languages)
      ? record.languages.filter(
          (item): item is string => typeof item === "string",
        )
      : [],
    skillLevels: Array.isArray(record.skillLevels)
      ? record.skillLevels.filter(
          (item): item is { name: string; level: number } =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as Record<string, unknown>).name === "string" &&
            typeof (item as Record<string, unknown>).level === "number",
        )
      : [],
  };
}

function parseResult(value: Record<string, unknown>): UploadResult {
  return {
    extractionMethod: asString(value.extractionMethod),
    pageCount: asNumber(value.pageCount),
    ocrPageCount: asNumber(value.ocrPageCount),
    extractedChars: asNumber(value.extractedChars),
    rawText: asString(value.rawText),
    rawTextTruncated: value.rawTextTruncated === true,
    candidate: parseCandidate(value.candidate),
  };
}

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function statusMeta(entry: UploadEntry) {
  if (entry.duplicate) {
    return { label: "Duplikat", className: styles.statusDuplicate };
  }
  if (entry.failed || entry.status === "FAILED") {
    return { label: "Gagal", className: styles.statusFailed };
  }
  if (entry.status === "READY") {
    return { label: "Selesai", className: styles.statusReady };
  }
  if (entry.status === "PARSING" || entry.status === "SCORING") {
    return { label: "Parsing", className: styles.statusActive };
  }
  if (entry.status === "EXTRACTING") {
    return { label: "Ekstraksi", className: styles.statusActive };
  }
  if (entry.uploadId) {
    return { label: "Antrean", className: styles.statusQueued };
  }
  return { label: "Mengunggah…", className: styles.statusActive };
}

function StepIndicator({ state }: { state: StepState }) {
  if (state === "done") {
    return <CheckCircle2 size={16} className={styles.stepDone} />;
  }
  if (state === "failed") {
    return <XCircle size={16} className={styles.stepFailed} />;
  }
  if (state === "active") {
    return <LoaderCircle size={16} className={styles.spin} />;
  }
  return <CircleDashed size={16} className={styles.stepPending} />;
}

export default function TestingUploadPage() {
  const [entries, setEntries] = useState<UploadEntry[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedEntry =
    entries.find((entry) => entry.key === selectedKey) ?? entries[0] ?? null;

  const metrics = useMemo(
    () => ({
      total: entries.length,
      ready: entries.filter((entry) => entry.status === "READY").length,
      processing: entries.filter(
        (entry) => !entry.finished && !entry.failed,
      ).length,
      failed: entries.filter((entry) => entry.failed).length,
    }),
    [entries],
  );

  const patchEntry = (key: string, patch: Partial<UploadEntry>) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.key === key ? { ...entry, ...patch } : entry,
      ),
    );
  };

  const fetchResult = async (key: string, uploadId: string) => {
    const response = await fetch(`/api/uploads/${uploadId}/result`);
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok || typeof data !== "object" || data === null) return;

    const record = data as Record<string, unknown>;
    patchEntry(key, {
      status: asString(record.status),
      result: parseResult(record),
    });
  };

  const uploadFile = async (file: File) => {
    const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    setEntries((current) => [
      {
        key,
        fileName: file.name,
        fileSize: file.size,
        uploadId: null,
        status: null,
        duplicate: false,
        finished: false,
        failed: false,
        message: null,
        result: null,
        showRawText: false,
      },
      ...current,
    ]);
    setSelectedKey(key);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/uploads", { method: "POST", body });
      const payload: unknown = await response.json().catch(() => null);
      const record =
        typeof payload === "object" && payload !== null
          ? (payload as Record<string, unknown>)
          : {};

      if (!response.ok) {
        const duplicateId =
          response.status === 409 ? asString(record.uploadId) : null;

        if (duplicateId) {
          patchEntry(key, {
            duplicate: true,
            finished: true,
            uploadId: duplicateId,
            status: asString(record.status),
            message:
              "Hash file identik dengan CV yang sudah tersimpan. Hasil lama ditampilkan.",
          });
          await fetchResult(key, duplicateId);
          return;
        }

        patchEntry(key, {
          failed: true,
          finished: true,
          message:
            asString(record.error) ??
            `Upload gagal dengan status HTTP ${response.status}.`,
        });
        return;
      }

      const uploadId = asString(record.uploadId);
      if (!uploadId) {
        patchEntry(key, {
          failed: true,
          finished: true,
          message: "Server menerima upload tetapi tidak mengembalikan ID.",
        });
        return;
      }

      patchEntry(key, { uploadId, status: asString(record.status) });

      for (let attempt = 0; attempt < 40; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1_500));

        const poll = await fetch(`/api/uploads/${uploadId}`);
        if (!poll.ok) continue;

        const data: unknown = await poll.json().catch(() => null);
        if (typeof data !== "object" || data === null) continue;

        const upload = data as Record<string, unknown>;
        const status = asString(upload.status);
        patchEntry(key, { status });

        if (status === "READY") {
          patchEntry(key, {
            finished: true,
            message: "Ekstraksi dan parsing selesai.",
          });
          await fetchResult(key, uploadId);
          return;
        }

        if (status === "FAILED") {
          patchEntry(key, {
            failed: true,
            finished: true,
            message:
              asString(upload.error) ?? "Pemrosesan gagal tanpa detail.",
          });
          await fetchResult(key, uploadId);
          return;
        }
      }

      patchEntry(key, {
        finished: true,
        message:
          "Pemrosesan melewati 60 detik. Pastikan worker masih berjalan.",
      });
    } catch (error: unknown) {
      console.error("Testing upload failed.", error);
      patchEntry(key, {
        failed: true,
        finished: true,
        message: "Koneksi ke server gagal. Coba lagi.",
      });
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      void uploadFile(file);
    }
  };

  return (
    <main className={dashboardStyles.shell}>
      <a className={dashboardStyles.skipLink} href="#main-content">
        Lewati ke konten utama
      </a>
      <header className={dashboardStyles.commandBar}>
        <Link
          className={dashboardStyles.brand}
          href="/"
          aria-label="CandidAI dashboard"
        >
          <span className={dashboardStyles.brandMark} aria-hidden="true">
            <span />
            <span />
          </span>
          <span>
            <strong>CandidAI</strong>
            <small>Meja seleksi</small>
          </span>
        </Link>

        <nav
          className={dashboardStyles.navigation}
          aria-label="Navigasi utama"
        >
          <Link className={dashboardStyles.navItem} href="/">
            <LayoutDashboard size={16} />
            Papan seleksi
          </Link>
          <a className={dashboardStyles.navItem} href="#uploads">
            <UsersRound size={16} />
            Berkas sesi
          </a>
          <a className={dashboardStyles.navItemActive} href="#ocr-lab">
            <FileSearch size={16} />
            Uji ekstraksi
          </a>
        </nav>

        <div className={dashboardStyles.workspaceIdentity}>
          <span>DEV</span>
          <div>
            <strong>Local environment</strong>
            <small>Ruang diagnostik</small>
          </div>
        </div>
      </header>

      <section className={dashboardStyles.workspace}>
        <header className={dashboardStyles.topbar}>
          <div className={dashboardStyles.breadcrumb}>
            <span>Diagnostik</span>
            <strong>OCR dan parsing CV</strong>
          </div>
          <div className={dashboardStyles.topbarActions}>
            <Link className={dashboardStyles.labLink} href="/">
              <ArrowLeft size={15} />
              <span>Kembali ke papan seleksi</span>
            </Link>
            <div className={dashboardStyles.profile}>
              <span>DEV</span>
              <strong>Testing</strong>
            </div>
          </div>
        </header>

        <div className={dashboardStyles.content} id="main-content">
          <section className={styles.pageHeader} id="ocr-lab">
            <div>
              <span className={styles.pageKicker}>Ruang diagnostik</span>
              <h1>OCR dan parsing CV</h1>
              <p>
                Uji jalur upload, pantau setiap tahap, lalu periksa data hasil
                ekstraksi dalam satu layar.
              </p>
            </div>
            <button
              className={dashboardStyles.primaryButton}
              type="button"
              onClick={() => inputRef.current?.click()}
            >
              <Upload size={17} />
              Pilih CV
            </button>
          </section>

          <section
            className={dashboardStyles.metrics}
            aria-label="Ringkasan sesi upload"
          >
            <div>
              <span>File sesi ini</span>
              <strong>{metrics.total}</strong>
            </div>
            <div>
              <span>Selesai</span>
              <strong>{metrics.ready}</strong>
            </div>
            <div>
              <span>Diproses</span>
              <strong>{metrics.processing}</strong>
            </div>
            <div>
              <span>Gagal</span>
              <strong>{metrics.failed}</strong>
            </div>
          </section>

          <section className={styles.labGrid}>
            <div className={styles.intakeColumn}>
              <section className={styles.uploadPanel}>
                <div className={styles.panelHeading}>
                  <div>
                    <h2>Upload CV</h2>
                    <p>PDF atau DOCX, maksimal 8 MB per file.</p>
                  </div>
                  <CloudUpload size={19} />
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Pilih atau letakkan file CV"
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      inputRef.current?.click();
                    }
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragActive(false);
                    handleFiles(event.dataTransfer.files);
                  }}
                  className={`${styles.dropzone} ${
                    dragActive ? styles.dropzoneActive : ""
                  }`}
                >
                  <span className={styles.dropIcon}>
                    <Upload size={20} />
                  </span>
                  <strong>Letakkan file di sini</strong>
                  <p>atau klik untuk memilih beberapa CV</p>
                  <span className={styles.fileRule}>PDF / DOCX / 8 MB</span>
                </div>

                <input
                  ref={inputRef}
                  type="file"
                  accept=".pdf,.docx"
                  aria-label="Pilih file CV"
                  name="cv-upload"
                  multiple
                  className={styles.hiddenInput}
                  onChange={(event) => {
                    handleFiles(event.target.files);
                    event.target.value = "";
                  }}
                />
              </section>

              <section className={styles.queuePanel} id="uploads">
                <div className={styles.panelHeading}>
                  <div>
                    <h2>Antrean sesi</h2>
                    <p>{entries.length} file di browser ini.</p>
                  </div>
                </div>

                {entries.length > 0 ? (
                  <div className={styles.queueList}>
                    {entries.map((entry) => {
                      const meta = statusMeta(entry);

                      return (
                        <button
                          className={`${styles.queueRow} ${
                            selectedEntry?.key === entry.key
                              ? styles.queueRowActive
                              : ""
                          }`}
                          key={entry.key}
                          type="button"
                          onClick={() => setSelectedKey(entry.key)}
                        >
                          <span className={styles.fileIcon}>
                            <FileText size={16} />
                          </span>
                          <span className={styles.queueFile}>
                            <strong>{entry.fileName}</strong>
                            <small>{formatBytes(entry.fileSize)}</small>
                          </span>
                          <span
                            className={`${styles.statusBadge} ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className={styles.queueEmpty}>
                    <FileText size={21} />
                    <strong>Antrean masih kosong</strong>
                    <p>File yang dipilih akan muncul di sini.</p>
                  </div>
                )}
              </section>
            </div>

            <section className={styles.inspectorPanel} aria-live="polite">
              {selectedEntry ? (
                <UploadInspector
                  entry={selectedEntry}
                  onToggleRaw={() =>
                    patchEntry(selectedEntry.key, {
                      showRawText: !selectedEntry.showRawText,
                    })
                  }
                />
              ) : (
                <div className={styles.inspectorEmpty}>
                  <ScanText size={28} />
                  <strong>Belum ada hasil untuk diperiksa</strong>
                  <p>
                    Upload satu CV. Status proses, metadata ekstraksi, kandidat,
                    dan teks mentah akan tampil di panel ini.
                  </p>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                  >
                    Pilih CV
                  </button>
                </div>
              )}
            </section>
          </section>
        </div>
      </section>
    </main>
  );
}

function UploadInspector({
  entry,
  onToggleRaw,
}: {
  entry: UploadEntry;
  onToggleRaw: () => void;
}) {
  const states = stepStates(entry);
  const result = entry.result;
  const candidate = result?.candidate ?? null;
  const meta = statusMeta(entry);

  return (
    <>
      <header className={styles.inspectorHeader}>
        <div className={styles.inspectorFile}>
          <span className={styles.fileIconLarge}>
            <FileText size={19} />
          </span>
          <div>
            <h2>{entry.fileName}</h2>
            <p>
              {formatBytes(entry.fileSize)}
              {entry.uploadId ? ` / ${entry.uploadId.slice(0, 8)}` : ""}
            </p>
          </div>
        </div>
        <span className={`${styles.statusBadge} ${meta.className}`}>
          {entry.duplicate ? <CopyCheck size={12} /> : null}
          {meta.label}
        </span>
      </header>

      <div className={styles.processGrid}>
        {steps.map((step, index) => (
          <div className={styles.processStep} key={step.id}>
            <StepIndicator state={states[step.id]} />
            <span>
              <small>0{index + 1}</small>
              <strong>{step.label}</strong>
            </span>
          </div>
        ))}
      </div>

      {entry.message ? (
        <div
          className={`${styles.message} ${
            entry.failed ? styles.messageFailed : ""
          }`}
        >
          {entry.message}
        </div>
      ) : null}

      {result ? (
        <>
          <section className={styles.metadata}>
            <div>
              <span>Metode</span>
              <strong>
                {result.extractionMethod ?? "-"}
                {result.ocrPageCount ? " + OCR" : ""}
              </strong>
            </div>
            <div>
              <span>Halaman</span>
              <strong>{result.pageCount ?? "-"}</strong>
            </div>
            <div>
              <span>Halaman OCR</span>
              <strong>{result.ocrPageCount ?? 0}</strong>
            </div>
            <div>
              <span>Karakter</span>
              <strong>
                {result.extractedChars?.toLocaleString("id-ID") ?? "-"}
              </strong>
            </div>
          </section>

          {candidate ? (
            <section className={styles.candidateResult}>
              <div className={styles.resultHeading}>
                <div className={styles.candidateIdentity}>
                  <span>{initialsFor(candidate.name)}</span>
                  <div>
                    <p>Hasil parsing kandidat</p>
                    <h2>{candidate.name}</h2>
                    <strong>{candidate.headline || "Headline tidak ditemukan"}</strong>
                  </div>
                </div>
                <div className={styles.candidateLocation}>
                  <MapPin size={14} />
                  {candidate.location || "Lokasi tidak ditemukan"}
                </div>
              </div>

              <div className={styles.contactGrid}>
                <div>
                  <span>Email</span>
                  <strong>{candidate.email || "Tidak ditemukan"}</strong>
                </div>
                <div>
                  <span>Telepon</span>
                  <strong>{candidate.phone || "Tidak ditemukan"}</strong>
                </div>
                <div>
                  <span>Pengalaman</span>
                  <strong>{candidate.yearsExperience} tahun</strong>
                </div>
                <div>
                  <span>Bahasa</span>
                  <strong>
                    {candidate.languages.length > 0
                      ? candidate.languages.join(", ")
                      : "Tidak ditemukan"}
                  </strong>
                </div>
              </div>

              {candidate.summary ? (
                <div className={styles.resultSection}>
                  <h3>Ringkasan</h3>
                  <p>{candidate.summary}</p>
                </div>
              ) : null}

              {candidate.skills.length > 0 ? (
                <div className={styles.resultSection}>
                  <h3>Keahlian terdeteksi</h3>
                  <div className={styles.skillTags}>
                    {candidate.skills.map((skill) => (
                      <span key={skill}>{skill}</span>
                    ))}
                  </div>
                </div>
              ) : null}

              {candidate.skillLevels.length > 0 ? (
                <div className={styles.resultSection}>
                  <h3>Level dari visual CV</h3>
                  <div className={styles.skillLevels}>
                    {candidate.skillLevels.map((skill) => (
                      <div key={skill.name}>
                        <span>{skill.name}</span>
                        <strong>{skill.level}%</strong>
                        <div aria-hidden="true">
                          <i
                            style={{
                              width: `${Math.min(100, skill.level)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ) : (
            <div className={styles.noCandidate}>
              <UserRound size={22} />
              <strong>Data kandidat belum tersedia.</strong>
            </div>
          )}

          {result.rawText ? (
            <section className={styles.rawSection}>
              <div>
                <div>
                  <ScanText size={16} />
                  <h3>Teks hasil ekstraksi</h3>
                </div>
                <button type="button" onClick={onToggleRaw}>
                  {entry.showRawText ? "Tutup" : "Buka teks"}
                </button>
              </div>
              {entry.showRawText ? (
                <pre>
                  {result.rawText}
                  {result.rawTextTruncated
                    ? "\n\n(teks dipotong untuk tampilan)"
                    : ""}
                </pre>
              ) : null}
            </section>
          ) : null}
        </>
      ) : entry.failed ? (
        <div className={styles.processingState}>
          <XCircle size={25} />
          <strong>Proses berhenti sebelum hasil tersedia.</strong>
          <p>Periksa pesan error di atas dan log worker.</p>
        </div>
      ) : (
        <div className={styles.processingState}>
          <LoaderCircle className={styles.spin} size={25} />
          <strong>Pipeline sedang berjalan</strong>
          <p>Panel hasil akan diperbarui setelah ekstraksi dan parsing selesai.</p>
        </div>
      )}
    </>
  );
}
