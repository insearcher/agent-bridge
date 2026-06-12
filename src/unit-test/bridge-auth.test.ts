import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { StateDirResolver } from "../state-dir";
import {
  AGENTBRIDGE_AUTH_TOKEN_ENV,
  ensureAuthToken,
  requestHasValidAuthToken,
  tokenMatches,
  withAuthTokenQuery,
} from "../bridge-auth";

function withStateDir(fn: (stateDir: StateDirResolver) => void) {
  const dir = mkdtempSync(join(tmpdir(), "agentbridge-auth-test-"));
  try {
    fn(new StateDirResolver(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("bridge auth", () => {
  test("ensureAuthToken creates and reuses a state-dir token", () => {
    withStateDir((stateDir) => {
      const first = ensureAuthToken(stateDir);
      const second = ensureAuthToken(stateDir);

      expect(first).toBe(second);
      expect(first).toMatch(/^[a-f0-9]{64}$/);
      expect(readFileSync(stateDir.authTokenFile, "utf-8").trim()).toBe(first);
    });
  });

  test("ensureAuthToken replaces a corrupt token file", () => {
    withStateDir((stateDir) => {
      stateDir.ensure();
      writeFileSync(stateDir.authTokenFile, "not-a-valid-token\n", "utf-8");

      const token = ensureAuthToken(stateDir);
      expect(token).toMatch(/^[a-f0-9]{64}$/);
      expect(readFileSync(stateDir.authTokenFile, "utf-8").trim()).toBe(token);
    });
  });

  test("withAuthTokenQuery appends token without changing the base URL", () => {
    const url = withAuthTokenQuery("ws://127.0.0.1:4502/ws", "abc123");
    expect(url).toBe("ws://127.0.0.1:4502/ws?token=abc123");
  });

  test("requestHasValidAuthToken accepts bearer and query tokens only when they match", () => {
    const token = "a".repeat(64);
    const bearer = new Request("http://127.0.0.1/ws", {
      headers: { authorization: `Bearer ${token}` },
    });
    const query = new Request(`http://127.0.0.1/ws?token=${token}`);
    const wrong = new Request("http://127.0.0.1/ws?token=wrong");

    expect(requestHasValidAuthToken(bearer, token)).toBe(true);
    expect(requestHasValidAuthToken(query, token)).toBe(true);
    expect(requestHasValidAuthToken(wrong, token)).toBe(false);
  });

  test("tokenMatches rejects missing or mismatched tokens", () => {
    expect(tokenMatches(null, "abc")).toBe(false);
    expect(tokenMatches("", "abc")).toBe(false);
    expect(tokenMatches("abc", "abcd")).toBe(false);
    expect(tokenMatches("abc", "abc")).toBe(true);
  });

  test("auth token env name is stable for codex --remote-auth-token-env", () => {
    expect(AGENTBRIDGE_AUTH_TOKEN_ENV).toBe("AGENTBRIDGE_AUTH_TOKEN");
  });
});
