/**
 * `agentbridge dashboard` — open the daemon diagnostics dashboard.
 *
 * The dashboard is served by the daemon on the control port and requires
 * the per-state-dir auth token; this command resolves both and opens the
 * tokenized URL in the default browser.
 */

import { spawn } from "node:child_process";
import { platform } from "node:os";
import { StateDirResolver } from "../state-dir";
import { ensureAuthToken } from "../bridge-auth";

export async function runDashboard() {
  const stateDir = new StateDirResolver();
  const token = ensureAuthToken(stateDir);
  const controlPort = parseInt(process.env.AGENTBRIDGE_CONTROL_PORT ?? "4502", 10);
  const url = `http://127.0.0.1:${controlPort}/?token=${token}`;

  let daemonUp = false;
  try {
    const res = await fetch(`http://127.0.0.1:${controlPort}/healthz`, {
      signal: AbortSignal.timeout(2000),
    });
    daemonUp = res.ok;
  } catch {
    daemonUp = false;
  }

  if (!daemonUp) {
    console.error("AgentBridge daemon is not responding on port " + controlPort + ".");
    console.error("Start a Claude Code session with the AgentBridge plugin (or run `agentbridge codex`) first.");
  }

  console.log(`AgentBridge dashboard: ${url}`);

  const opener = platform() === "darwin" ? "open" : "xdg-open";
  try {
    spawn(opener, [url], { stdio: "ignore", detached: true }).unref();
  } catch {
    // Printing the URL above is enough when no opener is available.
  }
}
