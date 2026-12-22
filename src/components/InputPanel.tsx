"use client";

import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  JOB_SOURCE_LABELS,
  SUPPORTED_JOB_SOURCES,
} from "@/lib/jobSources";
import { PdfExtractionError, extractPdfText } from "@/lib/pdf";
import {
  IngestJobResponseSchema,
  JobPostingSchema,
  type AuditRequest,
  type JobPosting,
} from "@/lib/types";

const JOB_URL_TIMEOUT_MS = 15_000;
const MANUAL_JOB_URL_FALLBACK = "https://example.com/job";
const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const SUPPORTED_INPUT_TAG_CLASSES =
  "inline-flex items-center rounded-sm border border-border-strong bg-bg-subtle px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-fg-base";

const INPUT_CLASSES =
  "w-full rounded-md border border-border-base bg-bg-base px-3 py-2 text-sm text-fg-base placeholder:text-fg-muted transition-colors focus:border-border-strong focus:outline-none focus:ring-2 focus:ring-fg-base/30 disabled:cursor-not-allowed disabled:opacity-50";
const ERROR_INPUT_CLASSES =
  "border-verdict-skip/70 focus:border-verdict-skip";
const PRIMARY_BUTTON_CLASSES =
  "inline-flex items-center justify-center rounded-md bg-fg-base px-4 py-2 text-sm font-semibold text-bg-base transition-colors hover:bg-fg-base/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY_BUTTON_CLASSES =
  "inline-flex items-center justify-center rounded-md border border-border-base bg-bg-surface px-4 py-2 text-sm font-medium text-fg-base transition-colors hover:border-border-strong hover:bg-bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:cursor-not-allowed disabled:opacity-50";
const LINK_BUTTON_CLASSES =
  "self-start rounded-sm text-sm text-fg-muted underline decoration-border-strong underline-offset-4 transition-colors hover:text-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base disabled:cursor-not-allowed disabled:opacity-50";

function extractLabeledValue(
  description: string,
  labels: string,
): string | null {
  const pattern = new RegExp(
    `^\\s*(?:${labels})\\s*[:\\-–—]\\s*(.+?)\\s*$`,
    "im",
  );
  const match = description.match(pattern);
  const value = match?.[1]?.trim();
  return value ? value : null;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normalizeManualJobUrl(candidate: string): string {
  const trimmed = candidate.trim();
  if (trimmed !== "") {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      // Invalid URLs fall through to the placeholder below.
    }
  }
  return MANUAL_JOB_URL_FALLBACK;
}

function buildManualJob({
  descriptionText,
  title,
  company,
  sourceUrl,
}: {
  descriptionText: string;
  title: string;
  company: string;
  sourceUrl: string;
}): JobPosting {
  const trimmedDescription = descriptionText.trim();
  const companyFromText = extractLabeledValue(
    trimmedDescription,
    "company|organization|employer",
  );
  const titleFromText = extractLabeledValue(
    trimmedDescription,
    "job title|role|title|position",
  );

  return {
    source: "manual",
    company: company.trim() || companyFromText || "Pasted company",
    title: title.trim() || titleFromText || "Pasted role",
    url: normalizeManualJobUrl(sourceUrl),
    descriptionText: trimmedDescription,
  };
}

export interface InputPanelFallbackState {
  required: boolean;
  reason?: string;
}

/** Where the resume text currently comes from, for displaying audited inputs. */
export type ResumeInputSource =
  | { kind: "pdf"; name: string }
  | { kind: "text" };

export interface InputPanelProps {
  /** Controlled resume text shown in the textarea. */
  resumeText: string;
  onResumeTextChange: (resumeText: string) => void;
  /** Controlled normalized job posting currently loaded by the page. */
  job: JobPosting | null;
  onJobChange: (job: JobPosting | null) => void;
  /** Controlled raw-job-description fallback state. */
  fallback: InputPanelFallbackState;
  onFallbackChange: (fallback: InputPanelFallbackState) => void;
  /** Called when the resume input source changes (PDF attached vs pasted text). */
  onResumeSourceChange?: (source: ResumeInputSource | null) => void;
  /** Audit submission in-flight state owned by the page. */
  loading?: boolean;
  /** Optional lock for the whole panel. */
  disabled?: boolean;
  /** Called with a validated resume + job payload when the user runs the audit. */
  onSubmit: (request: AuditRequest) => void;
}

export function InputPanel({
  resumeText,
  onResumeTextChange,
  job,
  onJobChange,
  fallback,
  onFallbackChange,
  onResumeSourceChange,
  loading = false,
  disabled = false,
  onSubmit,
}: InputPanelProps) {
  const uid = useId();
  const headingId = `${uid}-heading`;
  const pdfInputId = `${uid}-pdf`;
  const pdfErrorId = `${uid}-pdf-error`;
  const resumeTextId = `${uid}-resume`;
  const resumeErrorId = `${uid}-resume-error`;
  const resumePdfNoteId = `${uid}-resume-pdf-note`;
  const jobUrlId = `${uid}-job-url`;
  const jobErrorId = `${uid}-job-error`;
  const companyId = `${uid}-company`;
  const titleId = `${uid}-title`;
  const rawJobId = `${uid}-raw-job`;
  const rawJobErrorId = `${uid}-raw-job-error`;
  const fallbackReasonId = `${uid}-fallback-reason`;

  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [attachedPdf, setAttachedPdf] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const [jobUrl, setJobUrl] = useState("");
  const [loadedJobUrl, setLoadedJobUrl] = useState<string | null>(null);
  const [jobUrlBusy, setJobUrlBusy] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);

  const [rawJobText, setRawJobText] = useState("");
  const [rawJobCompany, setRawJobCompany] = useState("");
  const [rawJobTitle, setRawJobTitle] = useState("");
  const [rawJobError, setRawJobError] = useState<string | null>(null);

  const ingestAbortRef = useRef<AbortController | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      ingestAbortRef.current?.abort();
    };
  }, []);

  const interactionsLocked = disabled || loading;
  const submitDisabled = interactionsLocked || pdfBusy || jobUrlBusy;

  const resumeDescribedBy =
    [
      pdfError ? pdfErrorId : null,
      resumeError ? resumeErrorId : null,
      attachedPdf ? resumePdfNoteId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  const jobDescribedBy = jobError ? jobErrorId : undefined;
  const rawJobDescribedBy =
    [
      fallback.reason ? fallbackReasonId : null,
      rawJobError ? rawJobErrorId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  async function handlePdfChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || interactionsLocked || pdfBusy) return;

    setPdfError(null);
    setResumeError(null);
    setPdfBusy(true);

    try {
      const text = await extractPdfText(file);
      onResumeTextChange(text);
      setAttachedPdf({ name: file.name, size: file.size });
      onResumeSourceChange?.({ kind: "pdf", name: file.name });
      setPdfError(null);
      setResumeError(null);
    } catch (error) {
      if (error instanceof PdfExtractionError) {
        setPdfError(error.message);
      } else {
        setPdfError(
          "Couldn't read this PDF. Please try again or paste the text instead.",
        );
      }
    } finally {
      input.value = "";
      setPdfBusy(false);
    }
  }

  function handleRemovePdf() {
    if (interactionsLocked || pdfBusy) return;
    setAttachedPdf(null);
    setPdfError(null);
    setResumeError(null);
    onResumeTextChange("");
    onResumeSourceChange?.(null);
    if (pdfInputRef.current) {
      pdfInputRef.current.value = "";
    }
  }

  function handleReplacePdf() {
    if (interactionsLocked || pdfBusy) return;
    pdfInputRef.current?.click();
  }

  function handleResumeTextChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;
    setResumeError(null);
    setPdfError(null);
    onResumeTextChange(value);
    onResumeSourceChange?.(value.trim() === "" ? null : { kind: "text" });
  }

  type JobLoadResult =
    | { kind: "job"; job: JobPosting }
    | { kind: "fallback"; reason?: string }
    | { kind: "error" }
    | { kind: "aborted" };

  async function loadJobFromUrl(trimmedUrl: string): Promise<JobLoadResult> {
    setJobError(null);
    setJobUrlBusy(true);
    const controller = new AbortController();
    ingestAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, JOB_URL_TIMEOUT_MS);

    try {
      const response = await fetch("/api/ingest-job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmedUrl }),
        signal: controller.signal,
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      const parsed = IngestJobResponseSchema.safeParse(payload);
      if (!parsed.success) {
        setJobError(
          "Couldn't load that job posting. Paste the job description instead.",
        );
        setRawJobError(null);
        onJobChange(null);
        onFallbackChange({ required: true });
        setLoadedJobUrl(null);
        return { kind: "error" };
      }

      if ("job" in parsed.data) {
        onJobChange(parsed.data.job);
        onFallbackChange({ required: false });
        setRawJobText("");
        setRawJobCompany("");
        setRawJobTitle("");
        setRawJobError(null);
        setJobError(null);
        setLoadedJobUrl(trimmedUrl);
        return { kind: "job", job: parsed.data.job };
      }

      setRawJobError(null);
      onJobChange(null);
      setLoadedJobUrl(null);
      onFallbackChange({
        required: true,
        reason: parsed.data.reason,
      });
      return { kind: "fallback", reason: parsed.data.reason };
    } catch {
      if (controller.signal.aborted && !timedOut) {
        return { kind: "aborted" };
      }

      const message = timedOut
        ? "The job URL took too long to load. Paste the job description instead."
        : "Couldn't load that job URL. Check your connection and paste the job description instead.";
      setJobError(message);
      setRawJobError(null);
      onJobChange(null);
      setLoadedJobUrl(null);
      onFallbackChange({ required: true });
      return { kind: "error" };
    } finally {
      clearTimeout(timeoutId);
      if (ingestAbortRef.current === controller) {
        ingestAbortRef.current = null;
      }
      if (!controller.signal.aborted || timedOut) {
        setJobUrlBusy(false);
      }
    }
  }

  async function handleJobUrlSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (interactionsLocked || jobUrlBusy) return;

    const trimmedUrl = jobUrl.trim();
    setJobError(null);
    if (trimmedUrl === "") {
      setJobError(
        "Enter a job posting URL first, or paste the job description instead.",
      );
      return;
    }

    await loadJobFromUrl(trimmedUrl);
  }

  function handleShowFallback() {
    if (interactionsLocked || jobUrlBusy) return;
    setJobError(null);
    setRawJobError(null);
    setLoadedJobUrl(null);
    onJobChange(null);
    onFallbackChange({ required: true });
  }

  async function handleAuditSubmit() {
    if (submitDisabled) return;

    let activeJob = job;
    let activeFallback = fallback;

    // If the user pasted a URL but never clicked "Load job", load it now
    // before validating and submitting the audit.
    const trimmedJobUrl = jobUrl.trim();
    if (
      !fallback.required &&
      trimmedJobUrl !== "" &&
      loadedJobUrl !== trimmedJobUrl
    ) {
      const loaded = await loadJobFromUrl(trimmedJobUrl);
      if (loaded.kind === "aborted") return;
      if (loaded.kind === "job") {
        activeJob = loaded.job;
        activeFallback = { required: false };
      } else if (loaded.kind === "fallback") {
        activeJob = null;
        activeFallback = { required: true, reason: loaded.reason };
      } else {
        activeJob = null;
        activeFallback = { required: true };
      }
    }

    const trimmedResume = resumeText.trim();
    let hasValidationError = false;

    if (trimmedResume === "") {
      setResumeError("Add your resume. Upload a PDF or paste the text.");
      hasValidationError = true;
    } else {
      setResumeError(null);
    }

    let jobToSubmit: JobPosting | null = null;

    if (activeFallback.required) {
      const trimmedDescription = rawJobText.trim();
      if (trimmedDescription === "") {
        setRawJobError("Paste the job description to continue.");
        hasValidationError = true;
      } else {
        const parsed = JobPostingSchema.safeParse(
          buildManualJob({
            descriptionText: trimmedDescription,
            title: rawJobTitle,
            company: rawJobCompany,
            sourceUrl: jobUrl,
          }),
        );
        if (!parsed.success) {
          setRawJobError(
            "Couldn't build a job posting from that description. Check the details and try again.",
          );
          hasValidationError = true;
        } else {
          setRawJobError(null);
          jobToSubmit = parsed.data;
        }
      }
    } else if (!activeJob) {
      setJobError(
        "Add a job first. Paste a job URL or paste the description instead.",
      );
      hasValidationError = true;
    } else {
      const parsed = JobPostingSchema.safeParse(activeJob);
      if (!parsed.success) {
        setJobError(
          "That job posting is incomplete. Load the URL again or paste the description instead.",
        );
        hasValidationError = true;
      } else {
        setJobError(null);
        jobToSubmit = parsed.data;
      }
    }

    if (hasValidationError || !jobToSubmit) return;

    if (activeFallback.required) {
      onJobChange(jobToSubmit);
    }
    setJobError(null);
    onSubmit({ resumeText: trimmedResume, job: jobToSubmit });
  }

  return (
    <section
      aria-labelledby={headingId}
      className="w-full space-y-5 rounded-md border border-border-base bg-bg-surface p-5 sm:p-6"
    >
      <header className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold text-fg-base">
          Drop in your resume and a job posting
        </h2>
        <p className="text-sm text-fg-muted">
          Get a blunt early-stage fit check in about 30 seconds.
        </p>
      </header>

      <section
        aria-labelledby={`${uid}-resume-heading`}
        aria-busy={pdfBusy || undefined}
        className="space-y-4 rounded-md border border-border-base bg-bg-base p-4"
      >
        <div className="space-y-1">
          <h3
            id={`${uid}-resume-heading`}
            className="text-sm font-semibold text-fg-base"
          >
            Resume
          </h3>
          <p className="text-xs text-fg-muted">
            PDF text is extracted in your browser. Supported resume inputs:
          </p>
          <ul
            aria-label="Supported resume inputs"
            className="flex flex-wrap gap-1.5 pt-1"
          >
            <li className={SUPPORTED_INPUT_TAG_CLASSES}>PDF upload</li>
            <li className={SUPPORTED_INPUT_TAG_CLASSES}>Pasted text</li>
          </ul>
        </div>

        <div className="space-y-2">
          {attachedPdf ? (
            <>
              <span className="block text-sm font-medium text-fg-base">
                Resume PDF
              </span>
              <div className="flex min-w-0 items-center gap-2 rounded-md border border-border-base bg-bg-subtle px-3 py-2">
                <span className="shrink-0 rounded-sm border border-border-base bg-bg-base px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-fg-muted">
                  PDF
                </span>
                <span
                  className="min-w-0 flex-1 truncate text-sm text-fg-base"
                  title={attachedPdf.name}
                >
                  {attachedPdf.name}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">
                  {formatFileSize(attachedPdf.size)}
                </span>
                <button
                  type="button"
                  onClick={handleRemovePdf}
                  disabled={interactionsLocked || pdfBusy}
                  aria-label={`Remove ${attachedPdf.name}`}
                  className="shrink-0 rounded-sm border border-border-base bg-bg-base px-2 py-1 text-xs font-medium text-fg-muted transition-colors hover:border-verdict-skip/50 hover:text-verdict-skip focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Remove
                </button>
              </div>
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handlePdfChange}
                disabled={interactionsLocked || pdfBusy}
                tabIndex={-1}
                aria-hidden="true"
                className="hidden"
              />
              <button
                type="button"
                onClick={handleReplacePdf}
                disabled={interactionsLocked || pdfBusy}
                className={LINK_BUTTON_CLASSES}
              >
                Replace PDF
              </button>
            </>
          ) : (
            <>
              <label
                htmlFor={pdfInputId}
                className="block text-sm font-medium text-fg-base"
              >
                Upload resume PDF
              </label>
              <input
                ref={pdfInputRef}
                id={pdfInputId}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handlePdfChange}
                disabled={interactionsLocked || pdfBusy}
                aria-busy={pdfBusy || undefined}
                aria-describedby={resumeDescribedBy}
                className="block w-full cursor-pointer rounded-md border border-border-base bg-bg-base text-sm text-fg-muted file:mr-3 file:cursor-pointer file:border-0 file:bg-bg-subtle file:px-3 file:py-2 file:text-sm file:font-medium file:text-fg-base hover:file:bg-border-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base/50 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </>
          )}
          {pdfBusy ? (
            <p
              role="status"
              aria-live="polite"
              className="font-mono text-xs tabular-nums text-fg-muted"
            >
              Reading PDF text…
            </p>
          ) : null}
          {pdfError ? (
            <p
              id={pdfErrorId}
              role="alert"
              aria-live="assertive"
              className="text-sm text-verdict-skip"
            >
              {pdfError}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor={resumeTextId}
              className="block text-sm font-medium text-fg-base"
            >
              Resume text
            </label>
            {attachedPdf ? null : (
              <span
                className="font-mono text-xs tabular-nums text-fg-muted"
                aria-hidden="true"
              >
                {resumeText.length} chars
              </span>
            )}
          </div>
          <textarea
            id={resumeTextId}
            rows={9}
            value={attachedPdf ? "" : resumeText}
            onChange={handleResumeTextChange}
            disabled={interactionsLocked || pdfBusy || Boolean(attachedPdf)}
            placeholder={
              attachedPdf
                ? "Text extracted from your PDF will be used for the audit."
                : "Paste your resume here…"
            }
            aria-invalid={resumeError ? true : undefined}
            aria-describedby={resumeDescribedBy}
            className={`${INPUT_CLASSES} resize-y ${
              resumeError ? ERROR_INPUT_CLASSES : ""
            }`}
          />
          {attachedPdf ? (
            <p
              id={resumePdfNoteId}
              className="inline-flex items-center gap-1.5 rounded-sm border border-border-base bg-bg-subtle px-2 py-1 font-mono text-[11px] text-fg-muted"
            >
              Remove the PDF to enable paragraph input.
            </p>
          ) : null}
          {resumeError ? (
            <p
              id={resumeErrorId}
              role="alert"
              aria-live="assertive"
              className="text-sm text-verdict-skip"
            >
              {resumeError}
            </p>
          ) : null}
        </div>
      </section>

      <section
        aria-labelledby={`${uid}-job-heading`}
        className="space-y-4 rounded-md border border-border-base bg-bg-base p-4"
      >
        <div className="space-y-1">
          <h3
            id={`${uid}-job-heading`}
            className="text-sm font-semibold text-fg-base"
          >
            Job posting
          </h3>
          <p className="text-xs text-fg-muted">
            Paste a job URL from a supported source, or paste the job
            description if the URL can&apos;t be loaded automatically.
          </p>
          <ul
            aria-label="Supported job posting sources"
            className="flex flex-wrap gap-1.5 pt-1"
          >
            {SUPPORTED_JOB_SOURCES.map((source) => (
              <li key={source} className={SUPPORTED_INPUT_TAG_CLASSES}>
                {JOB_SOURCE_LABELS[source]}
              </li>
            ))}
          </ul>
        </div>

        <form
          onSubmit={handleJobUrlSubmit}
          noValidate
          className="space-y-2"
          aria-busy={jobUrlBusy || undefined}
        >
          <label
            htmlFor={jobUrlId}
            className="block text-sm font-medium text-fg-base"
          >
            Job posting URL
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={jobUrlId}
              type="url"
              inputMode="url"
              autoComplete="url"
              value={jobUrl}
              onChange={(event) => {
                setJobUrl(event.target.value);
                if (jobError) setJobError(null);
              }}
              disabled={interactionsLocked || jobUrlBusy}
              placeholder="https://boards.greenhouse.io/..."
              aria-invalid={jobError ? true : undefined}
              aria-describedby={jobDescribedBy}
              className={`${INPUT_CLASSES} font-mono sm:flex-1 ${
                jobError ? ERROR_INPUT_CLASSES : ""
              }`}
            />
            <button
              type="submit"
              disabled={interactionsLocked || jobUrlBusy}
              aria-busy={jobUrlBusy || undefined}
              className={SECONDARY_BUTTON_CLASSES}
            >
              {jobUrlBusy ? "Loading…" : "Load job"}
            </button>
          </div>
          {jobUrlBusy ? (
            <p
              role="status"
              aria-live="polite"
              className="font-mono text-xs tabular-nums text-fg-muted"
            >
              Loading job posting…
            </p>
          ) : null}
          {jobError ? (
            <p
              id={jobErrorId}
              role="alert"
              aria-live="assertive"
              className="text-sm text-verdict-skip"
            >
              {jobError}
            </p>
          ) : null}
          {!fallback.required ? (
            <button
              type="button"
              onClick={handleShowFallback}
              disabled={interactionsLocked || jobUrlBusy}
              className={LINK_BUTTON_CLASSES}
            >
              Paste a job description instead
            </button>
          ) : null}
        </form>

        {job && !fallback.required ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-1 rounded-md border border-verdict-strong/30 bg-verdict-strong/5 p-3"
          >
            <p className="text-xs font-medium text-verdict-strong">
              Loaded job
            </p>
            <p className="text-sm font-semibold text-fg-base">{job.title}</p>
            <p className="text-sm text-fg-muted">{job.company}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-fg-muted">
              <span className="rounded-sm border border-border-base px-2 py-0.5 font-mono tabular-nums">
                {JOB_SOURCE_LABELS[job.source]}
              </span>
              {job.location ? <span>{job.location}</span> : null}
              {job.compensation ? (
                <span className="font-mono tabular-nums">
                  {job.compensation}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        <AnimatePresence initial={false}>
          {fallback.required ? (
            <motion.div
              key="manual-jd-fallback"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: REVEAL_EASE }}
              className="overflow-hidden"
            >
              <div className="space-y-4 rounded-md border border-verdict-stretch/30 bg-verdict-stretch/5 p-4">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-verdict-stretch">
                    Paste the job description
                  </h4>
                  {fallback.reason ? (
                    <p
                      id={fallbackReasonId}
                      role="status"
                      aria-live="polite"
                      className="text-sm text-verdict-stretch"
                    >
                      {fallback.reason}
                    </p>
                  ) : (
                    <p className="text-sm text-fg-muted">
                      Paste the full job description below to continue as a
                      manual job posting.
                    </p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label
                      htmlFor={companyId}
                      className="block text-sm font-medium text-fg-base"
                    >
                      Company{" "}
                      <span className="font-normal text-fg-muted">
                        (optional)
                      </span>
                    </label>
                    <input
                      id={companyId}
                      type="text"
                      value={rawJobCompany}
                      onChange={(event) => setRawJobCompany(event.target.value)}
                      disabled={interactionsLocked}
                      placeholder="Acme"
                      className={INPUT_CLASSES}
                    />
                  </div>
                  <div className="space-y-2">
                    <label
                      htmlFor={titleId}
                      className="block text-sm font-medium text-fg-base"
                    >
                      Role title{" "}
                      <span className="font-normal text-fg-muted">
                        (optional)
                      </span>
                    </label>
                    <input
                      id={titleId}
                      type="text"
                      value={rawJobTitle}
                      onChange={(event) => setRawJobTitle(event.target.value)}
                      disabled={interactionsLocked}
                      placeholder="Founding Engineer"
                      className={INPUT_CLASSES}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor={rawJobId}
                      className="block text-sm font-medium text-fg-base"
                    >
                      Job description
                    </label>
                    <span
                      className="font-mono text-xs tabular-nums text-fg-muted"
                      aria-hidden="true"
                    >
                      {rawJobText.length} chars
                    </span>
                  </div>
                  <textarea
                    id={rawJobId}
                    rows={8}
                    value={rawJobText}
                    onChange={(event) => {
                      setRawJobText(event.target.value);
                      if (rawJobError) setRawJobError(null);
                    }}
                    disabled={interactionsLocked}
                    placeholder="Paste the full job description here…"
                    aria-invalid={rawJobError ? true : undefined}
                    aria-describedby={rawJobDescribedBy}
                    className={`${INPUT_CLASSES} resize-y ${
                      rawJobError ? ERROR_INPUT_CLASSES : ""
                    }`}
                  />
                  {rawJobError ? (
                    <p
                      id={rawJobErrorId}
                      role="alert"
                      aria-live="assertive"
                      className="text-sm text-verdict-skip"
                    >
                      {rawJobError}
                    </p>
                  ) : null}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={handleAuditSubmit}
          disabled={submitDisabled}
          aria-busy={loading || undefined}
          className={PRIMARY_BUTTON_CLASSES}
        >
          {loading
            ? "Running audit…"
            : jobUrlBusy
              ? "Loading job…"
              : "Run fit audit"}
        </button>
        {loading ? (
          <p
            role="status"
            aria-live="polite"
            className="font-mono text-sm tabular-nums text-fg-muted"
          >
            Running your fit audit. Hang tight.
          </p>
        ) : (
          <p className="text-xs text-fg-muted">
            Early-stage fit check, not keyword bingo.
          </p>
        )}
      </div>
    </section>
  );
}

export default InputPanel;
