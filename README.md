# Agentic Code Review Pipeline

A multi-agent code review system using a single LLM with role-specific prompts. Specialists for **Security**, **Style**, and **Tests & Docs** analyze diffs and produce a consolidated report.

## Setup

```bash
npm install
npm run build
```

### OpenAI

Set your API key:

```bash
export OPENAI_API_KEY=sk-...
```

### Ollama (local)

1. [Install Ollama](https://ollama.com) and pull a code-capable model:

   ```bash
   ollama pull qwen2.5-coder
   ```

2. Run with `--ollama` or set `REVIEW_PROVIDER=ollama`:
   ```bash
   npm run dev -- --ollama samples/example.diff
   ```

## Usage

### Review unstaged changes (default)

```bash
npm run dev
```

### Review staged changes

```bash
git add -A
npm run dev -- --staged
```

### Review a diff file

```bash
npm run dev -- samples/example.diff "Add user auth" "Implements JWT-based login"
```

### Use Ollama (local model)

```bash
npm run dev -- --ollama samples/example.diff
# or
REVIEW_PROVIDER=ollama npm run dev -- samples/example.diff
```

### Options

- **`--staged`** – Review `git diff --cached`
- **`--unstaged`** – Review `git diff` (default if no diff path)
- **`<path>`** – Path to a diff file
- **`<pr-title>`** – PR title (optional)
- **`<pr-description>`** – PR description (optional)

### Environment

| Variable         | Description                            | Default                  |
|------------------|----------------------------------------|--------------------------|
| `OPENAI_API_KEY` | OpenAI API key (required for OpenAI)   | -                        |
| `REVIEW_PROVIDER`| `openai` or `ollama`                   | `openai`                 |
| `REVIEW_MODEL`   | Model for review calls                 | `gpt-4o-mini` / `qwen2.5-coder` |
| `OLLAMA`         | Set to `1` to use Ollama               | -                        |
| `OLLAMA_MODEL`   | Ollama model name                      | `qwen2.5-coder`          |
| `OLLAMA_BASE_URL`| Ollama API base URL                    | `http://localhost:11434/v1` |

## Architecture

```
Orchestrator
    ├── Security Agent
    ├── Style Agent
    └── Tests & Docs Agent
         ↓
   Consolidated Report
```

- **Single model**: One LLM with different system/user prompts per role
- **Sequential calls**: Agents run one after another
- **Smart routing**: Config-only diffs skip style; test-only diffs skip tests agent

## Project Structure

```
src/
├── agent.ts        # Runs specialist agents via OpenAI
├── orchestrator.ts # Routes and aggregates results
├── prompts/        # Role-specific prompt builders
├── schemas.ts      # Zod validation for LLM output
├── types.ts        # Shared types
├── cli.ts          # CLI entry point
└── index.ts        # Public API
```

## Programmatic API

```typescript
import { runReview } from './index.js';

const report = await runReview(
  {
    provider: 'ollama',
    model: 'qwen2.5-coder',
  },
  {
    pr_title: 'Add auth',
    pr_description: 'JWT login',
    changed_files: ['src/auth/login.ts'],
    diffs: [{ file: 'src/auth/login.ts', diff: '...', language: 'typescript' }],
    repo_context: 'Node.js API',
  }
);

// Or with OpenAI:
// runReview({ provider: 'openai', apiKey: 'sk-...', model: 'gpt-4o-mini' }, input);

console.log(report.summary);
console.log(report.findings);
```
