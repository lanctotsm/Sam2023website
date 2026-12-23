import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { ESLint } from "eslint";

const sourceExtensions = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts"]);
const testDirectories = new Set(["__tests__", "test", "tests", "tests-e2e"]);
const max = 14;

function isProductionSource(file) {
  const parts = file.split("/");
  const name = parts.pop();
  const extension = extname(name);
  if (!sourceExtensions.has(extension) || name === "next-env.d.ts") return false;

  const stem = name.slice(0, -extension.length);
  return !stem.endsWith(".test") &&
    !stem.endsWith(".spec") &&
    !parts.some((part) => testDirectories.has(part));
}

function changedFiles(base) {
  const mergeBase = execFileSync("git", ["merge-base", "--", base, "HEAD"], {
    encoding: "utf8",
  }).trim();
  // Compare the working tree for local use; CI runs on a clean PR merge checkout.
  // --name-only shows the destination of a rename, and the filter omits deletions.
  const diff = execFileSync("git", [
    "diff", "--relative", "--name-only", "-z", "--diff-filter=ACMRT",
    "--find-renames", mergeBase, "--", ".",
  ]);
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
    .decode(diff)
    .split("\0")
    .filter(isProductionSource);
}

async function main() {
  const [base] = process.argv.slice(2);
  if (!base || process.argv.length !== 3) {
    throw new Error("Usage: npm run lint:complexity -- <base-ref-or-sha>");
  }

  const files = changedFiles(base);
  if (files.length === 0) {
    console.log("Complexity: no changed production JS/TS files.");
    return;
  }

  // Reuse the project's JS/JSX/TS/TSX parsers, but run only the complexity rule.
  const eslint = new ESLint({
    allowInlineConfig: false,
    ignore: false,
    overrideConfig: { rules: { complexity: ["error", { max, variant: "classic" }] } },
    ruleFilter: ({ ruleId }) => ruleId === "complexity",
  });
  const results = [];
  for (const file of files) {
    const filePath = resolve(file);
    // lintText takes an exact filename, including Next.js segments like [id].
    results.push(...await eslint.lintText(await readFile(filePath, "utf8"), { filePath }));
  }

  const fileLabel = files.length === 1 ? "file" : "files";
  console.log(`Complexity: checked ${files.length} changed production ${fileLabel} (max ${max}).`);
  if (results.some(({ errorCount, warningCount }) => errorCount || warningCount)) {
    const formatter = await eslint.loadFormatter("stylish");
    console.error(await formatter.format(results));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`Complexity check failed: ${error.message}`);
  process.exitCode = 1;
});
