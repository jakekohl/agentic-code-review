#!/usr/bin/env node

import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { runReview } from './orchestrator.js';
import type { ReviewInput, FileDiff } from './types.js';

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
      jsx: 'javascript',
      py: 'python',
      go: 'go',
      rs: 'rust',
    };
    const language = langMap[ext] ?? ext;
    return { file, diff: block.trim(), language };
  });
}

function getStagedDiff(): string {
  try {
    return execSync('git diff --cached', { encoding: 'utf-8' });
  } catch {
    throw new Error('No staged changes. Run `git add` first or pass a diff file.');
  }
}

function getUnstagedDiff(): string {
  try {
    return execSync('git diff', { encoding: 'utf-8' });
  } catch {
    throw new Error('Could not run git diff.');
  }
}

function getPrDiff(baseBranch: string): string {
  try {
    return execSync(`git diff ${baseBranch}...HEAD`, { encoding: 'utf-8' });
  } catch {
    throw new Error(
      `Could not run git diff against ${baseBranch}. Ensure you are on a branch and ${baseBranch} exists.`
    );
  }
}

function parseRawDiff(raw: string): FileDiff[] {
  const blocks = raw.split(/(?=^diff --git )/m).filter(Boolean);
  if (blocks.length === 0 && raw.trim()) {
    return [{ file: 'unknown', diff: raw }];
  }

  return blocks.map((block) => {
    const fileMatch = block.match(/diff --git a\/(.+?) b\//);
    const file = fileMatch ? fileMatch[1] : 'unknown';
    const ext = file.split('.').pop() ?? '';
    const langMap: Record<string, string> = {
      ts: 'typescript',
      tsx: 'typescript',
      js: 'javascript',
      jsx: 'javascript',
      py: 'python',
    };
    const language = langMap[ext] ?? ext;
    return { file, diff: block.trim(), language };
  });
}

function parseArgs(): {
  diffPath: string | undefined;
  prTitle: string;
  prDescription: string;
  useOllama: boolean;
  usePr: boolean;
  baseBranch: string;
} {
  const args = process.argv.slice(2);
  const ollamaIdx = args.indexOf('--ollama');
  const prIdx = args.indexOf('--pr');
  const baseIdx = args.indexOf('--base');

  const useOllama =
    ollamaIdx !== -1 ||
    process.env.OLLAMA === '1' ||
    process.env.REVIEW_PROVIDER === 'ollama';
  const usePr = prIdx !== -1;

  const baseBranch =
    baseIdx !== -1 && args[baseIdx + 1]
      ? args[baseIdx + 1]
      : process.env.REVIEW_BASE_BRANCH ?? 'main';

  const filtered = args.filter(
    (a, i) =>
      a !== '--ollama' &&
      a !== '--pr' &&
      a !== '--base' &&
      (baseIdx === -1 || i !== baseIdx + 1)
  );

  return {
    diffPath: usePr ? undefined : filtered[0],
    prTitle: (usePr ? filtered[0] : filtered[1]) ?? 'Local changes',
    prDescription: (usePr ? filtered[1] : filtered[2]) ?? '',
    useOllama,
    usePr,
    baseBranch,
  };
}

async function main() {
  const { diffPath, prTitle, prDescription, useOllama, usePr, baseBranch } =
    parseArgs();

  const config = useOllama
    ? {
        provider: 'ollama' as const,
        model: process.env.OLLAMA_MODEL ?? process.env.REVIEW_MODEL ?? undefined,
        baseURL: process.env.OLLAMA_BASE_URL,
      }
    : {
        provider: 'openai' as const,
        apiKey: process.env.OPENAI_API_KEY,
        model: process.env.REVIEW_MODEL ?? undefined,
      };

  if (config.provider === 'openai' && !config.apiKey) {
    console.error('Error: OPENAI_API_KEY environment variable is required.');
    console.error('  Or use --ollama to run against a local Ollama instance.');
    process.exit(1);
  }

  let diffs: FileDiff[];
  if (usePr) {
    const raw = getPrDiff(baseBranch);
    diffs = parseRawDiff(raw);
  } else if (diffPath && existsSync(resolve(diffPath))) {
    diffs = parseDiffFile(resolve(diffPath));
  } else if (diffPath === '--staged') {
    const raw = getStagedDiff();
    diffs = parseRawDiff(raw);
  } else if (diffPath === '--unstaged' || !diffPath) {
    const raw = diffPath === '--unstaged' ? getUnstagedDiff() : getUnstagedDiff();
    diffs = parseRawDiff(raw);
  } else {
    console.error(
      'Usage: npm run dev [--ollama] [--pr [--base <branch>]] [diff-file|--staged|--unstaged] [pr-title] [pr-description]'
    );
    process.exit(1);
  }

  if (diffs.length === 0 || diffs.every((d) => !d.diff.trim())) {
    console.error('No diff content to review.');
    process.exit(1);
  }

  const input: ReviewInput = {
    pr_title: prTitle,
    pr_description: prDescription,
    changed_files: diffs.map((d) => d.file),
    diffs,
    repo_context: 'TypeScript/JavaScript project',
  };

  console.log(
    `Running code review (${config.provider}${config.model ? ` / ${config.model}` : ''})...\n`
  );

  const report = await runReview(config, input);

  console.log(`# Code Review: ${report.pr_title}\n`);
  console.log(`**Routing:** ${report.routing.reason}`);
  console.log(`  Agents used: ${report.routing.agents_used.join(', ')}`);
  if (report.routing.agents_skipped.length > 0) {
    console.log(`  Skipped: ${report.routing.agents_skipped.join(', ')}\n`);
  } else {
    console.log('');
  }
  console.log(`**Summary:** ${report.summary.total_findings} findings`);
  console.log(`  - High: ${report.summary.by_severity.high}`);
  console.log(`  - Medium: ${report.summary.by_severity.medium}`);
  console.log(`  - Low: ${report.summary.by_severity.low}`);
  console.log(`  - Info: ${report.summary.by_severity.info}`);
  console.log(`  - Blocking: ${report.summary.blocking ? 'Yes' : 'No'}\n`);

  for (const f of report.findings) {
    const sev = f.severity.toUpperCase();
    const agent = f.agent ?? 'unknown';
    console.log(`## [${sev}] ${f.file}:${f.line} (${agent})`);
    console.log(`- **${f.category}**: ${f.description}`);
    console.log(`- **Suggestion**: ${f.suggestion}`);
    if (f.snippet) console.log(`- **Snippet**: \`${f.snippet}\``);
    console.log('');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
