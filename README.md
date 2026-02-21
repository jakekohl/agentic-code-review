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

### Review current branch as PR

Review the diff of your current branch against a base branch (e.g. what would be merged):

```bash
# Diff against main
npm run dev -- --pr

# Diff against another base branch
npm run dev -- --pr --base develop

# With title and description
npm run dev -- --pr "Add user auth" "Implements JWT login"

# With Ollama
npm run dev -- --ollama --pr --base main
```

### Use Ollama (local model)

```bash
npm run dev -- --ollama samples/example.diff
# or
REVIEW_PROVIDER=ollama npm run dev -- samples/example.diff
```

### Options

- **`--pr`** – Review current branch as a PR (`git diff <base>...HEAD`)
- **`--base <branch>`** – Base branch for `--pr` (default: `main`)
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
| `REVIEW_BASE_BRANCH` | Default base branch for `--pr`   | `main`                     |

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
- **Smart routing**: Orchestrator skips agents based on changed file types:

  | Change type        | Security | Style | Tests & Docs |
  |--------------------|----------|-------|--------------|
  | Lock files         | ✓        | -     | -            |
  | Config files       | ✓        | -     | -            |
  | Test files only    | ✓        | ✓     | -            |
  | Docs only          | -        | -     | ✓            |
  | Source code        | ✓        | ✓     | ✓            |

  CLI output shows which agents ran and the routing reason.

## Testing

### Unit tests (deterministic)

Run tests for orchestration and routing logic:

```bash
npm test
```

### Eval (LLM-based)

Run the pipeline against a curated eval set and assert on routing, schema validity, and expected finding patterns:

```bash
# With OpenAI
OPENAI_API_KEY=sk-... npm run eval

# With Ollama
REVIEW_PROVIDER=ollama npm run eval
```

Eval cases are defined in `tests/fixtures/evals.json`. Add cases with `expect` fields for `agents_used`, `agents_skipped`, `security_has_findings`, `style_has_findings`, and `schema_valid`.

## Project Structure

```
src/
├── agent.ts        # Runs specialist agents via OpenAI/Ollama
├── orchestrator.ts # Routes and aggregates results
├── prompts/        # Role-specific prompt builders
├── schemas.ts      # Zod validation for LLM output
├── types.ts        # Shared types
├── cli.ts          # CLI entry point
├── eval/           # Eval runner for LLM-based regression
│   └── run.ts
└── index.ts        # Public API
tests/
├── orchestrator.test.ts  # Unit tests for routing
└── fixtures/             # Eval diffs and evals.json
```

## RoutingDecision

`RoutingDecision` describes which specialist agents ran for a given review and why. Use it to show users which checks were performed, log routing decisions, or branch logic based on the review scope (e.g. full review vs. config-only).

Import the type from the package:

```typescript
import { runReview, type RoutingDecision } from './index.js';
```

```typescript
interface RoutingDecision {
  agents_used: SpecialistRole[];    // agents that ran, e.g. ['security', 'style', 'tests_and_docs']
  agents_skipped: SpecialistRole[]; // agents skipped for this change set
  reason: string;                   // human-readable explanation
}
```

### Accessing and using routing

```typescript
import { runReview } from './index.js';

const report = await runReview(config, input);

// Access the routing object
const { agents_used, agents_skipped, reason } = report.routing;

// Use the reason field: display it to users or log it
console.log(`Routing: ${reason}`);

// Handle different routing scenarios
if (agents_skipped.length > 0) {
  console.log(`Skipped agents: ${agents_skipped.join(', ')} (${reason})`);
}
if (agents_used.includes('security')) {
  // Security findings may require different handling
  const securityFindings = report.sections.security ?? [];
}
if (agents_used.length === 1) {
  // Narrow review (e.g. config-only or docs-only)
  console.log(`Single-agent review: ${agents_used[0]}`);
}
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
console.log(report.routing);  // { agents_used, agents_skipped, reason }
```
