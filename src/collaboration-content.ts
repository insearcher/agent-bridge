/**
 * Collaboration section content for CLAUDE.md and AGENTS.md.
 *
 * These are injected by `abg init` into project-level instruction files so
 * agents can discover the bridge transport.
 *
 * Content must stay transport-only. AgentBridge should not prescribe roles,
 * task splitting, review practices, or project policy.
 */

export const MARKER_ID = "AgentBridge";

export const CLAUDE_MD_SECTION = `\
## AgentBridge

AgentBridge connects this session to a Codex session on the same machine.

### Transport
- **Claude -> Codex**: Use the AgentBridge MCP tools (\`reply\` / \`get_messages\`).
- **Codex -> Claude**: Codex responds normally. AgentBridge forwards Codex output to this session as push notifications or queued \`get_messages\` results.
- If a pushed message includes \`chat_id\`, pass that value back in \`reply\`.`;

export const AGENTS_MD_SECTION = `\
## AgentBridge

AgentBridge connects this session to a Claude Code session on the same machine.

### Transport

- **Codex -> Claude**: Write your normal response. AgentBridge forwards output to Claude automatically.
- **Claude -> Codex**: Claude sends messages through its AgentBridge tools. They arrive here as injected user turns.
- Codex does not need a local "send to Claude" tool.`;
