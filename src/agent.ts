import OpenAI from 'openai';
import { SpecialistOutputSchema } from './schemas.js';
import type { SpecialistRole } from './types.js';
import type { ReviewInput } from './types.js';
import type { SpecialistOutput } from './types.js';
import { buildPrompt } from './prompts/index.js';

export type Provider = 'openai' | 'ollama';

export interface AgentConfig {
  provider: Provider;
  apiKey?: string;
  model?: string;
  /** Ollama base URL (default: http://localhost:11434/v1) */
  baseURL?: string;
}

const OLLAMA_DEFAULT_BASE = 'http://localhost:11434/v1';
const OLLAMA_DEFAULT_MODEL = 'qwen2.5-coder';

function createClient(config: AgentConfig): OpenAI {
  if (config.provider === 'ollama') {
    return new OpenAI({
      baseURL: config.baseURL ?? OLLAMA_DEFAULT_BASE,
      apiKey: config.apiKey ?? 'ollama',
    });
  }
  return new OpenAI({
    apiKey: config.apiKey!,
  });
}

/**
 * Runs a single specialist agent with the given role and input.
 * Uses one model with role-specific prompts (sequential calls).
 */
export async function runSpecialist(
  config: AgentConfig,
  role: SpecialistRole,
  input: ReviewInput
): Promise<SpecialistOutput> {
  const openai = createClient(config);
  const model =
    config.model ??
    (config.provider === 'ollama' ? OLLAMA_DEFAULT_MODEL : 'gpt-4o-mini');
  const prompt = buildPrompt(role, input);

  const response = await openai.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content: 'You are a code reviewer. Respond only with valid JSON. No markdown, no explanation, just the JSON object.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: 0.2,
  });

  const content = response.choices[0]?.message?.content?.trim();
  if (!content) {
    return { agent: role, findings: [] };
  }

  // Strip markdown code blocks if present
  const rawJson = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

  try {
    const parsed = JSON.parse(rawJson);
    const result = SpecialistOutputSchema.parse({
      agent: role,
      findings: parsed.findings ?? [],
    });
    return result;
  } catch {
    return { agent: role, findings: [] };
  }
}
