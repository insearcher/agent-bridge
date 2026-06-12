import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import type { StateDirResolver } from "./state-dir";

export const AGENTBRIDGE_AUTH_TOKEN_ENV = "AGENTBRIDGE_AUTH_TOKEN";

const TOKEN_BYTE_LENGTH = 32;
const TOKEN_HEX_LENGTH = TOKEN_BYTE_LENGTH * 2;

export function ensureAuthToken(stateDir: StateDirResolver): string {
  const existing = readAuthToken(stateDir);
  if (existing) return existing;

  stateDir.ensure();
  const token = randomBytes(TOKEN_BYTE_LENGTH).toString("hex");
  try {
    // "wx" makes creation atomic: if two processes race here, exactly one
    // write wins and the loser re-reads the winner's token below.
    writeFileSync(stateDir.authTokenFile, `${token}\n`, { encoding: "utf-8", mode: 0o600, flag: "wx" });
  } catch (err: any) {
    if (err?.code === "EEXIST") {
      const winner = readAuthToken(stateDir);
      if (winner) return winner;
    }
    // Stale/corrupt file (failed plausibility check) — overwrite it.
    writeFileSync(stateDir.authTokenFile, `${token}\n`, { encoding: "utf-8", mode: 0o600 });
  }
  try {
    chmodSync(stateDir.authTokenFile, 0o600);
  } catch {
    /* best-effort on filesystems that ignore POSIX modes */
  }
  return token;
}

export function readAuthToken(stateDir: StateDirResolver): string | null {
  try {
    if (!existsSync(stateDir.authTokenFile)) return null;
    const token = readFileSync(stateDir.authTokenFile, "utf-8").trim();
    if (!isPlausibleToken(token)) return null;
    return token;
  } catch {
    return null;
  }
}

export function tokenMatches(actual: string | null | undefined, expected: string): boolean {
  if (!actual || !expected) return false;
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(actualBuffer, expectedBuffer);
}

export function authTokenFromRequest(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (header) {
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
  }

  try {
    return new URL(req.url).searchParams.get("token");
  } catch {
    return null;
  }
}

export function requestHasValidAuthToken(req: Request, expectedToken: string): boolean {
  return tokenMatches(authTokenFromRequest(req), expectedToken);
}

export function withAuthTokenQuery(url: string, token: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("token", token);
  return parsed.toString();
}

function isPlausibleToken(token: string): boolean {
  return /^[a-f0-9]+$/i.test(token) && token.length === TOKEN_HEX_LENGTH;
}
