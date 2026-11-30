# Env Loading

Node and TypeScript monorepos that use pnpm load environment variables with **`dotenv-cli`**, injected through package scripts, from one workspace-root `.env.local` file.

Do not use framework-specific programmatic loaders (e.g. Next.js `@next/env` `loadEnvConfig()`) or custom raw `dotenv` utility wrappers.

## Why?

- **Framework agnostic**: works identically for Next.js, Express, Hardhat, React Native, etc.
- **Bulletproof execution**: variables populate before Node.js runs, which avoids middleware and singleton bugs.
- **Zero utils**: no custom env wrapper to maintain.
- **Cloud safe**: Vercel and CI variables override local ones naturally, and a missing local file is ignored so the command still runs. Verified on `dotenv-cli` v9, v10 and v11.

## Implementation

1. **Install at the workspace root.**

   ```bash
   pnpm add -wD dotenv-cli
   ```

2. **Keep one file per monorepo.** One `.env.local` and one `.env.example` at the repository root. Ensure `.env` and `.env.local` are gitignored. Delete all per-app `.env` files.

3. **Wrap the app scripts.** Prefix each execution script with `-e` pointing at the root file:

   ```json
   "scripts": {
     "dev": "dotenv -e ../../.env.local -- next dev --port 3000",
     "build": "dotenv -e ../../.env.local -- next build",
     "start": "dotenv -e ../../.env.local -- next start --port 3000"
   }
   ```

   The same pattern applies to non-Next.js apps:

   ```json
   "dev": "dotenv -e ../../.env.local -- npx hardhat node"
   ```

   The `--` passes the rest of the line to the wrapped command.

4. **Count the app depth.** `-e` resolves relative to the directory holding the `package.json`, so `../../` only fits an app two levels below the root, such as `apps/web`. An app one level below needs `../`. Check the path resolves from that directory before you commit the script.
