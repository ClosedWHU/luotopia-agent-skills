# Luotopia Agent Skills

Release: `0.1.0-alpha.5`, aligned with the Luotopia CLI and Agent adapter release line.

Public, user-facing skills for agents connected to Luotopia read-only tools.

This repository intentionally contains only usage guidance. Luotopia development
rules, private component architecture, and internal audit material remain in the
private `ClosedWHU/Luotopia-Skills` repository.

## Included skill

- `skills/luotopia-campus/SKILL.md`: clinic hours, campus unread count and dining search.

The skill does not grant permissions, read credentials, or implement network
access. Install the corresponding MCP/DSH tools separately.
