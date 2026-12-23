# Sunset for Jira

**Give temporary decisions an end.**

Every team has a "temporary" workaround that quietly became permanent. Sunset is an Atlassian Forge app that records why a Jira workaround exists, watches the issue that would make it unnecessary, and asks a human to decide when it is time to remove it.

[![Try the interactive sample](https://img.shields.io/badge/Try%20it-interactive%20sample-1f2a26?style=for-the-badge)](https://pashaborj1993-byte.github.io/sunset-for-jira/)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![Atlassian Forge](https://img.shields.io/badge/Atlassian%20Forge-0052CC?logo=atlassian&logoColor=white)
![Rovo agent](https://img.shields.io/badge/Rovo-agent%20%2B%20MCP-0052CC)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

![Sunset showing a watched workaround, its reason, and the prerequisite it waits on](docs/screenshots/overview.png)

## Why it exists

A workaround is created for a good reason ("keep the legacy checkout until the SDK fix ships"). Months later, nobody remembers the reason, the fix has shipped, and the workaround is still there. Sunset keeps three things together:

1. **Then:** the reason the workaround was needed, written when it was added.
2. **Now:** live evidence from Jira, such as whether the prerequisite issue has reached its target status.
3. **Next:** a clear decision for a person to make: extend the review, create a retirement task, or record that it was retired.

Sunset never removes anything by itself. It prepares the decision and leaves it to a human.

## Features

- **Register a workaround** on any Jira issue with its reason, a prerequisite issue, what unblocks it, and a review date. The trigger can be a status, a version being released, or a production deployment.
- **Evidence check** reads the prerequisite's current state with the viewer's own Jira permissions. Evidence the viewer cannot read is shown as Unknown, not guessed.
- **Review reminders** email the owner once when a review date arrives, only while they can still open the source issue.
- **Review queue** with filters for Needs review, Watching and Retired.
- **Retirement tasks** created in Jira with a generic summary, so a restricted issue's details never leak to a wider audience. Duplicate creation is prevented with an atomic storage claim.
- **Sunset Guide**, a Rovo agent with read-only actions, answers "which workarounds can we retire in project X?" inside Jira. The same actions are exposed through Rovo MCP.
- **No external services.** No model API, analytics or hosted backend. Everything runs on Atlassian's Forge platform.

| Review due | Mobile layout |
|---|---|
| ![A workaround whose review date has arrived](docs/screenshots/review-due.png) | <img src="docs/screenshots/mobile.png" alt="Sunset on a phone-sized screen" width="260"> |

## Try it

**In your browser, no sign-in:** open the [interactive sample](https://pashaborj1993-byte.github.io/sunset-for-jira/). It uses synthetic issues and stores everything in your browser only. Press **Toggle upstream fix** to see a prerequisite move to Done and the decision change.

**Locally:**

```sh
npm ci
npm run dev        # open the URL Vite prints
```

Requires Node 22.23.4+ or 24.22.1+ (the versions the current Forge CLI supports).

## Install in your own Jira site

```sh
npm run forge -- login
npm run forge -- register   # creates your own app id
npm run build
npm run forge -- deploy
npm run forge -- install    # pick a Jira test site
```

Open Sunset from the project sidebar or from an issue's Apps panel. See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the full deployment record and current limits.

## How it is built

| Part | What it does |
|---|---|
| `src/index.ts` | Forge resolvers and Rovo actions. Everything shown to a person is read with `asUser`, so they never see more than Jira allows. Only the daily reminder runs as the app. |
| `src/core.ts` | Decision model: states, evidence evaluation, review dates, retirement rules |
| `src/reminders.ts` | Picks due decisions and sends each owner one email per review date |
| `src/task-once.ts` | Creates a retirement task exactly once, using an atomic `FAIL_IF_EXISTS` storage claim |
| `src/ui/` | React Custom UI, also built as the standalone public sample |
| `manifest.yml` | Forge modules: project page, issue panel, Rovo agent, MCP actions |
| `tests/` | Node unit tests and Playwright browser tests |

## Tests

```sh
npm test               # unit tests: lifecycle, reminders, two-user access, uncertain-write recovery
npm run build
npm run test:browser   # Playwright against a production preview
```

## Status

Sunset was built for Atlassian Codegeist 2026. It has been deployed and exercised end to end on a Jira test site, including the Rovo agent. Production distribution is still private. Status conditions have been verified there. Version and deployment conditions and review reminders pass local tests and still need a run on a Jira site. The honest list of what is and is not verified is in [docs/VERIFICATION.md](docs/VERIFICATION.md) and [RELEASE_GATES.md](RELEASE_GATES.md).

More: [PRIVACY.md](PRIVACY.md) · [SUPPORT.md](SUPPORT.md) · [DESIGN.md](DESIGN.md)

## Author

Built by **Pasha** ([@pashaborj1993-byte](https://github.com/pashaborj1993-byte)). I build Atlassian apps, AI agents and automation for teams. Open to freelance work: reach out through my GitHub profile.

## License

[MIT](LICENSE)
