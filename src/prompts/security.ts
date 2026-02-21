import type { ReviewInput } from '../types.js';

const OUTPUT_SCHEMA = `{
  "agent": "security",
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

export function buildSecurityPrompt(input: ReviewInput): string {
  const repoContext = input.repo_context || 'Not specified';
  const diffsFormatted = input.diffs
    .map((d) => `--- ${d.file} (${d.language || 'unknown'})\n${d.diff}`)
    .join('\n\n');

  return `You are a security-focused code reviewer. Analyze the provided diff for vulnerabilities and security concerns.

CONTEXT:
- Repo: ${repoContext}
- PR Title: ${input.pr_title}
- PR Description: ${input.pr_description}

FOCUS AREA - Look for:
- SQL injection, XSS, command injection
- Hardcoded secrets, credentials, API keys
- Insecure deserialization or unsafe parsing
- Weak crypto, deprecated hashing (MD5, SHA1)
- Insecure file/network operations
- Authentication/authorization flaws
- Sensitive data exposure (logs, errors)
- Dependency or supply-chain concerns

DIFF TO REVIEW:
${diffsFormatted}

Respond ONLY with valid JSON matching this schema. Use an empty findings array [] if no issues found.
${OUTPUT_SCHEMA}`;
}
