---
description: Create or update the AgentBridge project config files in the current workspace
allowed-tools: Read,Write,Edit,MultiEdit,LS
---

Bootstrap or update AgentBridge's project-local configuration in this workspace.

Follow these rules:

1. Work only inside `.agentbridge/`.
2. Do not install plugins or modify `.claude/settings.json` here. Plugin setup belongs to terminal workflows: `agentbridge init` attempts best-effort plugin installation, and `agentbridge dev` handles local marketplace registration/sync.
3. Preserve user edits when the files already exist. Update only the fields the user asked to change.
4. Keep `.agentbridge/config.json` valid JSON.
5. Do not create role, workflow, marker-policy, or collaboration playbook files. AgentBridge is only a transport bridge.

If `.agentbridge/config.json` is missing, create it with this default template:

```json
{
  "version": "1.0",
  "codex": {
    "appPort": 4500,
    "proxyPort": 4501
  },
  "turnCoordination": {
    "attentionWindowSeconds": 15
  },
  "idleShutdownSeconds": 30
}
```

When you finish, briefly summarize what changed and point the user to `.agentbridge/config.json`.
