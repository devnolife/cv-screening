"use client";

import {
  BriefcaseBusiness,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  FileSearch,
  FileText,
  Globe2,
  GraduationCap,
  Languages,
  LayoutDashboard,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";

import styles from "@/components/review-dashboard.module.css";
import {
  pipelineStages,
  type DashboardCandidate,
  type DashboardData,
  type PipelineStage,
  type WebPresence,
} from "@/types/dashboard";

const stageClassNames: Record<PipelineStage, string> = {
  New: styles.stageNew,
  Shortlist: styles.stageShortlist,
  Interview: styles.stageInterview,
  Offer: styles.stageOffer,
  Reject: styles.stageReject,
};

const stageLabels: Record<PipelineStage, string> = {
  New: "Baru",
  Shortlist: "Shortlist",
  Interview: "Wawancara",
  Offer: "Penawaran",
  Reject: "Ditolak",
};

const webKindLabels: Record<WebPresence["links"][number]["kind"], string> = {
  linkedin: "LinkedIn",
  github: "GitHub",
  portfolio: "Portfolio",
  other: "Web",
};

const MAX_CV_BYTES = 8 * 1024 * 1024;
const MAX_UPLOAD_BATCH = 1000;
const UPLOAD_REQUEST_CONCURRENCY = 4;

type UploadOutcome =
  | { kind: "queued"; uploadId: string }
  | { kind: "duplicate"; uploadId: string }
  | { kind: "failed"; message: string };

type ToastTone = "info" | "success" | "error";

type Toast = { id: number; message: string; tone: ToastTone };

type UploadProgress = {
  phase: "uploading" | "extracting" | "done";
  total: number;
  completed: number;
  queued: number;
  duplicates: number;
  failed: number;
  baseline: number;
};

const TOAST_DISMISS_MS: Record<ToastTone, number> = {
  info: 4500,
  success: 5000,
  error: 9000,
};

const EXTRACTION_POLL_MS = 5_000;
const EXTRACTION_MAX_POLLS = 24;

function scoreLabel(score: number | null) {
  if (score === null) return "Menunggu penilaian";
  if (score >= 90) return "Sangat sesuai";
  if (score >= 80) return "Sesuai";
  if (score >= 70) return "Perlu ditinjau";
  return "Kecocokan rendah";
}

function isStatusUpdate(
  value: unknown,
): value is { status: PipelineStage; updatedAt: string } {
  if (typeof value !== "object" || value === null) return false;

  return (
    "updatedAt" in value &&
    typeof value.updatedAt === "string" &&
    "status" in value &&
    pipelineStages.some((stage) => stage === value.status)
  );
}

function WebPresenceSection({
  candidate,
  busy,
  onSearch,
}: {
  candidate: DashboardCandidate;
  busy: boolean;
  onSearch: () => void;
}) {
  const presence = candidate.webPresence;
  const searching =
    busy || presence?.status === "PENDING" || presence?.status === "SEARCHING";

  return (
    <section className={styles.detailSection}>
      <div className={styles.sectionHeading}>
        <div>
          <Globe2 size={16} />
          <h3>Jejak publik</h3>
        </div>
        {presence?.searchedAt ? (
          <span>
            {new Date(presence.searchedAt).toLocaleDateString("id-ID")}
          </span>
        ) : null}
      </div>

      {searching ? (
        <div className={styles.enrichSkeleton} aria-live="polite">
          <div className={styles.inlineState}>
            <LoaderCircle className={styles.spin} size={16} />
            Mencari profil publik yang cocok…
          </div>
          <ul className={styles.skeletonList} aria-hidden="true">
            {[0, 1, 2].map((row) => (
              <li className={styles.skeletonRow} key={row}>
                <span className={styles.skeletonChip} />
                <span className={styles.skeletonLine} />
              </li>
            ))}
          </ul>
        </div>
      ) : presence?.status === "READY" ? (
        <>
          {presence.links.length > 0 ? (
            <ul className={styles.webList}>
              {presence.links.map((link) => (
                <li key={link.url}>
                  <span className={styles.webKind}>
                    {webKindLabels[link.kind]}
                  </span>
                  <span className={styles.webLinkBody}>
                    <a
                      href={link.url}
                      rel="noopener noreferrer nofollow"
                      target="_blank"
                    >
                      {link.title}
                    </a>
                    <span>{link.snippet || link.url}</span>
                  </span>
                  <strong>{Math.round(link.confidence * 100)}%</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.sectionEmpty}>
              Belum ada profil publik dengan tingkat kecocokan yang memadai.
            </p>
          )}
          <button
            className={styles.textButton}
            disabled={busy}
            onClick={onSearch}
            type="button"
          >
            <RefreshCw size={14} />
            Cari ulang
          </button>
        </>
      ) : presence?.status === "FAILED" ? (
        <>
          <p className={styles.sectionEmpty}>
            Pencarian web gagal. Coba kembali beberapa saat lagi.
          </p>
          <button
            className={styles.textButton}
            disabled={busy}
            onClick={onSearch}
            type="button"
          >
            <RefreshCw size={14} />
            Coba lagi
          </button>
        </>
      ) : (
        <>
          <p className={styles.sectionEmpty}>
            Temukan LinkedIn, GitHub, atau portfolio yang kemungkinan dimiliki
            kandidat ini.
          </p>
          <button
            className={styles.textButton}
            disabled={busy}
            onClick={onSearch}
            type="button"
          >
            <Search size={14} />
            Cari profil
          </button>
        </>
      )}
    </section>
  );
}

export default function Dashboard({
  initialData,
}: {
  initialData: DashboardData;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const focusCandidateIdRef = useRef<string | null>(null);
  const [candidates, setCandidates] = useState(initialData.candidates);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialData.candidates[0]?.id ?? null,
  );
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [minimumScore, setMinimumScore] = useState<"all" | "70" | "85">(
    "all",
  );
  const [stageFilter, setStageFilter] = useState<"all" | PipelineStage>("all");
  const [toast, setToast] = useState<Toast | null>(null);
  const [toastPaused, setToastPaused] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(
    null,
  );
  const [enrichBusyId, setEnrichBusyId] = useState<string | null>(null);
  const [pendingStage, setPendingStage] = useState<PipelineStage | null>(null);
  const [pendingApplicationId, setPendingApplicationId] = useState<
    string | null
  >(null);
  const [isRefreshing, startRefresh] = useTransition();
  const toastSeedRef = useRef(0);
  const extractionPollsRef = useRef(0);
  const [extractionTick, setExtractionTick] = useState(0);

  const notify = useCallback((message: string, tone: ToastTone = "info") => {
    toastSeedRef.current += 1;
    setToast({ id: toastSeedRef.current, message, tone });
  }, []);

  const refreshBoard = useCallback(() => {
    startRefresh(() => {
      router.refresh();
    });
  }, [router]);

  useEffect(() => {
    if (!toast || toastPaused) return;

    const timer = setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, TOAST_DISMISS_MS[toast.tone]);

    return () => clearTimeout(timer);
  }, [toast, toastPaused]);

  useEffect(() => {
    if (!uploadProgress) return;

    if (uploadProgress.phase === "done") {
      const timer = setTimeout(() => setUploadProgress(null), 9_000);
      return () => clearTimeout(timer);
    }

    if (uploadProgress.phase !== "extracting") return;

    const arrived = initialData.candidates.length - uploadProgress.baseline;

    if (
      arrived >= uploadProgress.queued ||
      extractionPollsRef.current >= EXTRACTION_MAX_POLLS
    ) {
      setUploadProgress({ ...uploadProgress, phase: "done" });
      return;
    }

    const timer = setTimeout(() => {
      extractionPollsRef.current += 1;
      setExtractionTick((tick) => tick + 1);
      refreshBoard();
    }, EXTRACTION_POLL_MS);

    return () => clearTimeout(timer);
  }, [uploadProgress, initialData.candidates.length, extractionTick, refreshBoard]);

  useEffect(() => {
    setCandidates(initialData.candidates);

    const focusId = focusCandidateIdRef.current;
    const focused = focusId
      ? initialData.candidates.find(
          (candidate) => candidate.candidateId === focusId,
        )
      : undefined;

    if (focused) {
      focusCandidateIdRef.current = null;
      setSelectedId(focused.id);
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const frame = requestAnimationFrame(() => {
        document
          .getElementById(`candidate-row-${focused.id}`)
          ?.scrollIntoView({
            block: "nearest",
            behavior: prefersReducedMotion ? "auto" : "smooth",
          });
      });
      return () => cancelAnimationFrame(frame);
    }

    setSelectedId((current) =>
      current !== null &&
      initialData.candidates.some((candidate) => candidate.id === current)
        ? current
        : (initialData.candidates[0]?.id ?? null),
    );
  }, [initialData.candidates]);

  const selectedCandidate = candidates.find(
    (candidate) => candidate.id === selectedId,
  );

  const filteredCandidates = useMemo(() => {
    const normalizedQuery = deferredQuery.trim().toLowerCase();
    const minScore = minimumScore === "all" ? 0 : Number(minimumScore);

    return candidates.filter((candidate) => {
      const matchesQuery =
        !normalizedQuery ||
        [
          candidate.name,
          candidate.role,
          candidate.location,
          ...candidate.skills,
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      const matchesScore =
        minScore === 0 ||
        (candidate.score !== null && candidate.score >= minScore);
      const matchesStage =
        stageFilter === "all" || candidate.status === stageFilter;

      return matchesQuery && matchesScore && matchesStage;
    });
  }, [candidates, deferredQuery, minimumScore, stageFilter]);

  const activeFilterCount =
    Number(minimumScore !== "all") + Number(stageFilter !== "all");
  const resultsUpdating = deferredQuery !== query;
  const systemBusy = isRefreshing || uploadBusy;
  const uploadPercent = uploadProgress
    ? Math.round((uploadProgress.completed / Math.max(uploadProgress.total, 1)) * 100)
    : 0;
  const uploadArrived = uploadProgress
    ? Math.min(
        Math.max(candidates.length - uploadProgress.baseline, 0),
        uploadProgress.queued,
      )
    : 0;
  const uploadPhaseLabel = !uploadProgress
    ? ""
    : uploadProgress.phase === "uploading"
      ? "Memasukkan ke antrean"
      : uploadProgress.phase === "extracting"
        ? "Ekstraksi berjalan di latar"
        : "Batch selesai";
  const awaitingFirstBatch =
    uploadProgress !== null && uploadProgress.phase !== "done";

  const updateStage = async (candidateId: string, status: PipelineStage) => {
    const candidate = candidates.find((item) => item.id === candidateId);

    if (
      !candidate ||
      candidate.status === status ||
      pendingApplicationId !== null
    ) {
      return;
    }

    const previousStatus = candidate.status;
    setPendingApplicationId(candidate.applicationId);
    setPendingStage(status);
    setCandidates((current) =>
      current.map((item) =>
        item.id === candidateId ? { ...item, status } : item,
      ),
    );

    try {
      const response = await fetch(
        `/api/applications/${candidate.applicationId}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );

      if (!response.ok) {
        throw new Error(`Pipeline update failed with status ${response.status}.`);
      }

      const payload: unknown = await response.json();
      if (!isStatusUpdate(payload)) {
        throw new Error("Pipeline update returned an invalid response.");
      }

      setCandidates((current) =>
        current.map((item) =>
          item.id === candidateId
            ? { ...item, status: payload.status, updatedAt: "sekarang" }
            : item,
        ),
      );
      notify(
        `${candidate.name} dipindahkan ke ${stageLabels[payload.status]}.`,
        "success",
      );
    } catch (error: unknown) {
      console.error("Unable to persist pipeline stage.", error);
      setCandidates((current) =>
        current.map((item) =>
          item.id === candidateId ? { ...item, status: previousStatus } : item,
        ),
      );
      notify(
        `Perubahan tahap ${candidate.name} dibatalkan karena gagal.`,
        "error",
      );
    } finally {
      setPendingApplicationId(null);
      setPendingStage(null);
    }
  };

  const focusExistingUpload = async (uploadId: string) => {
    const response = await fetch(`/api/uploads/${uploadId}`);
    const payload: unknown = await response.json().catch(() => null);
    if (
      response.ok &&
      typeof payload === "object" &&
      payload !== null &&
      "candidateId" in payload &&
      typeof payload.candidateId === "string"
    ) {
      focusCandidateIdRef.current = payload.candidateId;
    }
    refreshBoard();
  };

  const enqueueCv = async (file: File): Promise<UploadOutcome> => {
    if (file.size > MAX_CV_BYTES) {
      return { kind: "failed", message: `${file.name} melebihi batas 8 MB.` };
    }

    const body = new FormData();
    body.append("file", file);

    const response = await fetch("/api/uploads", { method: "POST", body });
    const payload: unknown = await response.json().catch(() => null);
    const record =
      typeof payload === "object" && payload !== null
        ? (payload as Record<string, unknown>)
        : {};

    if (response.status === 409 && typeof record.uploadId === "string") {
      return { kind: "duplicate", uploadId: record.uploadId };
    }

    if (!response.ok) {
      return {
        kind: "failed",
        message:
          typeof record.error === "string"
            ? `${file.name}: ${record.error}`
            : `${file.name}: upload gagal dengan status ${response.status}.`,
      };
    }

    if (typeof record.uploadId !== "string") {
      return {
        kind: "failed",
        message: `${file.name}: server tidak mengembalikan ID upload.`,
      };
    }

    return { kind: "queued", uploadId: record.uploadId };
  };

  const waitForUpload = async (uploadId: string, fileName: string) => {
    notify(`Memproses ${fileName}…`);

    for (let attempt = 0; attempt < 40; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1_500));

      const poll = await fetch(`/api/uploads/${uploadId}`);
      if (!poll.ok) continue;

      const status: unknown = await poll.json().catch(() => null);
      if (typeof status !== "object" || status === null) continue;

      const upload = status as Record<string, unknown>;

      if (upload.status === "READY") {
        if (typeof upload.candidateId === "string") {
          focusCandidateIdRef.current = upload.candidateId;
        }
        notify(`${fileName} sudah masuk ke daftar kandidat.`, "success");
        refreshBoard();
        return;
      }

      if (upload.status === "FAILED") {
        notify(
          typeof upload.error === "string" && upload.error.length > 0
            ? `CV gagal diproses: ${upload.error}`
            : "CV gagal diproses.",
          "error",
        );
        return;
      }
    }

    notify("CV masih diproses dan akan muncul setelah ekstraksi selesai.");
    refreshBoard();
  };

  const uploadSingleCv = async (file: File) => {
    setUploadBusy(true);
    notify(`Mengunggah ${file.name}…`);

    try {
      const outcome = await enqueueCv(file);

      if (outcome.kind === "failed") {
        notify(outcome.message, "error");
        return;
      }

      if (outcome.kind === "duplicate") {
        notify("CV ini sudah ada. Membuka hasil yang tersimpan.");
        await focusExistingUpload(outcome.uploadId);
        return;
      }

      await waitForUpload(outcome.uploadId, file.name);
    } catch (error: unknown) {
      console.error("CV upload failed.", error);
      notify("Upload gagal. Periksa koneksi lalu coba lagi.", "error");
    } finally {
      setUploadBusy(false);
    }
  };

  const uploadCvBatch = async (files: File[]) => {
    setUploadBusy(true);
    const baseline = candidates.length;
    setUploadProgress({
      phase: "uploading",
      total: files.length,
      completed: 0,
      queued: 0,
      duplicates: 0,
      failed: 0,
      baseline,
    });

    const outcomes: UploadOutcome[] = new Array(files.length);
    let cursor = 0;
    let completed = 0;
    let queued = 0;
    let duplicates = 0;
    let failed = 0;

    try {
      const uploadWorker = async () => {
        while (cursor < files.length) {
          const index = cursor;
          cursor += 1;

          try {
            outcomes[index] = await enqueueCv(files[index]);
          } catch (error: unknown) {
            console.error("CV batch upload request failed.", error);
            outcomes[index] = {
              kind: "failed",
              message: `${files[index].name}: koneksi upload gagal.`,
            };
          }

          const outcome = outcomes[index];
          if (outcome.kind === "queued") queued += 1;
          else if (outcome.kind === "duplicate") duplicates += 1;
          else failed += 1;

          completed += 1;
          setUploadProgress({
            phase: "uploading",
            total: files.length,
            completed,
            queued,
            duplicates,
            failed,
            baseline,
          });
        }
      };

      await Promise.all(
        Array.from(
          {
            length: Math.min(UPLOAD_REQUEST_CONCURRENCY, files.length),
          },
          () => uploadWorker(),
        ),
      );

      const failures = outcomes.filter(
        (
          outcome,
        ): outcome is Extract<UploadOutcome, { kind: "failed" }> =>
          outcome.kind === "failed",
      );

      extractionPollsRef.current = 0;
      setUploadProgress({
        phase: queued > 0 ? "extracting" : "done",
        total: files.length,
        completed,
        queued,
        duplicates,
        failed,
        baseline,
      });

      notify(
        `${queued} CV masuk antrean, ${duplicates} duplikat, ${failures.length} gagal.`,
        failures.length > 0 ? "error" : "success",
      );

      if (failures.length > 0) {
        console.error(`${failures.length} CV batch uploads failed.`);
      }

      refreshBoard();
    } catch (error: unknown) {
      console.error("CV batch upload failed.", error);
      setUploadProgress(null);
      notify("Batch upload gagal. Periksa koneksi lalu coba lagi.", "error");
    } finally {
      setUploadBusy(false);
    }
  };

  const onUploadChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (files.length === 0) return;

    if (files.length > MAX_UPLOAD_BATCH) {
      notify(`Maksimal ${MAX_UPLOAD_BATCH} CV dalam satu batch.`, "error");
      return;
    }

    if (files.length === 1) {
      void uploadSingleCv(files[0]);
      return;
    }

    void uploadCvBatch(files);
  };

  const findOnline = async (candidate: DashboardCandidate) => {
    if (enrichBusyId !== null) return;

    setEnrichBusyId(candidate.id);
    notify(`Mencari profil publik ${candidate.name}…`);

    try {
      const response = await fetch(
        `/api/candidates/${candidate.candidateId}/enrichment`,
        { method: "POST" },
      );

      if (!response.ok) {
        throw new Error(`Enrichment request failed with status ${response.status}.`);
      }

      if (response.status === 200) {
        notify(
          `Hasil web terbaru untuk ${candidate.name} sudah tersedia.`,
          "success",
        );
        refreshBoard();
        return;
      }

      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2_000));

        const poll = await fetch(
          `/api/candidates/${candidate.candidateId}/enrichment`,
        );
        if (!poll.ok) continue;

        const payload: unknown = await poll.json().catch(() => null);
        const status =
          typeof payload === "object" && payload !== null
            ? (payload as Record<string, unknown>).status
            : null;

        if (status === "READY") {
          notify(`Pencarian web ${candidate.name} selesai.`, "success");
          refreshBoard();
          return;
        }

        if (status === "FAILED") {
          notify(`Pencarian web ${candidate.name} gagal.`, "error");
          refreshBoard();
          return;
        }
      }

      notify(`Pencarian web ${candidate.name} masih berjalan…`);
      refreshBoard();
    } catch (error: unknown) {
      console.error("Web enrichment failed.", error);
      notify(`Profil publik ${candidate.name} belum dapat dicari.`, "error");
    } finally {
      setEnrichBusyId(null);
    }
  };

  return (
    <main className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        Lewati ke konten utama
      </a>
      <header className={styles.commandBar}>
        <Link className={styles.brand} href="/" aria-label="CandidAI dashboard">
          <span className={styles.brandMark} aria-hidden="true">
            <span />
            <span />
          </span>
          <span>
            <strong>CandidAI</strong>
            <small>Meja review kandidat</small>
          </span>
        </Link>

        <nav className={styles.navigation} aria-label="Navigasi utama">
          <Link className={styles.navItemActive} href="/">
            <LayoutDashboard size={18} />
            Papan review
          </Link>
          <a className={styles.navItem} href="#role">
            <BriefcaseBusiness size={18} />
            Ringkasan posisi
            <span>{initialData.organization.activeJobCount}</span>
          </a>
          <a className={styles.navItem} href="#candidate-list">
            <UsersRound size={18} />
            Kandidat
          </a>
          <Link className={styles.navItem} href="/testing">
            <FileSearch size={18} />
            Diagnostik OCR
          </Link>
        </nav>

        <div className={styles.workspaceIdentity}>
          <span>{initialData.organization.initials}</span>
          <div>
            <strong>{initialData.organization.name}</strong>
            <small>Workspace {initialData.user.firstName}</small>
          </div>
        </div>

        <div
          aria-hidden="true"
          className={
            systemBusy
              ? `${styles.progressLine} ${styles.progressLineActive}`
              : styles.progressLine
          }
        >
          <span className={styles.progressLineBar} />
        </div>
      </header>

      <section className={styles.workspace}>
        <header className={styles.topbar}>
          <div className={styles.breadcrumb}>
            <span>Lowongan aktif</span>
            <strong>{initialData.job.title}</strong>
          </div>
          <div className={styles.topbarActions}>
            <Link className={styles.labLink} href="/testing">
              <FileSearch size={16} />
              Uji ekstraksi
            </Link>
            <div className={styles.profile}>
              <span>{initialData.user.initials}</span>
              <strong>{initialData.user.firstName}</strong>
            </div>
          </div>
        </header>

        <div className={styles.content}>
          <section className={styles.roleHeader} id="role">
            <div className={styles.roleCopy}>
              <div className={styles.roleStatus}>
                <span aria-hidden="true" />
                Penerimaan aktif
              </div>
              <span className={styles.roleCode}>Ringkasan posisi / aktif</span>
              <h1>{initialData.job.title}</h1>
              <p>
                {initialData.job.department} · {initialData.job.location} ·{" "}
                {initialData.job.workplace.toLowerCase()} ·{" "}
                {initialData.job.postedLabel}
              </p>
            </div>
            <div className={styles.intakeDock}>
              <div>
                <span>Penerimaan batch</span>
                <strong>Hingga 1.000 CV</strong>
                <p>Masukkan satu batch tanpa menunggu proses selesai di layar.</p>
              </div>
              <input
                accept=".pdf,.docx"
                aria-label="Pilih file CV"
                hidden
                multiple
                name="cv-upload"
                onChange={onUploadChange}
                ref={fileInputRef}
                type="file"
              />
              <button
                className={styles.primaryButton}
                disabled={uploadBusy}
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                {uploadBusy ? (
                  <LoaderCircle className={styles.spin} size={17} />
                ) : (
                  <Upload size={17} />
                )}
                {uploadBusy ? "Memasukkan antrean…" : "Tambah batch CV"}
              </button>
              {uploadProgress ? (
                <div className={styles.intakeProgress} aria-live="polite">
                  <div className={styles.intakeProgressHead}>
                    <span>{uploadPhaseLabel}</span>
                    <strong>
                      {uploadProgress.phase === "uploading"
                        ? `${uploadProgress.completed}/${uploadProgress.total}`
                        : uploadProgress.phase === "extracting"
                          ? `${uploadArrived}/${uploadProgress.queued} siap`
                          : `${uploadProgress.total} CV`}
                    </strong>
                  </div>
                  <div
                    aria-label={uploadPhaseLabel}
                    aria-valuemax={100}
                    aria-valuemin={0}
                    aria-valuenow={
                      uploadProgress.phase === "uploading"
                        ? uploadPercent
                        : undefined
                    }
                    className={
                      uploadProgress.phase === "extracting"
                        ? `${styles.progressBar} ${styles.progressBarIndeterminate}`
                        : styles.progressBar
                    }
                    role="progressbar"
                  >
                    <span
                      style={
                        uploadProgress.phase === "extracting"
                          ? undefined
                          : { width: `${uploadPercent}%` }
                      }
                    />
                  </div>
                  <ul className={styles.intakeCounters}>
                    <li>
                      <em>{uploadProgress.queued}</em> antre
                    </li>
                    <li>
                      <em>{uploadProgress.duplicates}</em> duplikat
                    </li>
                    <li
                      className={
                        uploadProgress.failed > 0
                          ? styles.intakeCounterAlert
                          : undefined
                      }
                    >
                      <em>{uploadProgress.failed}</em> gagal
                    </li>
                  </ul>
                </div>
              ) : (
                <small>PDF / DOCX · 8 MB per file · 4 upload paralel</small>
              )}
            </div>
          </section>

          <section className={styles.metrics} aria-label="Ringkasan lowongan">
            <div>
              <span>Kandidat direview</span>
              <strong>{initialData.job.candidateCount}</strong>
              <small>Untuk posisi ini</small>
            </div>
            <div>
              <span>Rata-rata kecocokan</span>
              <strong>
                {initialData.job.averageScore > 0
                  ? initialData.job.averageScore
                  : "-"}
              </strong>
              <small>Profil yang sudah dinilai</small>
            </div>
            <div>
              <span>Masuk shortlist</span>
              <strong>{initialData.job.shortlistedCount}</strong>
              <small>Siap ditindaklanjuti</small>
            </div>
            <div>
              <span>Tampil sekarang</span>
              <strong>{filteredCandidates.length}</strong>
              <small>Sesuai filter aktif</small>
            </div>
          </section>

          <section className={styles.workbench} id="main-content">
            <div className={styles.candidatePanel} id="candidate-list">
              <div className={styles.panelHeader}>
                <div>
                  <span className={styles.panelKicker}>Papan review</span>
                  <h2>Daftar review kandidat</h2>
                  <p>
                    Bandingkan bukti, kecocokan, dan posisi kandidat dalam
                    pipeline.
                  </p>
                </div>
                <span>
                  {candidates.length === 0
                    ? "Siap menerima batch"
                    : `${filteredCandidates.length} tampil`}
                </span>
              </div>

              {candidates.length === 0 && awaitingFirstBatch ? (
                <div className={styles.ledgerSkeleton}>
                  <p className={styles.ledgerSkeletonNote} aria-live="polite">
                    <LoaderCircle className={styles.spin} size={15} />
                    {uploadProgress?.phase === "uploading"
                      ? `Mengirim ${uploadProgress.total} CV ke antrean…`
                      : "Kandidat pertama akan muncul di sini begitu ekstraksi selesai."}
                  </p>
                  <div className={styles.tableHeader} aria-hidden="true">
                    <span>Kandidat</span>
                    <span>Bukti</span>
                    <span>Skor</span>
                    <span>Tahap</span>
                  </div>
                  <div aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((row) => (
                      <div className={styles.skeletonCandidateRow} key={row}>
                        <span className={styles.skeletonIdentity}>
                          <span className={styles.skeletonAvatar} />
                          <span>
                            <span className={styles.skeletonLine} />
                            <span className={styles.skeletonLine} />
                          </span>
                        </span>
                        <span className={styles.skeletonChips}>
                          <span className={styles.skeletonChip} />
                          <span className={styles.skeletonChip} />
                        </span>
                        <span className={styles.skeletonLine} />
                        <span className={styles.skeletonChip} />
                      </div>
                    ))}
                  </div>
                </div>
              ) : candidates.length === 0 ? (
                <div className={styles.intakeEmpty}>
                  <div className={styles.intakeIllustration} aria-hidden="true">
                    <span>CV</span>
                    <span>CV</span>
                    <span>CV</span>
                  </div>
                  <div className={styles.intakeEmptyCopy}>
                    <span>Batch pertama</span>
                    <h3>Ubah satu folder CV menjadi antrean review.</h3>
                    <p>
                      Pilih hingga 1.000 file. CandidAI mengekstrak dokumen,
                      membuang duplikat, lalu menyusun kandidat di sini.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadBusy}
                    >
                      <Upload size={16} />
                      {uploadBusy ? "Memasukkan antrean…" : "Pilih file CV"}
                    </button>
                  </div>
                  <ol className={styles.intakeSteps}>
                    <li>
                      <span>01</span>
                      <div>
                        <strong>Masukkan batch</strong>
                        <small>PDF atau DOCX, maksimal 8 MB per file.</small>
                      </div>
                    </li>
                    <li>
                      <span>02</span>
                      <div>
                        <strong>Ekstrak bukti</strong>
                        <small>Text layer dahulu, OCR hanya saat diperlukan.</small>
                      </div>
                    </li>
                    <li>
                      <span>03</span>
                      <div>
                        <strong>Tinjau kandidat</strong>
                        <small>Filter, periksa, lalu pindahkan ke tahap berikut.</small>
                      </div>
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className={styles.filters}>
                  <label className={styles.searchField}>
                    <Search size={17} />
                    <span className={styles.srOnly}>Cari kandidat</span>
                    <input
                      autoComplete="off"
                      name="candidate-search"
                      type="search"
                      placeholder="Cari nama, skill, atau lokasi…"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                    {query ? (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label="Hapus pencarian"
                      >
                        <X size={15} />
                      </button>
                    ) : null}
                  </label>

                  <label className={styles.selectField}>
                    <span className={styles.srOnly}>Skor minimum</span>
                    <select
                      name="minimum-score"
                      value={minimumScore}
                      onChange={(event) =>
                        setMinimumScore(
                          event.target.value as "all" | "70" | "85",
                        )
                      }
                    >
                      <option value="all">Semua skor</option>
                      <option value="70">Skor 70+</option>
                      <option value="85">Skor 85+</option>
                    </select>
                    <ChevronDown size={14} />
                  </label>

                  <label className={styles.selectField}>
                    <span className={styles.srOnly}>Tahap pipeline</span>
                    <select
                      name="pipeline-stage"
                      value={stageFilter}
                      onChange={(event) =>
                        setStageFilter(
                          event.target.value as "all" | PipelineStage,
                        )
                      }
                    >
                      <option value="all">Semua tahap</option>
                      {pipelineStages.map((stage) => (
                        <option key={stage} value={stage}>
                          {stageLabels[stage]}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} />
                  </label>

                  {activeFilterCount > 0 ? (
                    <button
                      className={styles.resetButton}
                      type="button"
                      onClick={() => {
                        setMinimumScore("all");
                        setStageFilter("all");
                      }}
                    >
                      Reset
                    </button>
                  ) : null}
                  </div>

                  <div className={styles.tableHeader} aria-hidden="true">
                    <span>Kandidat</span>
                    <span>Bukti</span>
                    <span>Skor</span>
                    <span>Tahap</span>
                  </div>

                  <div
                    className={`${styles.candidateList} ${
                      resultsUpdating ? styles.candidateListUpdating : ""
                    }`}
                  >
                    {filteredCandidates.length > 0 ? (
                      filteredCandidates.map((candidate) => (
                        <button
                          className={`${styles.candidateRow} ${
                            selectedCandidate?.id === candidate.id
                              ? styles.candidateRowActive
                              : ""
                          }`}
                          key={candidate.id}
                          id={`candidate-row-${candidate.id}`}
                          type="button"
                          onClick={() => setSelectedId(candidate.id)}
                        >
                          <span className={styles.candidateIdentity}>
                            <span className={styles.avatar}>
                              {candidate.initials}
                            </span>
                            <span>
                              <strong>{candidate.name}</strong>
                              <small>{candidate.role}</small>
                              <small>
                                <MapPin size={12} />
                                {candidate.location}
                              </small>
                            </span>
                          </span>
                          <span className={styles.skillList}>
                            {candidate.skills.map((skill) => (
                              <span key={skill}>{skill}</span>
                            ))}
                          </span>
                          <span className={styles.scoreCell}>
                            <strong>{candidate.score ?? "-"}</strong>
                            <small>{scoreLabel(candidate.score)}</small>
                          </span>
                          <span className={styles.stageCell}>
                            <span
                              className={`${styles.stageBadge} ${
                                stageClassNames[candidate.status]
                              }`}
                            >
                              {stageLabels[candidate.status]}
                            </span>
                            <small>{candidate.updatedAt}</small>
                          </span>
                          <span className={styles.rowOpen} aria-hidden="true">
                            <ChevronRight size={15} />
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className={styles.emptyState}>
                        <FileSearch size={25} />
                        <strong>Tidak ada kandidat yang cocok.</strong>
                        <p>Ubah pencarian atau hapus filter yang aktif.</p>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery("");
                            setMinimumScore("all");
                            setStageFilter("all");
                          }}
                        >
                          Hapus filter
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {selectedCandidate ? (
              <aside
                className={styles.detailPanel}
                aria-label="Detail kandidat"
                key={selectedCandidate.id}
              >
                <div className={styles.detailHeader}>
                  <div className={styles.detailProfile}>
                    <span className={styles.dossierLabel}>Dossier kandidat</span>
                    <div className={styles.detailIdentity}>
                      <span className={styles.avatarLarge}>
                        {selectedCandidate.initials}
                      </span>
                      <div>
                        <h2>{selectedCandidate.name}</h2>
                        <p>{selectedCandidate.role}</p>
                        <span>
                          <MapPin size={13} />
                          {selectedCandidate.location}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.detailScore}>
                    <strong>{selectedCandidate.score ?? "-"}</strong>
                    <span>{scoreLabel(selectedCandidate.score)}</span>
                    <small>
                      Keyakinan{" "}
                      {selectedCandidate.confidence === null
                        ? "-"
                        : `${selectedCandidate.confidence}%`}
                    </small>
                  </div>
                </div>

                <div className={styles.detailBody}>
                  <section className={styles.detailSection}>
                    <div className={styles.sectionHeading}>
                      <div>
                        <ShieldCheck size={16} />
                        <h3>Ringkasan kandidat</h3>
                      </div>
                    </div>
                    <p className={styles.summary}>
                      {selectedCandidate.summary}
                    </p>
                  </section>

                  <section className={styles.detailSection}>
                    <div className={styles.sectionHeading}>
                      <div>
                        <CheckCircle2 size={16} />
                        <h3>Bukti yang mendukung</h3>
                      </div>
                    </div>
                    {selectedCandidate.signals.length > 0 ? (
                      <ul className={styles.signalList}>
                        {selectedCandidate.signals.map((signal) => (
                          <li key={signal}>{signal}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className={styles.sectionEmpty}>
                        Belum ada bukti penilaian yang tercatat.
                      </p>
                    )}
                  </section>

                  <section className={styles.detailSection}>
                    <div className={styles.sectionHeading}>
                      <div>
                        <CircleAlert size={16} />
                        <h3>Perlu diperiksa</h3>
                      </div>
                    </div>
                    {selectedCandidate.flags.length > 0 ? (
                      <ul className={styles.flagList}>
                        {selectedCandidate.flags.map((flag) => (
                          <li key={flag}>{flag}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className={styles.sectionEmpty}>
                        Tidak ada catatan risiko otomatis.
                      </p>
                    )}
                  </section>

                  <section className={styles.detailSection}>
                    <div className={styles.sectionHeading}>
                      <div>
                        <BriefcaseBusiness size={16} />
                        <h3>Pengalaman</h3>
                      </div>
                    </div>
                    {selectedCandidate.experience.length > 0 ? (
                      <div className={styles.timeline}>
                        {selectedCandidate.experience.map((experience) => (
                          <div
                            className={styles.timelineItem}
                            key={`${experience.period}-${experience.company}`}
                          >
                            <span>{experience.period}</span>
                            <div>
                              <strong>{experience.title}</strong>
                              <p>{experience.company}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className={styles.sectionEmpty}>
                        Riwayat pengalaman belum terdeteksi.
                      </p>
                    )}
                  </section>

                  <section className={styles.credentials}>
                    <div>
                      <GraduationCap size={17} />
                      <span>Pendidikan</span>
                      <strong>{selectedCandidate.education}</strong>
                    </div>
                    <div>
                      <Languages size={17} />
                      <span>Bahasa</span>
                      <strong>
                        {selectedCandidate.languages || "Tidak disebutkan"}
                      </strong>
                    </div>
                  </section>

                  <WebPresenceSection
                    busy={enrichBusyId === selectedCandidate.id}
                    candidate={selectedCandidate}
                    onSearch={() => void findOnline(selectedCandidate)}
                  />

                  <section className={styles.noteSection}>
                    <div>
                      <h3>Catatan reviewer</h3>
                    </div>
                    <p>{selectedCandidate.note}</p>
                  </section>
                </div>

                <div className={styles.stageActions}>
                  <span>Pindahkan ke tahap</span>
                  <div>
                    {pipelineStages
                      .filter((stage) => stage !== "Reject")
                      .map((stage) => (
                        <button
                          className={[
                            selectedCandidate.status === stage
                              ? styles.stageActionActive
                              : "",
                            pendingStage === stage
                              ? styles.stageActionPending
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          key={stage}
                          type="button"
                          aria-busy={pendingStage === stage}
                          disabled={pendingApplicationId !== null}
                          onClick={() =>
                            void updateStage(selectedCandidate.id, stage)
                          }
                        >
                          {pendingStage === stage ? (
                            <LoaderCircle className={styles.spin} size={14} />
                          ) : null}
                          {stageLabels[stage]}
                        </button>
                      ))}
                  </div>
                  <button
                    className={[
                      selectedCandidate.status === "Reject"
                        ? styles.rejectActionActive
                        : styles.rejectAction,
                      pendingStage === "Reject" ? styles.stageActionPending : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    type="button"
                    aria-busy={pendingStage === "Reject"}
                    disabled={pendingApplicationId !== null}
                    onClick={() =>
                      void updateStage(selectedCandidate.id, "Reject")
                    }
                  >
                    {pendingStage === "Reject" ? (
                      <LoaderCircle className={styles.spin} size={14} />
                    ) : null}
                    {stageLabels.Reject}
                  </button>
                </div>
              </aside>
            ) : (
              <aside className={styles.detailPanel} aria-label="Detail kandidat">
                <div className={styles.dossierEmpty}>
                  <span className={styles.dossierLabel}>Dossier kandidat</span>
                  <div className={styles.dossierStamp} aria-hidden="true">
                    00
                  </div>
                  <h2>Detail kandidat akan terbuka di sini.</h2>
                  <p>
                    Pilih kandidat dari daftar untuk membaca ringkasan, bukti
                    kecocokan, risiko, pengalaman, dan jejak publik.
                  </p>
                  <div className={styles.dossierChecklist}>
                    <span>Ringkasan profil</span>
                    <span>Bukti dan risiko</span>
                    <span>Riwayat pengalaman</span>
                    <span>Keputusan pipeline</span>
                  </div>
                </div>
              </aside>
            )}
          </section>
        </div>
      </section>

      {toast ? (
        <div
          aria-live={toast.tone === "error" ? "assertive" : "polite"}
          className={`${styles.toast} ${
            toast.tone === "success"
              ? styles.toastSuccess
              : toast.tone === "error"
                ? styles.toastError
                : styles.toastInfo
          }`}
          key={toast.id}
          onBlur={() => setToastPaused(false)}
          onFocus={() => setToastPaused(true)}
          onMouseEnter={() => setToastPaused(true)}
          onMouseLeave={() => setToastPaused(false)}
          role={toast.tone === "error" ? "alert" : "status"}
        >
          <span className={styles.toastIcon} aria-hidden="true">
            {toast.tone === "success" ? (
              <CheckCircle2 size={17} />
            ) : toast.tone === "error" ? (
              <CircleAlert size={17} />
            ) : (
              <FileText size={17} />
            )}
          </span>
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup pesan"
          >
            <X size={15} />
          </button>
          <span className={styles.toastTimer} aria-hidden="true">
            <span
              style={{
                animationDuration: `${TOAST_DISMISS_MS[toast.tone]}ms`,
                animationPlayState: toastPaused ? "paused" : "running",
              }}
            />
          </span>
        </div>
      ) : null}
    </main>
  );
}
