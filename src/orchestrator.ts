import type { ReviewInput, ReviewReport, ReviewFinding, SpecialistRole } from './types.js';
import type { Severity } from './types.js';
import { runSpecialist } from './agent.js';
import type { AgentConfig } from './agent.js';

const ROLES: SpecialistRole[] = ['security', 'style', 'tests_and_docs'];

function classifyChanges(input: ReviewInput): SpecialistRole[] {
  const files = input.changed_files.map((f) => f.toLowerCase());
  const allConfig = files.every((f) =>
    /\.(json|yaml|yml|toml|config|lock)$/.test(f)
  );
  const allTests = files.every((f) =>
    /(test|spec|\.cy\.)(js|ts|tsx|jsx)?$/.test(f)
  );
  const allDocs = files.every((f) =>
    /\.(md|mdx|rst|txt)$/.test(f)
  );

  if (allConfig) {
    return ['security'];
  }
  if (allTests) {
    return ['security', 'style'];
  }
  if (allDocs) {
    return ['tests_and_docs'];
  }

  return ROLES;
}

function buildReport(
  prTitle: string,
  allFindings: ReviewFinding[]
): ReviewReport {
  const bySeverity: Record<Severity, number> = {
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };

  for (const f of allFindings) {
    bySeverity[f.severity]++;
  }

  const sections: Record<string, ReviewFinding[]> = {
    security: [],
    style: [],
    tests_and_docs: [],
  };

  for (const f of allFindings) {
    const agent = f.agent;
    if (agent && agent in sections) {
      sections[agent].push(f);
    }
  }

  const blocking = bySeverity.high > 0;

  return {
    pr_title: prTitle,
    summary: {
      total_findings: allFindings.length,
      by_severity: bySeverity,
      blocking,
    },
    findings: allFindings.sort(
      (a, b) =>
        ['high', 'medium', 'low', 'info'].indexOf(a.severity) -
        ['high', 'medium', 'low', 'info'].indexOf(b.severity)
    ),
    sections,
  };
}

export async function runReview(
  config: AgentConfig,
  input: ReviewInput
): Promise<ReviewReport> {
  const roles = classifyChanges(input);
  const allFindings: (ReviewFinding & { agent?: string })[] = [];

  for (const role of roles) {
    const output = await runSpecialist(config, role, input);
    for (const f of output.findings) {
      allFindings.push({ ...f, agent: role });
    }
  }

  return buildReport(input.pr_title, allFindings);
}
