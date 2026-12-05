import { z } from 'zod';

export const safetyAdviceSchema = z.object({
  actions: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe('Three to five short imperative safety actions'),
  found_in_context: z
    .boolean()
    .describe('True only if the context contained usable safety actions'),
  pages: z
    .array(z.number().int())
    .describe('Guide page numbers supporting the actions'),
});

export type SafetyAdviceResult = z.infer<typeof safetyAdviceSchema>;
