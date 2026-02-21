import type { ReviewInput } from '../types.js';
import type { SpecialistRole } from '../types.js';
import { buildSecurityPrompt } from './security.js';
import { buildStylePrompt } from './style.js';
import { buildTestsAndDocsPrompt } from './tests-and-docs.js';

export function buildPrompt(role: SpecialistRole, input: ReviewInput): string {
  switch (role) {
    case 'security':
      return buildSecurityPrompt(input);
    case 'style':
      return buildStylePrompt(input);
    case 'tests_and_docs':
      return buildTestsAndDocsPrompt(input);
    default:
      throw new Error(`Unknown role: ${role}`);
  }
}
