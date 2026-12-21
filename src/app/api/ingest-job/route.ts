import { NextResponse } from "next/server";
import { ingestJobFromUrl } from "@/lib/ats";
import {
  IngestJobResponseSchema,
  type IngestJobResponse,
} from "@/lib/types";

function respond(response: IngestJobResponse, status: number) {
  const validated = IngestJobResponseSchema.parse(response);
  return NextResponse.json(validated, { status });
}

function badRequest(reason: string) {
  return respond({ fallbackRequired: true, reason }, 400);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Request body must be valid JSON.");
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return badRequest("Request body must be a JSON object with a url string.");
  }

  const rawUrl = (body as { url?: unknown }).url;
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    return badRequest("Request body must include a non-empty url string.");
  }

  const url = rawUrl.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return badRequest("Invalid job URL.");
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return badRequest("Job URL must use http or https.");
  }

  const result = await ingestJobFromUrl(url);
  return respond(result, 200);
}
