"use client";

import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { DEMO_JOBS, SAMPLE_RESUME, type DemoJob } from "@/data/sample-demo";
import { PdfExtractionError, extractPdfText } from "@/lib/pdf";
import {
  IngestJobResponseSchema,
  JobPostingSchema,
  type AuditRequest,
  type JobPosting,
  type JobSource,
  type Verdict,
} from "@/lib/types";

const JOB_URL_TIMEOUT_MS = 15_000;
const MANUAL_JOB_URL_FALLBACK = "https://example.com/job";

const SOURCE_LABELS: Record<JobSource, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  speedrun: "Speedrun",
  manual: "Manual",
};

const DEMO_BUTTON_ACCENTS: Record<Verdict, string> = {
  "Strong Fit":
    "border-emerald-500/40 hover:border-emerald-400 hover:bg-emerald-500/10",
  Stretch: "border-amber-500/40 hover:border-amber-400 hover:bg-amber-500/10",
  Skip: "border-rose-500/40 hover:border-rose-400 hover:bg-rose-500/10",
};

const INPUT_CLASSES =
  "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 transition focus:border-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400/40 disabled:cursor-not-allowed disabled:opacity-50";
const ERROR_INPUT_CLASSES = "border-rose-500/70 focus:border-rose-400";
const PRIMARY_BUTTON_CLASSES =
  "inline-flex items-center justify-center rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY_BUTTON_CLASSES =
  "inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-50";
const LINK_BUTTON_CLASSES =
  "self-start rounded-sm text-sm text-zinc-400 underline decoration-zinc-600 underline-offset-4 transition hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:cursor-not-allowed disabled:opacity-50";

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
  const jobUrlId = `${uid}-job-url`;
  const jobErrorId = `${uid}-job-error`;
  const companyId = `${uid}-company`;
  const titleId = `${uid}-title`;
  const rawJobId = `${uid}-raw-job`;
  const rawJobErrorId = `${uid}-raw-job-error`;
  const fallbackReasonId = `${uid}-fallback-reason`;

  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const [jobUrl, setJobUrl] = useState("");
  const [jobUrlBusy, setJobUrlBusy] = useState(false);
  const [jobError, setJobError] = useState<string | null>(null);

  const [rawJobText, setRawJobText] = useState("");
  const [rawJobCompany, setRawJobCompany] = useState("");
  const [rawJobTitle, setRawJobTitle] = useState("");
  const [rawJobError, setRawJobError] = useState<string | null>(null);

  const ingestAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      ingestAbortRef.current?.abort();
    };
  }, []);

  const interactionsLocked = disabled || loading;
  const submitDisabled = interactionsLocked || pdfBusy || jobUrlBusy;

  const resumeDescribedBy =
    [pdfError ? pdfErrorId : null, resumeError ? resumeErrorId : null]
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

  function handleResumeTextChange(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;
    setResumeError(null);
    setPdfError(null);
    onResumeTextChange(value);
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
        return;
      }

      if ("job" in parsed.data) {
        onJobChange(parsed.data.job);
        onFallbackChange({ required: false });
        setRawJobText("");
        setRawJobCompany("");
        setRawJobTitle("");
        setRawJobError(null);
        setJobError(null);
        return;
      }

      setRawJobError(null);
      onJobChange(null);
      onFallbackChange({
        required: true,
        reason: parsed.data.reason,
      });
    } catch {
      if (controller.signal.aborted && !timedOut) return;

      const message = timedOut
        ? "The job URL took too long to load. Paste the job description instead."
        : "Couldn't load that job URL. Check your connection and paste the job description instead.";
      setJobError(message);
      setRawJobError(null);
      onJobChange(null);
      onFallbackChange({ required: true });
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

  function handleShowFallback() {
    if (interactionsLocked || jobUrlBusy) return;
    setJobError(null);
    setRawJobError(null);
    onJobChange(null);
    onFallbackChange({ required: true });
  }

  function handleDemoSelect(demo: DemoJob) {
    if (submitDisabled) return;
    setPdfError(null);
    setResumeError(null);
    setJobUrl("");
    setJobError(null);
    setRawJobText("");
    setRawJobCompany("");
    setRawJobTitle("");
    setRawJobError(null);
    onResumeTextChange(SAMPLE_RESUME);
    onJobChange(demo.job);
    onFallbackChange({ required: false });
    onSubmit({ resumeText: SAMPLE_RESUME, job: demo.job });
  }

  function handleAuditSubmit() {
    if (submitDisabled) return;

    const trimmedResume = resumeText.trim();
    let hasValidationError = false;

    if (trimmedResume === "") {
      setResumeError("Add your resume — upload a PDF or paste the text.");
      hasValidationError = true;
    } else {
      setResumeError(null);
    }

    let jobToSubmit: JobPosting | null = null;

    if (fallback.required) {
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
    } else if (!job) {
      setJobError(
        "Add a job first — paste a job URL or paste the description instead.",
      );
      hasValidationError = true;
    } else {
      const parsed = JobPostingSchema.safeParse(job);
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

    if (fallback.required) {
      onJobChange(jobToSubmit);
    }
    setJobError(null);
    onSubmit({ resumeText: trimmedResume, job: jobToSubmit });
  }

  return (
    <section
      aria-labelledby={headingId}
      className="w-full space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 shadow-xl shadow-black/20 sm:p-6"
    >
      <header className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold text-zinc-50">
          Drop in your resume and a job posting
        </h2>
        <p className="text-sm text-zinc-400">
          Get a blunt early-stage fit check in about 30 seconds.
        </p>
      </header>

      <section
        aria-labelledby={`${uid}-demo-heading`}
        className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-4"
      >
        <div className="space-y-1">
          <h3
            id={`${uid}-demo-heading`}
            className="text-sm font-semibold text-zinc-100"
          >
            Try a 1-click demo
          </h3>
          <p className="text-xs text-zinc-400">
            Loads the sample resume and a demo job posting, then runs the audit
            right away.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {DEMO_JOBS.map((demo) => (
            <button
              key={demo.case}
              type="button"
              onClick={() => handleDemoSelect(demo)}
              disabled={submitDisabled}
              aria-label={`Run ${demo.label} demo: ${demo.job.title} at ${demo.job.company}`}
              className={`flex h-full flex-col items-start gap-1 rounded-xl border bg-zinc-950/50 p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-50 ${DEMO_BUTTON_ACCENTS[demo.expectedVerdict]}`}
            >
              <span className="text-sm font-semibold text-zinc-50">
                {demo.label}
              </span>
              <span className="text-xs text-zinc-300">{demo.job.title}</span>
              <span className="text-xs text-zinc-500">{demo.job.company}</span>
            </button>
          ))}
        </div>
      </section>

      <section
        aria-labelledby={`${uid}-resume-heading`}
        aria-busy={pdfBusy || undefined}
        className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-4"
      >
        <div className="space-y-1">
          <h3
            id={`${uid}-resume-heading`}
            className="text-sm font-semibold text-zinc-100"
          >
            Resume
          </h3>
          <p className="text-xs text-zinc-400">
            Upload a PDF or paste your resume text below. PDF text is extracted
            in your browser.
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor={pdfInputId}
            className="block text-sm font-medium text-zinc-200"
          >
            Upload resume PDF
          </label>
          <input
            id={pdfInputId}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handlePdfChange}
            disabled={interactionsLocked || pdfBusy}
            aria-busy={pdfBusy || undefined}
            aria-describedby={resumeDescribedBy}
            className="block w-full cursor-pointer rounded-lg border border-zinc-700 bg-zinc-950 text-sm text-zinc-300 file:mr-3 file:cursor-pointer file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-sm file:font-medium file:text-zinc-100 hover:file:bg-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400/60 disabled:cursor-not-allowed disabled:opacity-50"
          />
          {pdfBusy ? (
            <p
              role="status"
              aria-live="polite"
              className="text-xs text-zinc-400"
            >
              Reading PDF text…
            </p>
          ) : null}
          {pdfError ? (
            <p
              id={pdfErrorId}
              role="alert"
              aria-live="assertive"
              className="text-sm text-rose-400"
            >
              {pdfError}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label
            htmlFor={resumeTextId}
            className="block text-sm font-medium text-zinc-200"
          >
            Resume text
          </label>
          <textarea
            id={resumeTextId}
            rows={9}
            value={resumeText}
            onChange={handleResumeTextChange}
            disabled={interactionsLocked || pdfBusy}
            placeholder="Paste your resume here…"
            aria-invalid={resumeError ? true : undefined}
            aria-describedby={resumeDescribedBy}
            className={`${INPUT_CLASSES} resize-y ${
              resumeError ? ERROR_INPUT_CLASSES : ""
            }`}
          />
          {resumeError ? (
            <p
              id={resumeErrorId}
              role="alert"
              aria-live="assertive"
              className="text-sm text-rose-400"
            >
              {resumeError}
            </p>
          ) : null}
        </div>
      </section>

      <section
        aria-labelledby={`${uid}-job-heading`}
        className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-4"
      >
        <div className="space-y-1">
          <h3
            id={`${uid}-job-heading`}
            className="text-sm font-semibold text-zinc-100"
          >
            Job posting
          </h3>
          <p className="text-xs text-zinc-400">
            Paste a Greenhouse, Lever, Ashby, or Speedrun job URL. If it
            can&apos;t be loaded automatically, paste the job description
            instead.
          </p>
        </div>

        <form
          onSubmit={handleJobUrlSubmit}
          noValidate
          className="space-y-2"
          aria-busy={jobUrlBusy || undefined}
        >
          <label
            htmlFor={jobUrlId}
            className="block text-sm font-medium text-zinc-200"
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
              className={`${INPUT_CLASSES} sm:flex-1 ${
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
              className="text-xs text-zinc-400"
            >
              Loading job posting…
            </p>
          ) : null}
          {jobError ? (
            <p
              id={jobErrorId}
              role="alert"
              aria-live="assertive"
              className="text-sm text-rose-400"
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
            className="space-y-1 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-300/80">
              Loaded job
            </p>
            <p className="text-sm font-semibold text-zinc-100">{job.title}</p>
            <p className="text-sm text-zinc-300">{job.company}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-zinc-400">
              <span className="rounded-full border border-zinc-700 px-2 py-0.5">
                {SOURCE_LABELS[job.source]}
              </span>
              {job.location ? <span>{job.location}</span> : null}
            </div>
          </div>
        ) : null}

        {fallback.required ? (
          <div className="space-y-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-amber-100">
                Paste the job description
              </h4>
              {fallback.reason ? (
                <p
                  id={fallbackReasonId}
                  role="status"
                  aria-live="polite"
                  className="text-sm text-amber-100/85"
                >
                  {fallback.reason}
                </p>
              ) : (
                <p className="text-sm text-zinc-400">
                  Paste the full job description below to continue as a manual
                  job posting.
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor={companyId}
                  className="block text-sm font-medium text-zinc-200"
                >
                  Company{" "}
                  <span className="font-normal text-zinc-500">(optional)</span>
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
                  className="block text-sm font-medium text-zinc-200"
                >
                  Role title{" "}
                  <span className="font-normal text-zinc-500">(optional)</span>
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
              <label
                htmlFor={rawJobId}
                className="block text-sm font-medium text-zinc-200"
              >
                Job description
              </label>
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
                  className="text-sm text-rose-400"
                >
                  {rawJobError}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={handleAuditSubmit}
          disabled={submitDisabled}
          aria-busy={loading || undefined}
          className={PRIMARY_BUTTON_CLASSES}
        >
          {loading ? "Running audit…" : "Run fit audit"}
        </button>
        {loading ? (
          <p role="status" aria-live="polite" className="text-sm text-zinc-400">
            Running your fit audit — hang tight.
          </p>
        ) : (
          <p className="text-xs text-zinc-500">
            Early-stage fit check, not keyword bingo.
          </p>
        )}
      </div>
    </section>
  );
}

export default InputPanel;
