// Checks the size budgets from CLAUDE.md: each entry bundled and minified the
// way an app's bundler would, then gzipped. Exits non-zero when one is exceeded.
import { build } from "esbuild";
import { gzipSync } from "node:zlib";

const BUDGETS = [
  { entry: "dist/index.js", maxBytes: 4096 },
  { entry: "dist/client.js", maxBytes: 1024 },
  { entry: "dist/protect/index.js", maxBytes: 4096 },
];

let failed = false;
for (const { entry, maxBytes } of BUDGETS) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: "esm",
    write: false,
  });
  const bytes = gzipSync(result.outputFiles[0].contents, { level: 9 }).length;
  const ok = bytes <= maxBytes;
  failed ||= !ok;
  console.log(`${ok ? "ok  " : "FAIL"} ${entry}: ${bytes} B gzip (budget ${maxBytes} B)`);
}
process.exit(failed ? 1 : 0);
