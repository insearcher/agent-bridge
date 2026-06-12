import { describe, expect, test } from "bun:test";
import { ClaudeAdapter, CLAUDE_INSTRUCTIONS } from "../claude-adapter";
import { REPLY_REQUIRED_INSTRUCTION } from "../message-filter";
import { CLAUDE_MD_SECTION, AGENTS_MD_SECTION } from "../collaboration-content";

describe("bridge-only guidance", () => {
  test("claude instructions are limited to transport mechanics", () => {
    expect(CLAUDE_INSTRUCTIONS).toContain("Message delivery");
    expect(CLAUDE_INSTRUCTIONS).toContain("reply tool");
    expect(CLAUDE_INSTRUCTIONS).toContain("get_messages");
    expect(CLAUDE_INSTRUCTIONS).not.toContain("Reviewer, Planner");
    expect(CLAUDE_INSTRUCTIONS).not.toContain("Implementer, Executor");
    expect(CLAUDE_INSTRUCTIONS).not.toContain("Independent Analysis");
    expect(CLAUDE_INSTRUCTIONS).not.toContain("Architect -> Builder");
    expect(CLAUDE_INSTRUCTIONS).not.toContain("Hypothesis -> Experiment");
    expect(CLAUDE_INSTRUCTIONS).not.toContain("My independent view is:");
  });

  test("reply-required hint does not impose marker, role, or git policy", () => {
    expect(REPLY_REQUIRED_INSTRUCTION).toContain("AgentBridge");
    expect(REPLY_REQUIRED_INSTRUCTION).not.toContain("[IMPORTANT]");
    expect(REPLY_REQUIRED_INSTRUCTION).not.toContain("Git Operations");
    expect(REPLY_REQUIRED_INSTRUCTION).not.toContain("MUST NOT");
    expect(REPLY_REQUIRED_INSTRUCTION).not.toContain("Implementer");
  });

  test("init sections describe transport only", () => {
    const sections = `${CLAUDE_MD_SECTION}\n${AGENTS_MD_SECTION}`;
    expect(sections).toContain("Transport");
    expect(sections).not.toContain("proactively propose");
    expect(sections).not.toContain("Capability comparison");
    expect(sections).not.toContain("cross-review");
  });

  test("CLAUDE_INSTRUCTIONS is wired into MCP Server", () => {
    const adapter = new ClaudeAdapter() as any;
    // Verify the exported constant is actually passed to the Server constructor
    const serverInstructions = adapter.server._instructions;
    expect(serverInstructions).toBe(CLAUDE_INSTRUCTIONS);
  });
});
