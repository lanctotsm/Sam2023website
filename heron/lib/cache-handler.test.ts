import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nodeFs } from "next/dist/server/lib/node-fs-methods";

type Handler = {
  get(key: string, ctx: object): Promise<{ value: { data: { body: string } } } | null>;
  set(key: string, data: object, ctx: object): Promise<void>;
};

let dir = "";

/** A new copy of the module stands in for a new server process. */
async function startProcess(): Promise<Handler> {
  vi.resetModules();
  const { default: CacheHandler } = await import("./cache-handler.js");
  return new CacheHandler({ fs: nodeFs, flushToDisk: true, serverDistDir: path.join(dir, "server"), revalidatedTags: [] });
}

const read = (handler: Handler, tags: string[]) => handler.get("key", { kind: "FETCH", tags });

async function write(handler: Handler, body: string, tags: string[]) {
  const data = { kind: "FETCH", data: { headers: {}, body, status: 200, url: "" }, revalidate: 900, tags };
  await handler.set("key", data, { fetchCache: true, tags });
}

const wait = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "heron-cache-handler-"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("cache handler", () => {
  it("returns settings cached by the running process", async () => {
    const handler = await startProcess();
    await write(handler, "current", ["settings"]);
    expect((await read(handler, ["settings"]))?.value.data.body).toBe("current");
  });

  it("ignores settings cached before a restart, then caches again", async () => {
    await write(await startProcess(), "old", ["settings"]);
    await wait();
    const restarted = await startProcess();
    expect(await read(restarted, ["settings"])).toBeNull();
    await write(restarted, "new", ["settings"]);
    expect((await read(restarted, ["settings"]))?.value.data.body).toBe("new");
  });

  it("keeps other entries across a restart", async () => {
    await write(await startProcess(), "kept", ["other"]);
    await wait();
    expect((await read(await startProcess(), ["other"]))?.value.data.body).toBe("kept");
  });

  it("shares settings between build processes", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await write(await startProcess(), "build", ["settings"]);
    await wait();
    expect((await read(await startProcess(), ["settings"]))?.value.data.body).toBe("build");
  });
});
