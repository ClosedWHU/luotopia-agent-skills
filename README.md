# Luotopia Agent Skills

Release: `0.1.0-alpha.5`, aligned with the Luotopia CLI and Agent adapter release line.

Public, user-facing skills for agents connected to Luotopia read-only tools.

This repository contains installable skills and their supporting scripts. Luotopia development rules, private component architecture, and internal audit material remain in the private `ClosedWHU/Luotopia-Skills` repository.

## Included skills

- [`skills/luotopia-campus/SKILL.md`](skills/luotopia-campus/SKILL.md) for clinic hours, campus unread count and dining search.
- [`skills/whu-course-planner/SKILL.md`](skills/whu-course-planner/SKILL.md) for read-only Wuhan University undergraduate course planning and interactive local timetables.

The skills do not grant permissions, read credentials, or implement network access. Install the corresponding MCP, DSH or Luotopia CLI tools separately.

## Install

Clone this repository into the host's skills directory. Each directory under `skills/` is an independent skill. For example, Codex users can install the course planner with:

```sh
git clone https://github.com/ClosedWHU/luotopia-agent-skills.git ~/.agents/skills/luotopia-agent-skills
ln -s ~/.agents/skills/luotopia-agent-skills/skills/whu-course-planner ~/.agents/skills/whu-course-planner
```

See the skill-specific README for the course planner's offline demo, CLI commands and data-handling boundaries.

The repository is MIT licensed.
