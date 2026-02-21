#!/usr/bin/env node

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { runReview } from '../orchestrator.js';
import type { AgentConfig } from '../agent.js';
import type { ReviewInput, FileDiff } from '../types.js';

interface EvalCase {
  id: string;
  diff: string;
  pr_title: string;
  expect: {
    agents_used?: string[];
    agents_skipped?: string[];
    security_has_findings?: boolean;
    style_has_findings?: boolean;
    schema_valid?: boolean;
  };
}

function parseDiffFile(path: string): FileDiff[] {
  const content = readFileSync(path, 'utf-8');
  const blocks = content.split(/(?=^diff --git )/m).filter(Boolean);
  return blocks.map((block) => {
    const fileMatch = block.match(/diff --git a\/(.+?) b\//);
    const file = fileMatch ? fileMatch[1] : 'unknown';
    const ext = file.split('.').pop() ?? '';
    const langMap: Record<string, string> = {
      ts: 'typescript',
      tsx: 'typescript',
      js: 'javascript',
      json: 'json',
    };
    const language = langMap[ext] ?? ext;
    return { file, diff: block.trim(), language };
  });
}

function loadEvals(evalsPath: string): EvalCase[] {
  const p = resolve(process.cwd(), evalsPath);
  if (!existsSync(p)) {
    throw new Error(`Evals file not found: ${p}`);
  }
  return JSON.parse(readFileSync(p, 'utf-8')) as EvalCase[];
}

function checkExpectations(report: Awaited<ReturnType<typeof runReview>>, expect: EvalCase['expect']): string[] {
  const errors: string[] = [];

  if (expect.agents_used) {
    const used = report.routing.agents_used.join(',');
    const want = expect.agents_used.join(',');
    if (used !== want) {
      errors.push(`agents_used: got [${used}], expected [${want}]`);
    }
  }

  if (expect.agents_skipped) {
    const skipped = [...report.routing.agents_skipped].sort().join(',');
    const want = [...expect.agents_skipped].sort().join(',');
    if (skipped !== want) {
      errors.push(`agents_skipped: got [${skipped}], expected [${want}]`);
    }
  }

  if (expect.security_has_findings) {
    const count = report.sections.security?.length ?? 0;
    if (count === 0) {
      errors.push('security_has_findings: expected at least one security finding');
    }
  }

  if (expect.style_has_findings) {
    const count = report.sections.style?.length ?? 0;
    if (count === 0) {
      errors.push('style_has_findings: expected at least one style finding');
    }
  }

  if (expect.schema_valid !== false) {
    if (!report.routing || !report.summary || !Array.isArray(report.findings)) {
      errors.push('schema_valid: report missing routing, summary, or findings');
    }
  }

  return errors;
}

async function main() {
  const useOllama =
    process.env.OLLAMA === '1' || process.env.REVIEW_PROVIDER === 'ollama';
  const config: AgentConfig = useOllama
    ? {
        provider: 'ollama',
        model: process.env.OLLAMA_MODEL ?? process.env.REVIEW_MODEL,
        baseURL: process.env.OLLAMA_BASE_URL,
      }
    : {
        provider: 'openai',
        apiKey: process.env.OPENAI_API_KEY,
        model: process.env.REVIEW_MODEL,
      };

  if (config.provider === 'openai' && !config.apiKey) {
    console.error('Error: OPENAI_API_KEY required. Or set REVIEW_PROVIDER=ollama for local Ollama.');
    process.exit(1);
  }

  const evalsPath = process.argv[2] ?? 'tests/fixtures/evals.json';
  const cases = loadEvals(evalsPath);

  console.log(`Running ${cases.length} eval cases (${config.provider})...\n`);

  let passed = 0;
  let failed = 0;

  for (const c of cases) {
    const diffPath = resolve(process.cwd(), c.diff);
    if (!existsSync(diffPath)) {
      console.error(`[${c.id}] SKIP: diff not found: ${c.diff}`);
      failed++;
      continue;
    }

    const diffs = parseDiffFile(diffPath);
    const input: ReviewInput = {
      pr_title: c.pr_title,
      pr_description: '',
      changed_files: diffs.map((d) => d.file),
      diffs,
      repo_context: 'Test project',
    };

    try {
      const report = await runReview(config, input);
      const errors = checkExpectations(report, c.expect);

      if (errors.length === 0) {
        console.log(`[${c.id}] PASS (${report.summary.total_findings} findings)`);
        passed++;
      } else {
        console.log(`[${c.id}] FAIL`);
        errors.forEach((e) => console.log(`  - ${e}`));
        failed++;
      }
    } catch (err) {
      console.error(`[${c.id}] ERROR:`, err instanceof Error ? err.message : err);
      failed++;
    }
  }

  console.log(`\n--- ${passed} passed, ${failed} failed ---`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
