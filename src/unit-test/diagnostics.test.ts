import { describe, expect, test } from "bun:test";
import { DiagnosticsLog } from "../diagnostics";

describe("DiagnosticsLog", () => {
  test("assigns increasing seq and records previews with size", () => {
    const log = new DiagnosticsLog();
    const a = log.add("claude_to_codex", "Claude → Codex", "hello codex");
    const b = log.add("codex_to_claude", "Codex → Claude", "hi claude");

    expect(b.seq).toBe(a.seq + 1);
    expect(a.preview).toBe("hello codex");
    expect(a.size).toBe(11);
    expect(log.lastSeq).toBe(b.seq);
  });

  test("truncates long previews but keeps full size", () => {
    const log = new DiagnosticsLog();
    const content = "x".repeat(500);
    const e = log.add("codex_to_claude", "long", content);

    expect(e.size).toBe(500);
    expect(e.preview!.length).toBeLessThan(500);
    expect(e.preview!.endsWith("…")).toBe(true);
  });

  test("ring buffer drops oldest events beyond capacity", () => {
    const log = new DiagnosticsLog(3);
    for (let i = 1; i <= 5; i++) log.add("info", `event ${i}`);

    const events = log.list();
    expect(events).toHaveLength(3);
    expect(events[0].detail).toBe("event 3");
    expect(events[2].detail).toBe("event 5");
    expect(log.lastSeq).toBe(5);
  });

  test("list(since) returns only newer events", () => {
    const log = new DiagnosticsLog();
    log.add("info", "one");
    const second = log.add("info", "two");
    log.add("info", "three");

    const newer = log.list(second.seq);
    expect(newer).toHaveLength(1);
    expect(newer[0].detail).toBe("three");
    expect(log.list(0)).toHaveLength(3);
  });

  test("totals count lifetime events per kind, unaffected by eviction", () => {
    const log = new DiagnosticsLog(2);
    log.add("info", "a");
    log.add("info", "b");
    log.add("info", "c");
    log.add("reject", "r");

    const totals = log.totals();
    expect(totals.info).toBe(3);
    expect(totals.reject).toBe(1);
    expect(totals.claude_to_codex).toBe(0);
  });
});
