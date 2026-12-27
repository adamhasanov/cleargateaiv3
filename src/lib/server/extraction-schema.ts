import { z } from "zod";
import { DOCUMENT_IDS } from "@/lib/engine/types";

/** Extracted values as the browser sends them back (no file content, no unmasked text). */
const value = z.object({
  raw: z.string().max(200),
  number: z.number().finite().optional(),
  unit: z.string().max(40).optional(),
  code: z.string().max(40).optional(),
  basis: z.enum(["gross", "net", "unspecified"]).optional(),
});
const outcome = z.discriminatedUnion("status", [
  z.object({ status: z.literal("value"), value }),
  z.object({ status: z.literal("notFound") }),
  z.object({ status: z.literal("notApplicable") }),
]);
export const extractionSchema = z.object({
  document: z.enum(DOCUMENT_IDS),
  readable: z.boolean(),
  fields: z.object({ weight: outcome, quantity: outcome, price: outcome, hsCode: outcome }),
});
