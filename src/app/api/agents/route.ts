import { z } from "zod";
import { agentRequest, hasIssues } from "@/lib/ai/agents";
import { advisorConfigured, chatReply } from "@/lib/ai/chat";
import { runCheck } from "@/lib/engine/compare";
import { computeRiskScore } from "@/lib/engine/risk";
import type { DocumentExtraction } from "@/lib/engine/types";
import { extractionSchema } from "@/lib/server/extraction-schema";
import { assertSameOrigin, clientIp, fail, handler, json, readJson } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

const schema = z.object({
  agent: z.enum(["challenger", "fixer"]),
  language: z.enum(["az", "ru", "en"]),
  extractions: z.array(extractionSchema).length(3),
});

/** Runs one AI agent on a check. Stateless; the comparison is recomputed here by the Matcher. */
export const POST = handler(async (request: Request) => {
  assertSameOrigin(request);
  if (!rateLimit(`agents|${clientIp(request)}`, 30, 10 * 60_000)) return fail("tooManyRequests", 429);
  if (!advisorConfigured()) return fail("notConfigured", 503);
  const { agent, language, extractions } = await readJson(request, schema, 32_768);

  const result = runCheck(extractions as DocumentExtraction[]);
  if (agent === "fixer" && !hasIssues(result)) return fail("badRequest", 400);

  const { system, user } = agentRequest(agent, language, result, computeRiskScore(result));
  const reply = await chatReply(system, [{ role: "user", content: user }]);
  if (!reply.ok) return fail(reply.error, reply.error === "notConfigured" ? 503 : reply.error === "quotaExceeded" ? 429 : 502);
  return json({ reply: reply.text.slice(0, 8_000) });
});
