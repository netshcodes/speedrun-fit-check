"use client";

import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { ByokProviderSchema, type ByokProvider } from "@/lib/types";

export interface ByokSubmission {
  provider: ByokProvider;
  apiKey: string;
}

export interface ByokModalProps {
  /** Controlled open state owned by the page. */
  open: boolean;
  /** Called when the user dismisses the modal (Escape, backdrop, close, cancel). */
  onClose: () => void;
  /** Called with the selected provider and trimmed API key after validation. */
  onSubmit: (credentials: ByokSubmission) => void;
  /** Optional trigger context, e.g. why the rate-limit prompt was opened. */
  reason?: string | null;
  /** Audit submission in-flight state owned by the page. */
  submitting?: boolean;
  /** Submission error passed down from the page; keeps retry available. */
  error?: string | null;
}

const PROVIDER_LABELS: Record<ByokProvider, string> = {
  deepseek: "DeepSeek",
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

const PROVIDER_OPTIONS: ReadonlyArray<{ value: ByokProvider; label: string }> =
  ByokProviderSchema.options.map((value) => ({
    value,
    label: PROVIDER_LABELS[value],
  }));

const DEFAULT_PROVIDER: ByokProvider = "deepseek";

const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const INPUT_CLASSES =
  "w-full rounded-md border border-border-base bg-bg-base px-3 py-2 text-sm text-fg-base placeholder:text-fg-muted transition-colors focus:border-border-strong focus:outline-none focus:ring-2 focus:ring-fg-base/30 disabled:cursor-not-allowed disabled:opacity-50";
const ERROR_INPUT_CLASSES =
  "border-verdict-skip/70 focus:border-verdict-skip";
const PRIMARY_BUTTON_CLASSES =
  "inline-flex items-center justify-center rounded-md bg-fg-base px-4 py-2 text-sm font-semibold text-bg-base transition-colors hover:bg-fg-base/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY_BUTTON_CLASSES =
  "inline-flex items-center justify-center rounded-md border border-border-base bg-bg-surface px-4 py-2 text-sm font-medium text-fg-base transition-colors hover:border-border-strong hover:bg-bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:cursor-not-allowed disabled:opacity-50";
const CLOSE_BUTTON_CLASSES =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-base bg-bg-surface text-fg-muted transition-colors hover:border-border-strong hover:bg-bg-subtle hover:text-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:cursor-not-allowed disabled:opacity-50";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ByokDialogProps = Omit<ByokModalProps, "open">;

function ByokDialog({
  onClose,
  onSubmit,
  reason = null,
  submitting = false,
  error = null,
}: ByokDialogProps) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descriptionId = `${uid}-description`;
  const reasonId = `${uid}-reason`;
  const keyInputId = `${uid}-api-key`;
  const keyHintId = `${uid}-key-hint`;
  const validationErrorId = `${uid}-validation-error`;
  const submissionErrorId = `${uid}-submission-error`;

  const dialogRef = useRef<HTMLDivElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);

  const [provider, setProvider] = useState<ByokProvider>(DEFAULT_PROVIDER);
  const [apiKey, setApiKey] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTarget =
      keyInputRef.current && !keyInputRef.current.disabled
        ? keyInputRef.current
        : dialogRef.current;
    focusTarget?.focus();

    return () => {
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, []);

  useEffect(() => {
    function handleDocumentKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        event.preventDefault();
        setApiKey("");
        setValidationError(null);
        onClose();
      }
    }

    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [onClose, submitting]);

  const hasReason = typeof reason === "string" && reason.trim() !== "";
  const dialogDescribedBy = hasReason
    ? `${descriptionId} ${reasonId}`
    : descriptionId;

  const keyDescribedBy =
    [
      keyHintId,
      validationError ? validationErrorId : null,
      error ? submissionErrorId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  function handleClose() {
    if (submitting) return;
    setApiKey("");
    setValidationError(null);
    onClose();
  }

  function handleKeyChange(event: ChangeEvent<HTMLInputElement>) {
    setApiKey(event.target.value);
    if (validationError) setValidationError(null);
  }

  function handleProviderChange(nextProvider: ByokProvider) {
    setProvider(nextProvider);
    if (validationError) setValidationError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedKey = apiKey.trim();
    if (trimmedKey === "") {
      setValidationError("Enter your API key to run the audit.");
      keyInputRef.current?.focus();
      return;
    }

    setValidationError(null);
    onSubmit({ provider, apiKey: trimmedKey });
  }

  function handleDialogKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusableElements = Array.from(
      dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter(
      (element) =>
        !element.matches(":disabled") &&
        element.getAttribute("aria-hidden") !== "true",
    );

    if (focusableElements.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = focusableElements[0];
    const last = focusableElements[focusableElements.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || active === dialog) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: REVEAL_EASE }}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={submitting}
        onClick={handleClose}
        className="absolute inset-0 h-full w-full cursor-default bg-overlay"
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={dialogDescribedBy}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 4 }}
        transition={{ duration: 0.18, ease: REVEAL_EASE }}
        className="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-md border border-border-strong bg-bg-surface p-5 focus:outline-none sm:p-6"
      >
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h2 id={titleId} className="text-lg font-semibold text-fg-base">
              Use your own API key
            </h2>
            <p
              id={descriptionId}
              className="text-sm leading-relaxed text-fg-muted"
            >
              Pick a provider and paste an API key to run the audit on your own
              quota.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close dialog"
            className={CLOSE_BUTTON_CLASSES}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </header>

        <form
          onSubmit={handleSubmit}
          noValidate
          aria-busy={submitting || undefined}
          className="mt-5 space-y-5"
        >
          {hasReason ? (
            <p
              id={reasonId}
              className="rounded-md border border-verdict-stretch/40 bg-verdict-stretch/10 px-3 py-2 text-sm leading-relaxed text-verdict-stretch"
            >
              {reason}
            </p>
          ) : null}

          {error ? (
            <p
              id={submissionErrorId}
              role="alert"
              aria-live="assertive"
              className="rounded-md border border-verdict-skip/40 bg-verdict-skip/10 px-3 py-2 text-sm leading-relaxed text-verdict-skip"
            >
              {error}
            </p>
          ) : null}

          <fieldset className="space-y-2" disabled={submitting}>
            <legend className="text-sm font-medium text-fg-base">
              Provider
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PROVIDER_OPTIONS.map((option) => {
                const selected = provider === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex items-center gap-2.5 rounded-md border bg-bg-base px-3 py-2.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-fg-base/50 focus-within:ring-offset-2 focus-within:ring-offset-bg-surface ${
                      selected
                        ? "border-fg-base bg-bg-subtle text-fg-base"
                        : "border-border-base text-fg-muted hover:border-border-strong"
                    } ${submitting ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                  >
                    <input
                      type="radio"
                      name={uid}
                      value={option.value}
                      checked={selected}
                      onChange={() => handleProviderChange(option.value)}
                      disabled={submitting}
                      className="h-4 w-4 shrink-0 accent-fg-base"
                    />
                    <span className="font-medium">{option.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label
              htmlFor={keyInputId}
              className="block text-sm font-medium text-fg-base"
            >
              API key
            </label>
            <input
              ref={keyInputRef}
              id={keyInputId}
              type="password"
              value={apiKey}
              onChange={handleKeyChange}
              disabled={submitting}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Paste your API key"
              aria-invalid={validationError ? true : undefined}
              aria-describedby={keyDescribedBy}
              className={`${INPUT_CLASSES} ${
                validationError ? ERROR_INPUT_CLASSES : ""
              }`}
            />
            <p
              id={keyHintId}
              className="text-xs leading-relaxed text-fg-muted"
            >
              Your key is used only for the current browser session and is sent
              directly with the audit request. It is never stored on our
              servers.
            </p>
            {validationError ? (
              <p
                id={validationErrorId}
                role="alert"
                aria-live="assertive"
                className="text-sm text-verdict-skip"
              >
                {validationError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className={SECONDARY_BUTTON_CLASSES}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting || undefined}
              className={PRIMARY_BUTTON_CLASSES}
            >
              {submitting ? "Running audit…" : "Run audit with this key"}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export function ByokModal({ open, ...dialogProps }: ByokModalProps) {
  return (
    <AnimatePresence>
      {open ? <ByokDialog key="byok-dialog" {...dialogProps} /> : null}
    </AnimatePresence>
  );
}

export default ByokModal;
