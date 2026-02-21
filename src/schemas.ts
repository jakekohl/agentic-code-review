import { z } from 'zod';

/**
 * Zod schemas for validating LLM outputs
 */

export const ReviewFindingSchema = z.object({
  severity: z.enum(['high', 'medium', 'low', 'info']),
  file: z.string(),
  line: z.number(),
  category: z.string(),
  description: z.string(),
  suggestion: z.string(),
  snippet: z.string().optional(),
});

export const SpecialistOutputSchema = z.object({
  agent: z.string(),
  findings: z.array(ReviewFindingSchema),
});

export type ParsedSpecialistOutput = z.infer<typeof SpecialistOutputSchema>;
