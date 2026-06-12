import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// Tests must never touch the real user state dir (agentbridge.log, auth-token,
// daemon.pid). Force every default StateDirResolver in this process into a
// throwaway directory; tests that need a specific dir still pass one explicitly.
process.env.AGENTBRIDGE_STATE_DIR = mkdtempSync(join(tmpdir(), "agentbridge-test-state-"));
