import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = resolve(__dirname, "../scripts/lint-complexity.mjs");
const config = pathToFileURL(resolve(__dirname, "../eslint.config.mjs")).href;
const deps = resolve(__dirname, "../node_modules");

function switchSource(cases: number) {
  const branches = Array.from({ length: cases }, (_, n) => `case ${n}: return ${n};`);
  return `export function example(value: number) {
    switch (value) {
      ${branches.join("\n")}
      default: return -1;
    }
  }\n`;
}

describe("changed-file complexity lint", () => {
  let repo: string;

  function git(...args: string[]) {
    return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  }

  function write(file: string, content: string) {
    const target = join(repo, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  function check(base: string, cwd = join(repo, "heron")) {
    // Next's Babel parser resolves its preset from the linted project's cwd.
    const nodeModules = join(cwd, "node_modules");
    if (!existsSync(nodeModules)) symlinkSync(deps, nodeModules, "junction");
    return spawnSync(process.execPath, [script, base], { cwd, encoding: "utf8" });
  }

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "heron-complexity-"));
    git("init", "-q", "-b", "base");
    git("config", "user.name", "Complexity Test");
    git("config", "user.email", "complexity@example.test");
    write("heron/eslint.config.mjs", `export { default } from ${JSON.stringify(config)};`);
    write("heron/unchanged.ts", switchSource(16));
    write("heron/deleted.ts", switchSource(16));
    git("add", ".");
    git("commit", "-qm", "Base");
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  it("accepts complexity 14 and excludes tests, generated files, and deletions", () => {
    write("heron/app/api/[id]/route.ts", switchSource(13));
    write("heron/app/ui.tsx", "export const View = () => <div />;\n");
    write("heron/app/ui.jsx", "export const View = () => <div />;\n");
    write("heron/script.js", "export const run = () => 1;\n");
    write("heron/script.mjs", "export const run = () => 1;\n");
    write("heron/script.cjs", "module.exports = () => 1;\n");
    write("heron/app/esm.mts", switchSource(13));
    write("heron/app/common.cts", switchSource(13));
    write("heron/app/service.test.ts", switchSource(16));
    write("heron/app/service.spec.tsx", switchSource(16));
    write("heron/script.test.mjs", "This should not parse.\n");
    write("heron/script.spec.cjs", "This should not parse.\n");
    write("heron/app/esm.spec.mts", switchSource(16));
    write("heron/app/common.test.cts", switchSource(16));
    write("heron/tests/helpers.ts", switchSource(16));
    write("heron/next-env.d.ts", switchSource(16));
    write("outside-heron.ts", switchSource(16));
    git("rm", "heron/deleted.ts");
    git("add", ".");

    const result = check("HEAD");
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("checked 8 changed production files (max 14)");
  });

  it("rejects classic complexity 15 in the literal destination of a rename", () => {
    write("heron/renamed.spec.ts", `/* eslint-disable complexity */\n${switchSource(14)}`);
    git("add", ".");
    git("commit", "-qm", "Add a spec");
    const name = process.platform === "win32" ? "-route with space.ts" : "-route with space\nand tab\t.ts";
    const destination = `heron/app/api/[id]/${name}`;
    mkdirSync(join(repo, dirname(destination)), { recursive: true });
    git("mv", "heron/renamed.spec.ts", destination);

    const result = check("HEAD");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("checked 1 changed production file (max 14)");
    expect(result.stderr).toContain(name);
    expect(result.stderr).toContain("has a complexity of 15. Maximum allowed is 14");
  });

  it("uses the first parent of a depth-two PR merge checkout", () => {
    git("checkout", "-qb", "feature");
    write("heron/new.ts", switchSource(13));
    git("add", ".");
    git("commit", "-qm", "Feature");
    git("checkout", "-q", "base");
    write("heron/new-base-debt.ts", switchSource(16));
    git("add", ".");
    git("commit", "-qm", "Advance base");
    git("merge", "--no-ff", "-qm", "PR merge", "feature");
    const checkout = join(repo, "shallow-checkout");
    git("clone", "-q", "--depth=2", pathToFileURL(repo).href, checkout);

    const result = check("HEAD^1", join(checkout, "heron"));
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("checked 1 changed production file (max 14)");
  });

  it("fails when a changed production file cannot be parsed", () => {
    write("heron/app/api/[id]/malformed.ts", "export const invalid: = true;");
    git("add", ".");

    const result = check("HEAD");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("[id]");
    expect(result.stderr).toContain("Parsing error");
  });

  it("succeeds with no eligible changes and fails for an invalid base", () => {
    write("heron/notes.md", "# Notes");
    git("add", ".");

    const empty = check("HEAD");
    expect(empty.status).toBe(0);
    expect(empty.stdout).toContain("no changed production JS/TS files");
    expect(empty.stderr).toBe("");

    const invalid = check("not-a-base");
    expect(invalid.status).toBe(1);
    expect(invalid.stderr).toContain("Complexity check failed");
    expect(invalid.stderr).toContain("not-a-base");
  });
});
