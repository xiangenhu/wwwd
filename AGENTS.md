# WWWD repository guidance

WWWD is a React portal served by Express. The portal source lives in `frontend/`, the API entry point is `server.js`, and backend modules live in `src/`.

Use `npm run dev` for local development and `npm run build` to bundle the frontend. Run `npm run lint`, `npm run format:check`, and `npm test` as applicable. The frontend bundle lives in the generated `public/assets/` directory.

## Public pages and local checks

Express serves `public/` at `/`, including nested HTML pages. `public/index.html` loads `/assets/app.js`, which esbuild generates from `frontend/main.jsx`. Standalone HTML belongs directly under `public/` and can be checked without rebuilding the React portal. Exercise interactive pages through Express so the check includes the response's Content Security Policy.

For static-page checks, `CORPUS_DEFER_LOAD=1 npm start` postpones corpus loading until a deliberation request. The server still requires `ACTOR_SALT`, initializes the selected LLM provider without making a paid startup or health-probe call. The showcase test starts Express with a local test salt, a loopback provider endpoint and a dummy key. It checks the exact inline script hash in each showcase response policy. When you edit either inline locale/player script, update the matching SHA-256 digest in `server.js`. To verify the React portal, build its bundle first.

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

## Standalone product showcase

Express serves `public/` before actor authentication. Both showcase pages have inline locale/player scripts whose exact hashes are pinned in `server.js`. Keep broader application framing and script protections intact.

The showcase sources are `public/factsheet.html` and `public/teasers/about.html`. Keep them self-contained with inline CSS/JavaScript and SVG. Their translation catalogs use SHA-256 of the English source string as a stable ID, carry complete English, Simplified Chinese and Traditional Chinese text, and accept URL fragments such as `#en`, `#zh-CN`, `#zh-TW` and `#lang=zh-TW`. No locale preference is persisted. Keep the teaser’s scene durations at exactly 120 seconds and preserve pause/seek/replay, keyboard access and reduced-motion behavior. Only these public pages may permit arbitrary third-party framing; preserve protection on authenticated routes. Check inline JavaScript syntax, locale switching, controls, mobile overflow and cross-origin iframe behavior after edits.

Product claims must be checked in the current source, especially `src/prompts.js`, `src/scenario.js`, `server.js`. Describe implemented mechanisms and current integration limits without claiming measured efficacy or adoption.
