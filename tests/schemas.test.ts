import { describe, it, expect } from 'vitest';
import { SpecialistOutputSchema } from '../src/schemas.js';

describe('SpecialistOutputSchema', () => {
  it('parses valid output', () => {
    const input = {
      agent: 'security',
      findings: [
        {
          severity: 'high',
          file: 'src/auth.ts',
          line: 10,
          category: 'injection',
          description: 'SQL injection risk',
          suggestion: 'Use parameterized queries',
        },
      ],
    };
    const result = SpecialistOutputSchema.parse(input);
    expect(result.agent).toBe('security');
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].severity).toBe('high');
    expect(result.findings[0].file).toBe('src/auth.ts');
  });

  it('parses empty findings', () => {
    const result = SpecialistOutputSchema.parse({
      agent: 'style',
      findings: [],
    });
    expect(result.findings).toEqual([]);
  });

  it('rejects invalid severity', () => {
    expect(() =>
      SpecialistOutputSchema.parse({
        agent: 'security',
        findings: [{ severity: 'critical', file: 'a', line: 1, category: 'x', description: 'x', suggestion: 'x' }],
      })
    ).toThrow();
  });

  it('rejects missing required fields', () => {
    expect(() =>
      SpecialistOutputSchema.parse({
        agent: 'security',
        findings: [{ severity: 'high', file: 'a', line: 1 }],
      })
    ).toThrow();
  });
});
