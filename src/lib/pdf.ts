import type {
  TextItem,
  TextMarkedContent,
} from "pdfjs-dist/types/src/display/api";

/**
 * Client-side PDF text extraction.
 *
 * pdf.js is imported lazily and the worker points at the local bundled asset
 * so nothing is evaluated during SSR/prerender and no CDN request is made.
 */

export type PdfExtractionErrorCode =
  | "EMPTY_INPUT"
  | "INVALID_PDF"
  | "PASSWORD_PROTECTED"
  | "NO_TEXT"
  | "UNKNOWN";

const MESSAGES = {
  emptyInput: "Couldn't read this PDF — the file is empty.",
  invalidPdf: "Couldn't read this PDF. Make sure it's a valid PDF file.",
  passwordProtected:
    "This PDF is password-protected. Remove the password and try again.",
  noText: "This PDF has no selectable text — paste it as text instead.",
  unknown: "Couldn't read this PDF. Please try another file.",
} as const;

/** User-safe error surfaced for expected PDF extraction failures. */
export class PdfExtractionError extends Error {
  readonly code: PdfExtractionErrorCode;

  constructor(message: string, code: PdfExtractionErrorCode = "UNKNOWN") {
    super(message);
    this.name = "PdfExtractionError";
    this.code = code;
  }
}

type PdfJsModule = typeof import("pdfjs-dist");

let pdfJsPromise: Promise<PdfJsModule> | null = null;

function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = import("pdfjs-dist")
      .then((pdfjs) => {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        return pdfjs;
      })
      .catch((error: unknown) => {
        pdfJsPromise = null;
        throw error;
      });
  }
  return pdfJsPromise;
}

async function toBytes(
  input: File | Blob | ArrayBuffer | Uint8Array,
): Promise<Uint8Array> {
  let bytes: Uint8Array;

  if (typeof Blob !== "undefined" && input instanceof Blob) {
    bytes = new Uint8Array(await input.arrayBuffer());
  } else if (input instanceof ArrayBuffer) {
    // Copy so pdf.js can transfer ownership without detaching the caller's buffer.
    bytes = new Uint8Array(input.slice(0));
  } else if (input instanceof Uint8Array) {
    bytes = new Uint8Array(input);
  } else {
    throw new PdfExtractionError(MESSAGES.invalidPdf, "INVALID_PDF");
  }

  if (bytes.byteLength === 0) {
    throw new PdfExtractionError(MESSAGES.emptyInput, "EMPTY_INPUT");
  }

  return bytes;
}

function isTextItem(
  item: TextItem | TextMarkedContent,
): item is TextItem {
  return "str" in item && typeof item.str === "string";
}

function extractPageText(
  items: ReadonlyArray<TextItem | TextMarkedContent>,
): string {
  let text = "";
  let previous: TextItem | null = null;

  for (const item of items) {
    if (!isTextItem(item)) continue;

    const str = item.str;
    if (str === "") {
      if (item.hasEOL && text !== "" && !text.endsWith("\n")) {
        text += "\n";
      }
      previous = item;
      continue;
    }

    if (
      previous &&
      text !== "" &&
      !text.endsWith("\n") &&
      !/\s$/.test(text) &&
      !/^\s/.test(str)
    ) {
      const [prevX, prevY] = [previous.transform[4], previous.transform[5]];
      const [x, y] = [item.transform[4], item.transform[5]];
      const height = Math.max(
        Number(previous.height) || 0,
        Number(item.height) || 0,
      );

      if ([prevX, prevY, x, y].every(Number.isFinite)) {
        if (Math.abs(y - prevY) > Math.max(height * 0.5, 1)) {
          text += "\n";
        } else {
          const prevEndX = prevX + (Number(previous.width) || 0);
          if (x - prevEndX > Math.max(height * 0.15, 1)) {
            text += " ";
          }
        }
      } else {
        text += " ";
      }
    }

    text += str;
    if (item.hasEOL && !text.endsWith("\n")) {
      text += "\n";
    }
    previous = item;
  }

  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function toPdfExtractionError(error: unknown): PdfExtractionError {
  if (error instanceof PdfExtractionError) return error;

  const name =
    error instanceof Error
      ? error.name
      : typeof error === "object" && error !== null && "name" in error
        ? String((error as { name: unknown }).name)
        : "";
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" &&
          error !== null &&
          "message" in error
        ? String((error as { message: unknown }).message)
        : "";

  if (name === "PasswordException" || /password/i.test(message)) {
    return new PdfExtractionError(
      MESSAGES.passwordProtected,
      "PASSWORD_PROTECTED",
    );
  }

  if (
    name === "InvalidPDFException" ||
    name === "FormatError" ||
    name === "MissingPDFException" ||
    /invalid pdf|pdf header|bad xref|could not parse/i.test(message)
  ) {
    return new PdfExtractionError(MESSAGES.invalidPdf, "INVALID_PDF");
  }

  return new PdfExtractionError(MESSAGES.unknown, "UNKNOWN");
}

/**
 * Extracts selectable text from a PDF entirely in the browser.
 *
 * Returns trimmed text with pages separated by a blank line. The input is
 * never mutated, and the pdf.js document/worker is destroyed afterward.
 */
export async function extractPdfText(
  input: File | Blob | ArrayBuffer | Uint8Array,
): Promise<string> {
  const data = await toBytes(input);

  let loadingTask: ReturnType<PdfJsModule["getDocument"]> | null = null;

  try {
    const pdfjs = await loadPdfJs();
    loadingTask = pdfjs.getDocument({
      data,
      verbosity: 0,
    });

    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const text = extractPageText(content.items);
        if (text !== "") pageTexts.push(text);
      } finally {
        page.cleanup();
      }
    }

    const fullText = pageTexts.join("\n\n").trim();
    if (fullText === "") {
      throw new PdfExtractionError(MESSAGES.noText, "NO_TEXT");
    }
    return fullText;
  } catch (error) {
    throw toPdfExtractionError(error);
  } finally {
    if (loadingTask) {
      try {
        await loadingTask.destroy();
      } catch {
        // Cleanup is best-effort and must not mask extraction results.
      }
    }
  }
}
