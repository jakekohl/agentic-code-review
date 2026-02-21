import type {
  ReviewInput,
  ReviewReport,
  ReviewFinding,
  SpecialistRole,
  RoutingDecision,
} from './types.js';
import type { Severity } from './types.js';
import { runSpecialist } from './agent.js';
import type { AgentConfig } from './agent.js';

/** Canonical list of all specialist roles; used when running a full source-code review */
const ALL_ROLES: SpecialistRole[] = ['security', 'style', 'tests_and_docs'];

/** @internal Exported for unit testing */
export function classifyChanges(input: ReviewInput): RoutingDecision {
  const files = input.changed_files.map((f) => f.toLowerCase());
  const allLock = files.every((f) => /\.(lock)$/.test(f));
  const allConfig = files.every((f) =>
    /\.(json|yaml|yml|toml|config|lock|env\.example)$/.test(f)
  );
  const allTests = files.every((f) =>
    /(test|spec|\.cy\.)(js|ts|tsx|jsx|cjs|mjs)?$/.test(f)
  );
  const allDocs = files.every((f) =>
    /\.(md|mdx|rst|txt)$/.test(f)
  );
  const hasSource = files.some((f) =>
    /\.(ts|tsx|js|jsx|py|go|rs|java|kt|vue|svelte)$/.test(f)
  );

  if (allLock) {
    return {
      agents_used: ['security'],
      agents_skipped: ['style', 'tests_and_docs'],
      reason: 'Lock files only – security check for supply chain; style/docs not applicable',
    };
  }
  if (allConfig) {
    return {
      agents_used: ['security'],
      agents_skipped: ['style', 'tests_and_docs'],
      reason: 'Config files only – security check; style and tests/docs rarely apply',
    };
  }
  if (allTests) {
    return {
      agents_used: ['security', 'style'],
      agents_skipped: ['tests_and_docs'],
      reason: 'Test files only – skip tests agent to avoid circular review',
    };
  }
  if (allDocs) {
    return {
      agents_used: ['tests_and_docs'],
      agents_skipped: ['security', 'style'],
      reason: 'Documentation only – focus on docs quality and consistency',
    };
  }
  if (!hasSource) {
    return {
      agents_used: ['security'],
      agents_skipped: ['style', 'tests_and_docs'],
      reason: 'No recognizable source code – security check only',
    };
  }

  return {
    agents_used: ALL_ROLES,
    agents_skipped: [],
    reason: 'Source code changes – run all agents',
  };
}

function buildReport(
  prTitle: string,
  allFindings: ReviewFinding[],
  routing: RoutingDecision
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
    routing,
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
  const routing = classifyChanges(input);
  const allFindings: (ReviewFinding & { agent?: SpecialistRole })[] = [];

  for (const role of routing.agents_used) {
    const output = await runSpecialist(config, role, input);
    for (const f of output.findings) {
      allFindings.push({ ...f, agent: role });
    }
  }

  return buildReport(input.pr_title, allFindings, routing);
}
