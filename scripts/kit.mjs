/** Builds packages/yeti-leash into public/yeti-leash.tgz, so people can install it from the site. */
import { execFileSync } from "node:child_process";
import { chmodSync, renameSync, rmSync } from "node:fs";
import { build } from "esbuild";

const dir = "packages/yeti-leash";
rmSync(`${dir}/dist`, { recursive: true, force: true });
const base = { bundle: true, format: "esm", platform: "node", target: "node20", logLevel: "warning" };
await Promise.all([
  build({ ...base, entryPoints: [`${dir}/src/index.ts`], outfile: `${dir}/dist/index.js`, platform: "neutral", external: ["@mysten/sui/*"] }),
  // Everything is inside, so an AI app starts it without installing anything else.
  build({ ...base, entryPoints: [`${dir}/src/mcp.ts`], outfile: `${dir}/dist/mcp.js`, minify: true, banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } }),
]);
chmodSync(`${dir}/dist/mcp.js`, 0o755);
execFileSync("pnpm", ["exec", "tsc", "-p", `${dir}/tsconfig.json`], { stdio: "inherit" });
const name = execFileSync("npm", ["pack", "--silent"], { cwd: dir, encoding: "utf8" }).trim().split("\n").pop();
renameSync(`${dir}/${name}`, "public/yeti-leash.tgz");
console.log("public/yeti-leash.tgz");
