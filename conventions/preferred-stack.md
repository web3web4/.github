# Preferred Stack

All projects use `pnpm` as the package manager, and the default tech stack below unless the project states a reason to deviate:

- **Framework**: Next.js (App Router) with Tailwind CSS
- **Monorepo**: pnpm workspaces + Turborepo
- **Backend & Auth**: Supabase
- **Smart Contracts** (when needed): Hardhat
- **Deployment**: Vercel
- **Testing**: Vitest
- **Linting**: ESLint (shared config)
- **Validation**: Zod

Deviate only when the project has a specific reason to.

## Why?

One default stack lets agents and people move between repositories without relearning the tools. Writing the reason for each deviation down keeps the deviation honest, so the next reader can judge it instead of guessing.

## Implementation

1. Start the project with `pnpm`.
2. In `agents-instructions/architecture-reference.md` under `## Tech Stack`, list what this project actually uses.
3. Where the project deviates from the list above, add the reason on the same line. Format: `**Topic**: Choice, because <reason>.`
