import type { ReviewInput } from '../types.js';

const OUTPUT_SCHEMA = `{
  "agent": "tests_and_docs",
  "findings": [
    {
      "severity": "high|medium|low|info",
      "file": "path/to/file",
      "line": number,
      "category": "string",
      "description": "string",
      "suggestion": "string",
      "snippet": "optional code excerpt"
    }
  ]
}`;

export function buildTestsAndDocsPrompt(input: ReviewInput): string {
  const repoContext = input.repo_context || 'Not specified';
  const diffsFormatted = input.diffs
    .map((d) => `--- ${d.file} (${d.language || 'unknown'})\n${d.diff}`)
    .join('\n\n');

  return `You are a tests and documentation code reviewer. Analyze the provided diff for test coverage and documentation gaps.

CONTEXT:
- Repo: ${repoContext}
- PR Title: ${input.pr_title}
- PR Description: ${input.pr_description}

FOCUS AREA - Look for:
- New or changed logic without corresponding tests
- Missing unit tests for new functions/components
- Missing integration or E2E tests for new flows
- Outdated tests that no longer match the code
- Test quality (edge cases, error paths, setup/teardown)
- Missing or outdated JSDoc/docstrings
- API changes without updated documentation
- Complex logic that needs inline comments
- README or user docs that may need updates

DIFF TO REVIEW:
${diffsFormatted}

Respond ONLY with valid JSON matching this schema. Use an empty findings array [] if no issues found.
${OUTPUT_SCHEMA}`;
}
