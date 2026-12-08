# Key File Paths

<!-- complexity: low -->

| File                             | Purpose                                          |
| -------------------------------- | ------------------------------------------------ |
| `tools/generate-plan.js`         | Main CLI, orchestrates everything                |
| `tools/capture-cost.js`          | Claude Code stop hook                            |
| `tools/pv-cost-record.js`        | `npm run cost:record` manual cost entry          |
| `tools/lib/*.js`                 | Parser and renderer modules                      |
| `docs/RELEASE_PLAN.md`           | Epics, stories, tasks                            |
| `docs/TEST_CASES.md`             | Human-readable test cases                        |
| `docs/BUGS.md`                   | Bug register                                     |
| `docs/AI_COST_LOG.md`            | Append-only cost ledger                          |
| `docs/index.html`                | GitHub Pages redirect to plan-status.html        |
| `docs/plan-status.html`          | Generated dashboard (gitignored; deployed by CI) |
| `progress.md`                    | Session logs                                     |
| `MEMORY.md`                      | This file                                        |
| `PROMPT_LOG.md`                  | Session prompt audit trail                       |
| `MIGRATION_LOG.md`               | Cross-platform change log                        |
| `findings.md`                    | Research and discoveries                         |
| `docs/ID_REGISTRY.md`            | Next available IDs                               |
| `docs/LESSONS.md`                | Encoded hard-won lessons                         |
| `architecture/ERROR_TAXONOMY.md` | Error classification                             |

---
