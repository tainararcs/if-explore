# AGENTS.md

## 1. Scope

This file is the entry point for agent instructions in this repository. It does
not define conventions: it says where they live and what must be read before
touching code.

Each part has its own `AGENTS.md` (operational rules: procedure, checks,
definition of done) and its own `docs/project-guidelines.md` (source of truth
for architecture and conventions). The shared business logic is in
[docs/system-logic.md](docs/system-logic.md) — sync, classification, copies,
recommendations — and it applies to both parts.

## 2. Before implementing

Read, in this order, for the part you are changing:

| Area | Operational rules | Architecture |
|---|---|---|
| `frontend/` | [frontend/AGENTS.md](frontend/AGENTS.md) | [frontend/docs/project-guidelines.md](frontend/docs/project-guidelines.md) |
| `backend/` | [backend/AGENTS.md](backend/AGENTS.md) | [backend/docs/project-guidelines.md](backend/docs/project-guidelines.md) |
| Shared logic | — | [docs/system-logic.md](docs/system-logic.md) |

Also read:

- [frontend/docs/design-guidelines.md](frontend/docs/design-guidelines.md) before
  any visual or interaction change.
- [backend/README.md](backend/README.md) for commands, environment variables, and
  the API reference (frontend: [frontend/README.md](frontend/README.md)).
- The view-specific specification in `.claude/skills/<skill>/SKILL.md` when the
  task matches a skill (`welcome-view`, `taste-onboarding-view`, `home-view`,
  `book-detail-view`, `catalog-view`, `ai-discovery-api`).

Do not infer conventions from this file. When the guidelines and an instruction
file disagree, the guideline wins; report the conflict instead of picking one
silently.

## 3. Non-negotiables

- The API contract is shared: changing `backend/` schemas means changing
  `frontend/src/models/` and `frontend/src/services/catalog-parsers.ts`.
- Business rules (search, ranking, recommendations, availability) live in the
  backend; the frontend displays what the API returns.
- Visitor preferences stay in the browser; never identify who borrowed a book.
- Do not weaken types, lint, security settings, or tests to make a change pass.
- Do not add dependencies without a concrete justification.

## 4. Checks before finishing

| Part | Commands (from the part's directory, virtual environment active) |
|---|---|
| `frontend/` | `npm run lint`, `npm run typecheck`, `npm run build` |
| `backend/` | `python manage.py check`, `python manage.py makemigrations --check --dry-run`, `python manage.py test` |

CI runs exactly these. Report what ran, what failed, and what could not be run;
never claim a check passed without running it.

## 5. Commits

- Write commit messages in **English**, always.
- Follow Conventional Commits: `<type>(<scope>): <summary>`, using the types
  already present in the history: `feat`, `fix`, `docs`, `refactor`, `style`,
  `chore`, `ci`, `build`. The scope is optional and names the part being
  changed (`frontend`, `backend`, `phl_client`).
- Keep it to a single line: imperative summary in lowercase, no trailing
  period, at most 72 characters. Do not add a body or footers.
- Examples:
  - `feat(frontend): add the catalog sort control`
  - `fix(backend): keep borrowed copies out of recommendations`
  - `docs: describe the catalog sync schedule`

## 6. Compatibility

This file serves OpenCode. `CLAUDE.md` files exist for Claude Code and are
pointers only; keep them in sync when the instruction layout changes.
