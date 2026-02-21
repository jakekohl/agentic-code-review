import { describe, it, expect } from 'vitest';
import { classifyChanges } from '../src/orchestrator.js';
import type { ReviewInput } from '../src/types.js';

function makeInput(changedFiles: string[], prTitle = 'Test'): ReviewInput {
  return {
    pr_title: prTitle,
    pr_description: '',
    changed_files: changedFiles,
    diffs: changedFiles.map((file) => ({ file, diff: '' })),
  };
}

describe('classifyChanges', () => {
  it('runs all agents for source code changes', () => {
    const r = classifyChanges(makeInput(['src/auth/login.ts']));
    expect(r.agents_used).toEqual(['security', 'style', 'tests_and_docs']);
    expect(r.agents_skipped).toEqual([]);
    expect(r.reason).toContain('Source code');
  });

  it('runs security only for lock files', () => {
    const r = classifyChanges(makeInput(['yarn.lock']));
    expect(r.agents_used).toEqual(['security']);
    expect(r.agents_skipped).toEqual(['style', 'tests_and_docs']);
    expect(r.reason).toContain('Lock');
  });

  it('runs security only for config files', () => {
    const r = classifyChanges(makeInput(['tsconfig.json', '.env.example']));
    expect(r.agents_used).toEqual(['security']);
    expect(r.agents_skipped).toEqual(['style', 'tests_and_docs']);
  });

  it('runs security and style for test files only', () => {
    const r = classifyChanges(makeInput(['login.cy.js', 'utils.cy.ts']));
    expect(r.agents_used).toEqual(['security', 'style']);
    expect(r.agents_skipped).toEqual(['tests_and_docs']);
    expect(r.reason).toContain('Test files');
  });

  it('runs tests_and_docs only for docs', () => {
    const r = classifyChanges(makeInput(['README.md', 'docs/guide.mdx']));
    expect(r.agents_used).toEqual(['tests_and_docs']);
    expect(r.agents_skipped).toEqual(['security', 'style']);
    expect(r.reason).toContain('Documentation');
  });

  it('runs security only when no recognized source', () => {
    const r = classifyChanges(makeInput(['foo.xyz', 'data.bin']));
    expect(r.agents_used).toEqual(['security']);
    expect(r.agents_skipped).toEqual(['style', 'tests_and_docs']);
  });

  it('runs all agents when mixing source and config', () => {
    const r = classifyChanges(makeInput(['src/app.ts', 'package.json']));
    expect(r.agents_used).toEqual(['security', 'style', 'tests_and_docs']);
    expect(r.agents_skipped).toEqual([]);
  });
});
