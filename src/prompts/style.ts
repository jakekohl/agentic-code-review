import type { ReviewInput } from '../types.js';

const OUTPUT_SCHEMA = `{
  "agent": "style",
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

export function buildStylePrompt(input: ReviewInput): string {
  const repoContext = input.repo_context || 'Not specified';
  const diffsFormatted = input.diffs
    .map((d) => `--- ${d.file} (${d.language || 'unknown'})\n${d.diff}`)
    .join('\n\n');

  return `You are a code style and consistency reviewer. Analyze the provided diff for style issues and maintainability.

CONTEXT:
- Repo: ${repoContext}
- PR Title: ${input.pr_title}
- PR Description: ${input.pr_description}

FOCUS AREA - Look for:
- Naming conventions (variables, functions, files)
- Unused imports, variables, or dead code
- Code duplication (DRY violations)
- Overly complex functions (extract smaller units)
- Inconsistent formatting (indentation, quotes, semicolons)
- Magic numbers or strings (prefer constants)
- Long lines, deep nesting
- Inconsistent patterns compared to typical project conventions

DIFF TO REVIEW:
${diffsFormatted}

Respond ONLY with valid JSON matching this schema. Use an empty findings array [] if no issues found.
${OUTPUT_SCHEMA}`;
}
