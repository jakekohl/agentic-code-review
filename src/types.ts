/**
 * Shared types for the Agentic Code Review Pipeline
 */

export type Severity = 'high' | 'medium' | 'low' | 'info';

export interface ReviewFinding {
  severity: Severity;
  file: string;
  line: number;
  category: string;
  description: string;
  suggestion: string;
  snippet?: string;
  /** Set by orchestrator when aggregating multi-agent results */
  agent?: SpecialistRole;
}

export interface SpecialistOutput {
  agent: string;
  findings: ReviewFinding[];
}

export interface FileDiff {
  file: string;
  diff: string;
  language?: string;
}

export interface ReviewInput {
  pr_title: string;
  pr_description: string;
  base_branch?: string;
  changed_files: string[];
  diffs: FileDiff[];
  repo_context?: string;
}

export interface RoutingDecision {
  agents_used: SpecialistRole[];
  agents_skipped: SpecialistRole[];
  reason: string;
}

export interface ReviewReport {
  pr_title: string;
  summary: {
    total_findings: number;
    by_severity: Record<Severity, number>;
    blocking: boolean;
  };
  routing: RoutingDecision;
  findings: ReviewFinding[];
  sections: Record<string, ReviewFinding[]>;
}

export type SpecialistRole = 'security' | 'style' | 'tests_and_docs';
