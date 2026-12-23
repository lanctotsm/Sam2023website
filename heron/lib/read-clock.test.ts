import { describe, expect, it } from "vitest";
import { READ_IDLE_MS, createReadClock } from "./read-clock";

describe("createReadClock", () => {
  it("adds visible time and keeps the part-second remainder", () => {
    const clock = createReadClock(0);
    clock.tick(1000, true);
    clock.tick(2500, true);
    expect(clock.take()).toBe(2);
    clock.tick(3000, true);
    expect(clock.take()).toBe(1);
    expect(clock.take()).toBe(0);
  });

  it("does not count hidden time", () => {
    const clock = createReadClock(0);
    clock.tick(1000, true);
    clock.tick(2000, false);
    clock.tick(3000, false);
    clock.tick(4000, true);
    expect(clock.take()).toBe(2);
  });

  it("stops after a minute without activity and resumes on input", () => {
    const clock = createReadClock(0);
    let now = 0;
    for (let i = 0; i < 300; i += 1) {
      now += 1000;
      clock.tick(now, true);
    }
    expect(clock.take()).toBe(READ_IDLE_MS / 1000);

    clock.activity(now);
    clock.tick(now + 1000, true);
    expect(clock.take()).toBe(1);
  });

  it("does not count the gap when the device sleeps", () => {
    const clock = createReadClock(0);
    clock.activity(3_600_000);
    clock.tick(3_600_000, true);
    expect(clock.take()).toBe(2);
  });
});
