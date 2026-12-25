import { resolve } from "node:path";
import { build } from "esbuild";

const workspaceRoot = resolve(import.meta.dirname, "..");

await build({
  absWorkingDir: workspaceRoot,
  entryPoints: {
    "apps/api/dist/server": "apps/api/src/server.ts",
    "apps/api/dist/job": "apps/api/src/jobs/run.ts",
    "apps/api/dist/cli": "apps/api/src/cli.ts",
    "packages/db/dist/migrate-cli": "packages/db/src/migrate-cli.ts",
  },
  outdir: workspaceRoot,
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  // Bundle workspace contracts, but keep npm dependencies (including native addons) intact.
  packages: "external",
  alias: {
    "@courtyard/contracts": resolve(workspaceRoot, "packages/contracts/src/index.ts"),
  },
});
