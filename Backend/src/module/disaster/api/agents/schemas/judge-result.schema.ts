import { z } from 'zod';

export const judgeResultSchema = z.object({
  same_event: z
    .boolean()
    .describe('True if the sources describe the same real event as the claim'),
  occurred_within_window: z
    .boolean()
    .describe(
      'True only if the disaster ITSELF occurred within the allowed window, not merely that articles about it were published recently',
    ),
  confidence: z
    .number()
    .min(0)
    .max(1)
    .describe('0.0-1.0 confidence the event is real and accurately described'),
  conflicts: z
    .array(z.string())
    .describe('Contradictions between sources (empty list if none)'),
  reasoning: z.string().describe('One or two sentences'),
});

export type JudgeResult = z.infer<typeof judgeResultSchema>;
