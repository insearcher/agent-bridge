import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DaemonClient } from "../daemon-client";

/**
 * E2E tests: daemon diagnostics dashboard
 *
 * Spins up a real daemon on isolated ports and verifies the dashboard
 * routes: auth enforcement, the HTML page, /api/state, and /api/events.
 */

const TEST_CONTROL_PORT = 14512;
const TEST_APP_PORT = 14510;
const TEST_PROXY_PORT = 14511;
const TEST_STATE_DIR = `/tmp/agentbridge-e2e-dashboard-${TEST_CONTROL_PORT}`;
const TEST_AUTH_TOKEN_FILE = join(TEST_STATE_DIR, "auth-token");
const BASE_URL = `http://127.0.0.1:${TEST_CONTROL_PORT}`;
const WS_URL = `ws://127.0.0.1:${TEST_CONTROL_PORT}/ws`;
const DAEMON_PATH = fileURLToPath(new URL("../daemon.ts", import.meta.url));

let daemonProc: ChildProcess | null = null;

function launchDaemon(): ChildProcess {
  mkdirSync(TEST_STATE_DIR, { recursive: true });
  return spawn(process.execPath, ["run", DAEMON_PATH], {
    env: {
      ...process.env,
      AGENTBRIDGE_CONTROL_PORT: String(TEST_CONTROL_PORT),
      AGENTBRIDGE_STATE_DIR: TEST_STATE_DIR,
      CODEX_WS_PORT: String(TEST_APP_PORT),
      CODEX_PROXY_PORT: String(TEST_PROXY_PORT),
      AGENTBRIDGE_IDLE_SHUTDOWN_MS: "60000",
    },
    stdio: "pipe",
  });
}

async function waitForHealth(maxRetries = 40, delayMs = 250): Promise<boolean> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(`${BASE_URL}/healthz`);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}

function readAuthToken(): string {
  return readFileSync(TEST_AUTH_TOKEN_FILE, "utf-8").trim();
}

function killDaemon(): Promise<void> {
  return new Promise((resolve) => {
    if (!daemonProc || daemonProc.exitCode !== null) {
      resolve();
      return;
    }
    daemonProc.once("exit", () => resolve());
    daemonProc.kill("SIGTERM");
    setTimeout(() => {
      if (daemonProc && daemonProc.exitCode === null) {
        daemonProc.kill("SIGKILL");
      }
    }, 3000);
  });
}

describe("E2E: daemon dashboard", () => {
  beforeAll(async () => {
    rmSync(TEST_STATE_DIR, { recursive: true, force: true });
    daemonProc = launchDaemon();
    const healthy = await waitForHealth();
    expect(healthy).toBe(true);
  });

  afterAll(async () => {
    await killDaemon();
    rmSync(TEST_STATE_DIR, { recursive: true, force: true });
  });

  test("dashboard routes reject requests without a valid token", async () => {
    for (const path of ["/", "/api/state", "/api/events"]) {
      const res = await fetch(`${BASE_URL}${path}`);
      expect(res.status).toBe(401);

      const bad = await fetch(`${BASE_URL}${path}?token=wrong`);
      expect(bad.status).toBe(401);
    }
  });

  test("GET / serves the dashboard HTML with a valid token", async () => {
    const token = readAuthToken();
    const res = await fetch(`${BASE_URL}/?token=${token}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const body = await res.text();
    expect(body).toContain("AgentBridge");
    expect(body).toContain("/api/state");
  });

  test("GET /api/state reports daemon state and attached frontend", async () => {
    const token = readAuthToken();

    const before = await (await fetch(`${BASE_URL}/api/state?token=${token}`)).json();
    expect(before.status.pid).toBeGreaterThan(0);
    expect(before.uptimeMs).toBeGreaterThanOrEqual(0);
    expect(before.claude.attached).toBe(false);
    expect(typeof before.totals.claude_to_codex).toBe("number");

    const client = new DaemonClient(WS_URL, token);
    try {
      await client.connect();
      const attached = await client.attachClaudeAndWaitForStatus(3000);
      expect(attached).toBe(true);

      const after = await (await fetch(`${BASE_URL}/api/state?token=${token}`)).json();
      expect(after.claude.attached).toBe(true);
      expect(after.claude.clientId).toBeGreaterThan(0);
    } finally {
      await client.disconnect();
    }
  });

  test("GET /api/events returns events and honors since=", async () => {
    const token = readAuthToken();

    const all = await (await fetch(`${BASE_URL}/api/events?token=${token}`)).json();
    expect(all.lastSeq).toBeGreaterThan(0);
    expect(all.events.length).toBeGreaterThan(0);
    // The attach in the previous test must have produced a connect event.
    const kinds = all.events.map((e: any) => e.kind);
    expect(kinds).toContain("connect");

    const newer = await (
      await fetch(`${BASE_URL}/api/events?since=${all.lastSeq}&token=${token}`)
    ).json();
    expect(newer.events.length).toBe(0);
  });
});
