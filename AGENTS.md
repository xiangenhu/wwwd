# WWWD repository guidance

WWWD is a React portal served by Express. Browser code lives in `frontend/`, the API entry point is `server.js`, and backend modules live in `src/`.

Use `npm run dev` for local development and `npm run build` to bundle the frontend. Run `npm run lint`, `npm run format:check`, and `npm test` as applicable. The frontend bundle lives in the generated `public/assets/` directory.

## Codex team agents

When the user requests one of these workflows, pass the target and scope to the named agent in `.codex/agents/`. If the current client lacks custom agents, use the corresponding file's instructions in the current session. Keep any parallel work within the session's limits.

| Agent              | Workflow                                                     |
| ------------------ | ------------------------------------------------------------ |
| `team-bugfix`      | Triage a bug backlog or investigate and fix a specific issue |
| `team-feature`     | Plan, implement, and verify a scoped feature                 |
| `team-i18n`        | Audit or update localization and script switching            |
| `team-performance` | Measure, diagnose, and validate performance changes          |
| `team-review`      | Review a branch diff, file, or feature                       |
| `team-security`    | Review security controls and dependency advisories           |

For example, ask Codex “Use team-review to review my current diff.”
