import { NextResponse } from "next/server";
import { enrichSpeedrunRoles, getSpeedrunRoles } from "@/lib/speedrun";
import {
  AuditApiResponseSchema,
  AuditRequestSchema,
  type AuditApiResponse,
  type AuditResult,
} from "@/lib/types";
import {
  ByokHeaderError,
  MissingDefaultCredentialsError,
  isMissingCredentialsError,
  isRateLimitError,
  parseByokHeaders,
  resolveAuditModelCandidates,
  type ByokCredentials,
  type ResolvedAuditModel,
} from "@/lib/llm/provider";
import {
  AuditValidationError,
  auditFit,
  selectCandidateRoles,
} from "@/lib/llm/rubric";

function respond(
  response: AuditApiResponse,
  status: number,
  headers?: HeadersInit,
) {
  const validated = AuditApiResponseSchema.parse(response);
  return NextResponse.json(validated, { status, headers });
}

function badRequest(message: string) {
  return NextResponse.json(
    { error: "INVALID_REQUEST", message },
    { status: 400 },
  );
}

function rateLimited() {
  return respond({ error: "RATE_LIMITED", allowByok: true }, 429);
}

function success(result: AuditResult, modelUsed: string) {
  return respond({ result, modelUsed }, 200, {
    "x-model-used": modelUsed,
  });
}

function upstreamError(error: string, message: string) {
  return NextResponse.json({ error, message }, { status: 502 });
}

function parseRequestHeaders(headers: Headers): ByokCredentials | null {
  return parseByokHeaders(headers);
}

function resolveModelsOrResponse(
  byok: ByokCredentials | null,
): ResolvedAuditModel[] | Response {
  try {
    return resolveAuditModelCandidates(byok);
  } catch (error) {
    if (error instanceof MissingDefaultCredentialsError) {
      return rateLimited();
    }
    if (error instanceof ByokHeaderError) {
      return badRequest(error.message);
    }
    return upstreamError(
      "LLM_CONFIG_ERROR",
      "Could not configure the audit model.",
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Request body must be valid JSON.");
  }

  const parsed = AuditRequestSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const detail = issue
      ? `${issue.path.join(".") || "body"}: ${issue.message}`
      : "Invalid request body.";
    return badRequest(`Invalid audit request: ${detail}.`);
  }

  if (parsed.data.resumeText.trim().length === 0) {
    return badRequest("resumeText must not be empty.");
  }

  let byok: ByokCredentials | null;
  try {
    byok = parseRequestHeaders(request.headers);
  } catch (error) {
    if (error instanceof ByokHeaderError) {
      return badRequest(error.message);
    }
    return badRequest("Invalid BYOK headers.");
  }

  const candidates = resolveModelsOrResponse(byok);
  if (candidates instanceof Response) return candidates;

  try {
    const roles = await getSpeedrunRoles();
    const candidateRoles = await enrichSpeedrunRoles(
      selectCandidateRoles(roles, parsed.data.job),
    );

    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      const hasNextCandidate = index < candidates.length - 1;

      try {
        const result = await auditFit({
          resumeText: parsed.data.resumeText,
          job: parsed.data.job,
          candidateRoles,
          model: candidate.model,
        });
        return success(result, candidate.modelId);
      } catch (error) {
        if (isRateLimitError(error)) {
          if (hasNextCandidate) {
            continue;
          }
          return rateLimited();
        }
        if (!candidate.isByok && isMissingCredentialsError(error)) {
          return rateLimited();
        }
        if (error instanceof AuditValidationError) {
          return upstreamError(
            "LLM_INVALID_OUTPUT",
            "The audit model returned an invalid result. Please try again.",
          );
        }
        return upstreamError(
          "LLM_ERROR",
          "The audit model failed to respond. Please try again.",
        );
      }
    }

    return upstreamError(
      "LLM_ERROR",
      "The audit model failed to respond. Please try again.",
    );
  } catch (error) {
    if (isRateLimitError(error)) {
      return rateLimited();
    }
    return upstreamError(
      "LLM_ERROR",
      "The audit model failed to respond. Please try again.",
    );
  }
}
