# Release Plan — PlanVisualizer

> **Parser note:** All EPIC, US, and TASK definitions below must remain inside triple-backtick fenced code blocks for `parse-release-plan.js` to extract them. Prose commentary outside the fences is ignored by the parser.

---

## Keeping Story Status Accurate

The dashboard derives all progress bars, Kanban columns, and at-risk signals directly from the `Status:` field on each story. If the dashboard shows incorrect completion percentages or wrong Kanban placement, update the status values here.

**Valid status values:** `To Do` · `Planned` · `In Progress` · `Blocked` · `Done`

**To update statuses**, ask your AI assistant:

> "Review `docs/RELEASE_PLAN.md`. For each story in EPIC-XXXX, check whether the described work has actually been completed. Update `Status:` to reflect reality — use `Done` only when all ACs are checked `[x]`, `In Progress` when work has started but ACs are incomplete, and `To Do` when no work has started."

Also mark acceptance criteria done by changing `[ ]` to `[x]` as each AC is completed. The dashboard Hierarchy tab shows AC completion inline with each story.

---

## Epics

```
EPIC-0001: Core Parsing Engine
Description: Regex-based parsers for all AGENTS.md markdown file formats — release plan, test cases, bugs, cost log, coverage JSON, and progress log.
Release Target: MVP (v1.0)
Status: Done
Dependencies: None

EPIC-0002: HTML Dashboard Renderer
Description: Static HTML generation with six tabs (Hierarchy, Kanban, Traceability, Charts, Costs, Bugs), top bar stats, filters, and recent activity panel.
Release Target: MVP (v1.0)
Status: Done
Dependencies: EPIC-0001

EPIC-0003: Installation and Distribution
Description: One-command bash installer, JSON config system, and Claude Code stop hook for automated cost capture.
Release Target: MVP (v1.0)
Status: Done
Dependencies: EPIC-0001, EPIC-0002

EPIC-0004: CI/CD Pipeline
Description: Consolidated GitHub Actions pipeline with ESLint, Jest coverage gate, npm audit, CodeQL analysis, GitHub Pages deployment, and Dependabot.
Release Target: Release 1.1
Status: Done
StartDate: 2026-03-11
DoneDate: 2026-04-13
Dependencies: EPIC-0001

EPIC-0005: Project Self-Documentation
Description: Full AGENTS.md-compliant documentation including design doc, architecture, release plan, test cases, ID registry, and all supporting project files.
Release Target: Release 1.1
Status: Done
StartDate: 2026-03-11
DoneDate: 2026-03-11
Dependencies: None

EPIC-0006: Dashboard UX & Quality Improvements
Description: Mobile-responsive layout fixes, display accuracy improvements, navigation state persistence, and developer-experience enhancements for the generated dashboard.
Release Target: Release 1.2
Status: Done
StartDate: 2026-03-16
DoneDate: 2026-03-16
Dependencies: EPIC-0002

EPIC-0007: Dashboard Visual Design Overhaul
Description: Replace the generic Tailwind slate palette and default blue accent with a distinctive dark design system. Improvements span the colour palette, badge styling, tab indicator, typography, hover interactions, and background texture to produce a visually unique dashboard.
Release Target: Release 1.3
Status: Done
StartDate: 2026-03-16
DoneDate: 2026-04-13
Dependencies: EPIC-0006

EPIC-0008: Trend Analysis & Historical Tracking
Description: Capture and visualise project metrics over time. Store snapshots of dashboard data on each generation and display trend charts showing progress, costs, coverage, and velocity.
Release Target: Release 1.4
Status: Done
StartDate: 2026-03-30
DoneDate: 2026-04-13
Dependencies: EPIC-0007

EPIC-0009: Budget Forecasting
Description: Track burn rate and predict when budget exhausts. Alert when projected costs exceed thresholds. Help teams stay on budget by visualising spend velocity and forecasting future costs.
Release Target: Release 1.5
Status: Done
StartDate: 2026-04-08
DoneDate: 2026-04-27
Dependencies: EPIC-0008

EPIC-0010: Risk Analytics
Description: Composite risk scoring per story, risk trend charts, velocity-based completion prediction, at-risk epic summary, and Monte Carlo delivery simulation.
Release Target: Release 1.6
Status: Done
StartDate: 2026-04-19
DoneDate: 2026-04-19
Dependencies: EPIC-0009

EPIC-0011: Search
Description: Global search across all stories, bugs, and lessons. Quick jump to any item by ID.
Release Target: Release 1.7
Status: Done
StartDate: 2026-04-08
DoneDate: 2026-04-08
Dependencies: EPIC-0010

EPIC-0012: Stakeholder View
Description: Non-technical stakeholder dashboard with milestone progress, budget traffic lights, PDF export, email digests, and password protection.
Release Target: Release 1.8
Status: Done
StartDate: 2026-04-22
DoneDate: 2026-04-28
Dependencies: EPIC-0011

EPIC-0013: Agentic SDLC Dashboard
Description: Secondary dashboard visualising the multi-agent orchestration layer — agent roles, delegation flow, session timeline, and SDLC metrics.
Release Target: Release 1.5
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-27
Dependencies: EPIC-0002

EPIC-0014: Follow-Up Changes
Description: Planned and in-progress work that was added after its original epic was marked Done. Collects follow-up stories to preserve the integrity of completed epics.
Release Target: Backlog
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-27
Dependencies: None

EPIC-0015: UI Review and Redesign
Description: Editorial Operations Dashboard aesthetic pass. Promotes PlanVisualizer from "generic utility dashboard" to a refined, information-dense interface with display typography, semantic badge tokens, shadow-based cards, zebra-striped tables, and per-tab polish across Hierarchy, Kanban, Traceability, Status, Trends, Costs, Bugs, and Lessons.
Release Target: Release 1.9
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-18
Dependencies: EPIC-0007

EPIC-0016: Agentic Dashboard Mission Control Redesign
Description: Mission Control / Broadcast Studio aesthetic pass on the Agentic SDLC Dashboard (docs/dashboard.html). Replaces the 30s location.reload() with live fetch-and-patch, wires up size-appropriate agent portraits, redesigns the phase pipeline (6-phase timeline with partial progress fill), differentiates the metric cards, gives the activity log a terminal aesthetic, tightens header/footer/alert treatments, and adds a baseline test harness + shared theme module for durable cross-dashboard token reuse. Cycle-history visualization is deferred to EPIC-0019. Sibling to EPIC-0015 (shared semantic badge tokens from US-0097, distinct voice — report vs. live channel).
Release Target: Release 1.10
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-27
Dependencies: EPIC-0013, EPIC-0015

EPIC-0017: Agentic Dashboard Effectiveness Review
Description: Discovery / retrospective epic. Review the Agentic SDLC Dashboard (originally built for a hackathon demo, now extracted as a reusable component) and define what it takes to make it genuinely effective as a general-purpose agentic pipeline visualization. Output: a gap analysis and a set of implementation stories in a follow-on epic. Complements EPIC-0016 (Mission Control aesthetic redesign) by focusing on schema, data model, workflow coverage, and integration patterns — not just visual polish.
Release Target: Release 2.0
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-18
Dependencies: EPIC-0013, EPIC-0016

EPIC-0019: Dashboard Cycle History
Description: Comprehensive effectiveness improvement for the Agentic SDLC Dashboard. Covers three tracks: (A) schema generalization — replacing hackathon framing with a project config block, externalizing phase definitions, and removing hardcoded project identity from the HTML; (B) CLI completeness — epic lifecycle commands, session reset, coverage/bug/phase wiring in DM_AGENT.md; (C) new features — cycle history lap strip, aggregate telemetry, and a dashboard extraction guide for adopting projects. Supersedes the original narrow cycle-history scope.
Release Target: Release 1.11
Status: Done
StartDate: 2026-04-15
DoneDate: 2026-04-27
Dependencies: EPIC-0016
```

---

## User Stories — EPIC-0001: Core Parsing Engine

```
US-0001 (EPIC-0001): As a developer, I want to parse RELEASE_PLAN.md into structured epics, stories, and tasks, so that the dashboard can visualise project hierarchy.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0001-parse-release-plan
Acceptance Criteria:
  - [x] AC-0001: Epics are extracted from fenced code blocks with id, title, status, and releaseTarget fields
  - [x] AC-0002: Stories are associated with their parent epic via epicId
  - [x] AC-0003: Acceptance criteria items are parsed with done/undone state
DoneDate: 2026-03-10
Dependencies: None

US-0002 (EPIC-0001): As a developer, I want to parse TEST_CASES.md, so that test cases can be linked to stories in the traceability matrix.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0002-parse-test-cases
Acceptance Criteria:
  - [x] AC-0004: Test cases are extracted with id, title, relatedStory, relatedAC, type, and status fields
  - [x] AC-0005: Status is normalised to Pass, Fail, or Not Run from checkbox syntax
DoneDate: 2026-03-10
Dependencies: None

US-0003 (EPIC-0001): As a developer, I want to parse BUGS.md, so that bugs are displayed in the Bugs tab and linked to stories.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0003-parse-bugs
Acceptance Criteria:
  - [x] AC-0006: Bugs are extracted with id, title, severity, status, relatedStory, fixBranch, and lessonEncoded fields
  - [x] AC-0007: Multiple bugs are correctly separated using sliding-window slicing
DoneDate: 2026-03-10
Dependencies: None

US-0004 (EPIC-0001): As a developer, I want to parse AI_COST_LOG.md and aggregate costs by branch, so that AI spend can be attributed to user stories.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0004-parse-cost-log
Acceptance Criteria:
  - [x] AC-0008: All pipe-delimited table rows are parsed into typed cost objects
  - [x] AC-0009: Token counts and costs are summed correctly per branch
  - [x] AC-0010: Sessions on the same branch are accumulated, not overwritten
DoneDate: 2026-03-10
Dependencies: None

US-0005 (EPIC-0001): As a developer, I want to parse Jest coverage-summary.json, so that coverage metrics appear in the dashboard top bar.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0005-parse-coverage
Acceptance Criteria:
  - [x] AC-0011: Lines, statements, functions, and branches percentages are extracted
  - [x] AC-0012: overall is computed as the minimum of all four metrics; meetsTarget is true when overall >= 80
DoneDate: 2026-03-10
Dependencies: None

US-0006 (EPIC-0001): As a developer, I want to parse progress.md for recent session summaries, so that the dashboard shows recent activity.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: feature/US-0006-parse-progress
Acceptance Criteria:
  - [x] AC-0013: Sessions are extracted in reverse-chronological order
  - [x] AC-0014: The What Was Done section is summarised to 3 lines maximum
DoneDate: 2026-03-10
Dependencies: None

US-0007 (EPIC-0001): As a developer, I want to compute projected and actual AI costs per story, so that the Costs tab shows budget vs. spend.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0007-compute-costs
Acceptance Criteria:
  - [x] AC-0015: Projected cost is computed from t-shirt size × hourly rate
  - [x] AC-0016: AI cost is attributed to stories by exact branch name match
DoneDate: 2026-03-10
Dependencies: US-0004

US-0008 (EPIC-0001): As a developer, I want at-risk stories to be automatically detected, so that I can see which stories need attention without reading every file.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0008-detect-at-risk
Acceptance Criteria:
  - [x] AC-0017: Stories with ACs but no linked TCs are flagged missingTCs
  - [x] AC-0018: In-Progress stories with no branch are flagged noBranch
  - [x] AC-0019: Stories with a Fail TC and no defect raised are flagged failedTCNoBug
DoneDate: 2026-03-10
Dependencies: US-0002
```

---

## User Stories — EPIC-0002: HTML Dashboard Renderer

```
US-0009 (EPIC-0002): As a developer, I want a static HTML dashboard with six tabs, so that I can view all project dimensions in one file.
Priority: High (P0)
Estimate: XL
Status: Done
Branch: feature/US-0009-render-html
Acceptance Criteria:
  - [x] AC-0020: All six tabs (Hierarchy, Kanban, Traceability, Charts, Costs, Bugs) render without error
  - [x] AC-0021: The top bar shows project name, progress bar, and all six stat tiles
  - [x] AC-0022: The generated HTML is self-contained and opens in any browser without a server
DoneDate: 2026-03-10
Dependencies: US-0001, US-0002, US-0003, US-0004, US-0005, US-0006, US-0007, US-0008

US-0010 (EPIC-0002): As a developer, I want real-time filters for epic, status, priority, and search, so that I can focus on the subset of stories I care about.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0009-render-html
Acceptance Criteria:
  - [x] AC-0023: Selecting an epic hides stories from other epics in both Hierarchy and Kanban tabs
  - [x] AC-0024: Free-text search filters by story ID and title
DoneDate: 2026-03-10
Dependencies: US-0009
```

---

## User Stories — EPIC-0003: Installation and Distribution

```
US-0011 (EPIC-0003): As a developer, I want to install PlanVisualizer into my project with a single bash command, so that setup takes under 5 minutes.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0011-install-script
Acceptance Criteria:
  - [x] AC-0025: The install script copies tools/, tests/, and jest.config.js to the target project
  - [x] AC-0026: The script merges plan:test, plan:test:coverage, and plan:generate scripts into package.json without overwriting existing scripts
  - [x] AC-0027: The script is idempotent — safe to re-run for updates
DoneDate: 2026-03-10
Dependencies: None

US-0012 (EPIC-0003): As a developer, I want Claude Code session costs to be captured automatically, so that AI_COST_LOG.md is always up to date without manual entry.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0012-capture-cost
Acceptance Criteria:
  - [x] AC-0028: The stop hook appends one row per session to AI_COST_LOG.md using append-safe file open
  - [x] AC-0029: The header row is written only when the file is empty
DoneDate: 2026-03-10
Dependencies: None

US-0013 (EPIC-0003): As a developer, I want to configure all file paths and project metadata in a single JSON file, so that PlanVisualizer works with any project structure.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0013-config-system
Acceptance Criteria:
  - [x] AC-0030: All config keys have sensible defaults — the tool runs with zero config
  - [x] AC-0031: User-supplied values deep-merge over defaults without clobbering unspecified keys
DoneDate: 2026-03-10
Dependencies: None

US-0029 (EPIC-0003): As a developer installing PlanVisualizer, I want the install script to update my AGENTS.md non-destructively, so that my existing agent operating standards are never overwritten or require manual merging.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/docs-update-readme-update-prompt
Acceptance Criteria:
  - [x] AC-0078: plan_visualizer.md is copied to the target project root, containing exact format specs for all 5 source files
  - [x] AC-0079: The install script appends a PlanVisualizer reference section to AGENTS.md rather than overwriting it
  - [x] AC-0080: If AGENTS.md does not exist, a minimal one is created with the reference section
  - [x] AC-0081: Re-running the install script does not duplicate the reference section (idempotent)
DoneDate: 2026-03-18
Dependencies: US-0011

US-0030 (EPIC-0003): As a project manager, I want to see AI costs attributed to bug fixes on the Costs tab, so that I can understand total spend including defect resolution.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0030-bug-fix-costs-tab
Acceptance Criteria:
  - [x] AC-0082: Bug Fix Costs section appears below the story costs table when bugs exist
  - [x] AC-0083: Each bug row shows BUG-ID, title, severity, status, related story, fix branch, AI cost, and token counts
  - [x] AC-0084: Bugs with no fix branch or no logged cost show $0.00 (not hidden)
  - [x] AC-0085: Bug Fix Costs section is absent when bugs array is empty
DoneDate: 2026-03-18
Dependencies: US-0029

US-0082 (EPIC-0003): As a developer, I want the source code and npm packages to be cleanly separated in the install script, so that the target project only gets runtime dependencies and not development tools.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0258: The install script copies only the generated output files (tools/lib/*.js, scripts/, .github/workflows/) to the target project
  - [x] AC-0259: DevDependencies (jest, eslint) remain in the PlanVisualizer repo and are NOT copied to target projects
  - [x] AC-0260: The target project's package.json receives only runtime scripts (plan:test, plan:generate)
  - [x] AC-0261: Users installing PlanVisualizer do not need to run npm install for devDependencies
DoneDate: 2026-04-01
Dependencies: US-0011
```

---

## User Stories — EPIC-0004: CI/CD Pipeline

```
US-0014 (EPIC-0004): As a developer, I want ESLint to run on every push and PR, so that code quality issues are caught before merge.
Priority: High (P0)
Estimate: S
Status: Done
Branch: develop
Acceptance Criteria:
  - [x] AC-0032: eslint.config.js uses eslint:recommended with no-eval and eqeqeq as errors
  - [x] AC-0033: npm run lint exits 0 on all current source files
  - [x] AC-0034: The lint job in ci.yml fails the workflow if ESLint reports any error
DoneDate: 2026-03-10
Dependencies: None

US-0015 (EPIC-0004): As a developer, I want the CI pipeline to gate on 80% coverage, so that test coverage cannot silently regress.
Priority: High (P0)
Estimate: S
Status: Done
Branch: develop
Acceptance Criteria:
  - [x] AC-0035: jest.config.js defines coverageThreshold with 80% for lines, branches, functions, and statements
  - [x] AC-0036: npm run test:coverage fails with a descriptive message when any metric falls below 80%
  - [x] AC-0037: The test job in ci.yml fails the workflow when the threshold is not met
DoneDate: 2026-03-10
Dependencies: None

US-0016 (EPIC-0004): As a developer, I want npm audit to run on every push and PR, so that known vulnerabilities in dependencies are caught automatically.
Priority: High (P0)
Estimate: S
Status: Done
Branch: develop
Acceptance Criteria:
  - [x] AC-0038: The audit job runs npm audit --audit-level=moderate
  - [x] AC-0039: The workflow fails if any moderate, high, or critical vulnerability is found
DoneDate: 2026-03-10
Dependencies: None

US-0017 (EPIC-0004): As a developer, I want CodeQL to analyse the codebase on every PR and push to main, so that security vulnerabilities are caught before they reach production.
Priority: High (P0)
Estimate: M
Status: Done
Branch: develop
Acceptance Criteria:
  - [x] AC-0040: codeql.yml runs on pull_request, push to main, and a weekly Monday schedule
  - [x] AC-0041: The security-extended query pack is used for JavaScript analysis
  - [x] AC-0042: Results are uploaded to the GitHub Security tab as SARIF
DoneDate: 2026-03-10
Dependencies: None

US-0018 (EPIC-0004): As a developer, I want Dependabot to open automated PRs for outdated dependencies, so that the project stays secure without manual monitoring.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: develop
Acceptance Criteria:
  - [x] AC-0043: dependabot.yml configures weekly npm updates with a 5-PR limit
  - [x] AC-0044: GitHub Actions dependencies are also monitored weekly
DoneDate: 2026-03-10
Dependencies: None
```

---

## User Stories — EPIC-0005: Project Self-Documentation

```
US-0019 (EPIC-0005): As a contributor, I want a design document and technical architecture reference, so that I can understand the project's goals and implementation without reading all the source code.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0019-design-docs
Acceptance Criteria:
  - [x] AC-0045: docs/architecture/DESIGN.md covers product vision, user profile, core concepts, feature set, and design system
  - [x] AC-0046: docs/architecture/ARCHITECTURE.md covers module structure, data flow, parser contract, renderer design, and CI architecture
  - [x] AC-0047: Both documents are committed to main
DoneDate: 2026-03-10
Dependencies: None

US-0020 (EPIC-0005): As a contributor, I want a complete release plan with epics, stories, tasks, and ID registry, so that project scope and progress can be tracked in the dashboard.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0020-release-plan
Acceptance Criteria:
  - [x] AC-0048: docs/RELEASE_PLAN.md contains all 5 epics with correct AGENTS.md format
  - [x] AC-0049: All user stories include priority, estimate, status, branch, and acceptance criteria
  - [x] AC-0050: docs/ID_REGISTRY.md is populated with correct next-available IDs
DoneDate: 2026-03-10
Dependencies: None

US-0021 (EPIC-0005): As a contributor, I want a human-readable test plan and test cases document, so that QA verification is reproducible and stories cannot close without test evidence.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0021-test-cases
Acceptance Criteria:
  - [x] AC-0051: docs/TEST_CASES.md contains at least one TC per user story
  - [x] AC-0052: Every acceptance criterion (AC) has a corresponding TC — TC-0001 through TC-0057 cover all 56 ACs
  - [x] AC-0053: TC format is parseable by parse-test-cases.js and renders in the Traceability tab
DoneDate: 2026-03-10
Dependencies: US-0020

US-0022 (EPIC-0005): As a contributor, I want all AGENTS.md-required project files to exist and be populated, so that any AI agent can pick up this project without missing context.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0022-project-files
Acceptance Criteria:
  - [x] AC-0054: MEMORY.md, PROMPT_LOG.md, MIGRATION_LOG.md, findings.md, progress.md, task_plan.md exist and are populated
  - [x] AC-0055: docs/LESSONS.md and architecture/ERROR_TAXONOMY.md exist
  - [x] AC-0056: node tools/generate-plan.js runs successfully and produces a valid plan-status.html
DoneDate: 2026-03-10
Dependencies: None
```

---

## Tasks — EPIC-0004: CI/CD Pipeline

```
TASK-0001 (US-0014): Install eslint@9 and @eslint/js as devDependencies
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: npm install --save-dev eslint@9 @eslint/js

TASK-0002 (US-0014): Create eslint.config.js with recommended + security rules
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Use flat config format; scope to tools/**/*.js

TASK-0003 (US-0014): Add lint script to package.json and verify clean run
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: npm run lint must exit 0 on current codebase

TASK-0004 (US-0014): Add lint job to ci.yml
Type: Infra
Assignee: Agent
Status: Done
Branch: develop
Notes: Runs on all branches and PRs

TASK-0005 (US-0015): Add coverageThreshold block to jest.config.js
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: 80% for lines, branches, functions, statements globally

TASK-0006 (US-0015): Verify npm run test:coverage passes threshold
Type: Test
Assignee: Agent
Status: Done
Branch: develop
Notes: Current coverage is well above 80% — should pass immediately

TASK-0007 (US-0015): Add test job to ci.yml replacing existing test job
Type: Infra
Assignee: Agent
Status: Done
Branch: develop
Notes: Keep --ci flag for GitHub Actions

TASK-0008 (US-0016): Add audit job to ci.yml
Type: Infra
Assignee: Agent
Status: Done
Branch: develop
Notes: npm audit --audit-level=moderate

TASK-0009 (US-0017): Create .github/workflows/codeql.yml
Type: Infra
Assignee: Agent
Status: Done
Branch: develop
Notes: Triggers: pull_request, push to main, schedule (Monday 08:00 UTC)

TASK-0010 (US-0018): Create .github/dependabot.yml
Type: Infra
Assignee: Agent
Status: Done
Branch: develop
Notes: npm + github-actions ecosystems; weekly; 5-PR limit
```

---

## Tasks — EPIC-0005: Project Self-Documentation

```
TASK-0011 (US-0019): Write docs/architecture/DESIGN.md
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0019-design-docs
Notes: Cover vision, user profile, core concepts, features, design system, data flow

TASK-0012 (US-0019): Write docs/architecture/ARCHITECTURE.md
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0019-design-docs
Notes: Cover module structure, data flow, parser contract, renderer, CI/CD

TASK-0013 (US-0020): Write docs/RELEASE_PLAN.md with all 5 epics and 22 stories
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0020-release-plan
Notes: Must use AGENTS.md format inside fenced code blocks

TASK-0014 (US-0020): Write docs/ID_REGISTRY.md
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0020-release-plan
Notes: Track next available ID per sequence

TASK-0015 (US-0021): Write docs/TEST_CASES.md with one TC per story AC
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0021-test-cases
Notes: Use TC format parseable by parse-test-cases.js

TASK-0016 (US-0022): Create MEMORY.md with project knowledge base
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0022-project-files
Notes: Organised by topic, not chronologically

TASK-0017 (US-0022): Create progress.md, PROMPT_LOG.md, MIGRATION_LOG.md, findings.md, task_plan.md
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0022-project-files
Notes: Bootstrap initial entries for each file

TASK-0018 (US-0022): Create docs/LESSONS.md and architecture/ERROR_TAXONOMY.md
Type: docs
Assignee: Agent
Status: Done
Branch: feature/US-0022-project-files
Notes: Encode Jest upgrade lesson; define error taxonomy

TASK-0019 (US-0022): Create plan-visualizer.config.json for this project
Type: Infra
Assignee: Agent
Status: Done
Branch: feature/US-0022-project-files
Notes: project.name = PlanVisualizer; commit this file (remove from .gitignore for this repo)

TASK-0020 (US-0022): Run node tools/generate-plan.js and verify output
Type: Test
Assignee: Agent
Status: Done
Branch: feature/US-0022-project-files
Notes: Output should render all tabs with real project data
```

---

## User Stories — EPIC-0006: Dashboard UX & Quality Improvements

```
US-0023 (EPIC-0006): As a user, I want the dashboard to be usable on a mobile device, so that I can check project status on the go.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: claude/fix-mobile-top-area-C7evU
Acceptance Criteria:
  - [x] AC-0057: Sticky header fits within the top ⅓ of the screen on viewports ≤ 767px via compact padding and reduced font sizes
  - [x] AC-0058: Traceability legend is collapsed by default on mobile and has a toggle button to expand
  - [x] AC-0059: Activity panel has a × close button visible only on mobile (md:hidden) that hides the panel on tap
  - [x] AC-0060: Traceability legend panel renders above the matrix table on mobile (flex-direction: column; order: -1)
  - [x] AC-0061: Tokens column is hidden in the Costs table on mobile viewports
DoneDate: 2026-03-16
Dependencies: US-0009

US-0024 (EPIC-0006): As a project manager, I want accurate AI cost data in the dashboard, so that per-story spend is correctly attributed and charted.
Priority: High (P0)
Estimate: S
Status: Done
Branch: claude/fix-mobile-top-area-C7evU
Acceptance Criteria:
  - [x] AC-0062: AI Cost column on the Costs tab shows the correct per-story AI spend (non-zero) for stories with matching cost log entries
  - [x] AC-0063: Cost Breakdown chart uses dual y-axes so AI cost bars are visible at their true scale alongside projected cost bars
DoneDate: 2026-03-16
Dependencies: US-0007, US-0009

US-0025 (EPIC-0006): As a user, I want accurate and uncluttered top-bar statistics, so that key project metrics are clear at a glance.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: claude/improvements-C7evU
Acceptance Criteria:
  - [x] AC-0064: usd() displays exactly 2 decimal places for values between $0.01 and $999.99 (e.g. $13.92 not $14)
  - [x] AC-0065: The top bar shows one Coverage tile with overall percentage and a Branches subtitle, replacing the separate Lines Cov and Branch Cov tiles
  - [x] AC-0066: Story count appears once in the progress bar label as "X/Y · Z% · N active"; the separate Stories and % tiles are removed
DoneDate: 2026-03-16
Dependencies: US-0009

US-0026 (EPIC-0006): As a user, I want the dashboard to remember my last active tab and filter selections, so that I do not have to reconfigure the view on every page load.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: claude/improvements-C7evU
Acceptance Criteria:
  - [x] AC-0067: Opening plan-status.html#<tab-name> (e.g. #costs) activates that tab directly on load
  - [x] AC-0068: Filter selections (epic, status, priority, type, search) are persisted to localStorage and restored on next page load
DoneDate: 2026-03-16
Dependencies: US-0009, US-0010

US-0028 (EPIC-0006): As a user, I want an About dialog on the dashboard, so that I can quickly see the project version, build number, GitHub link, and author without leaving the page.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: feature/US-0023-about-dialog
Acceptance Criteria:
  - [x] AC-0073: An "About" button appears beside the project title in the top bar on all viewport sizes
  - [x] AC-0074: Clicking About opens a modal showing project name, tagline, GitHub repository link, version (vX.Y.Z from package.json), build number (#N from git commit count), commit SHA, last-updated date, and "Implemented by Kamal Syed, 2026"
  - [x] AC-0075: The modal closes via the ✕ button, clicking the backdrop overlay, or pressing Escape; body scroll is locked while the modal is open
  - [x] AC-0076: The modal is responsive — a centred max-w-sm card with no overflow on viewports ≤ 375 px
  - [x] AC-0077: .github/workflows/version-bump.yml auto-bumps the patch version in package.json and package-lock.json when a PR is merged to develop; creates a short-lived chore/version-bump-* PR with auto-merge enabled so the bump lands on develop once CI passes (requires repo setting: Settings → General → Allow auto-merge)
DoneDate: 2026-03-16
Dependencies: US-0009

US-0027 (EPIC-0006): As a developer, I want code quality and accessibility improvements to the generator, so that it is more robust and the dashboard is more accessible.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: claude/improvements-C7evU
Acceptance Criteria:
  - [x] AC-0069: npm run generate in package.json runs node tools/generate-plan.js
  - [x] AC-0070: Unknown top-level keys in plan-visualizer.config.json trigger a console warning and are ignored without crashing
  - [x] AC-0071: Chart.js charts are initialised only when the Charts tab is first activated (lazy initialisation)
  - [x] AC-0072: Activity panel Close, Collapse, and Expand buttons have descriptive aria-label attributes
DoneDate: 2026-03-16
Dependencies: US-0009, US-0013

US-0031 (EPIC-0006): As a user, I want a dark/light mode toggle and improved visual readability, so that the dashboard is comfortable to use in any lighting condition and secondary text is clearly legible.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/dark-mode-readability
Acceptance Criteria:
  - [x] AC-0086: A sun/moon toggle button appears in the top-bar header; clicking it switches between dark and light themes
  - [x] AC-0087: The chosen theme persists across page loads via localStorage; the system prefers-color-scheme is used as the default if no preference has been saved
  - [x] AC-0088: All secondary text on white/light backgrounds uses at minimum text-slate-500 (no near-invisible text-slate-400 on light backgrounds)
  - [x] AC-0089: The "Updated" timestamp in the top bar shows both the date and the time in UTC (e.g. "2026-03-18 21:00 UTC")
  - [x] AC-0090: Traceability epic rows are coloured red when any child story has a Fail TC, amber when any has a Not Run TC, and grey otherwise; a badge label is shown in the row
DoneDate: 2026-03-19
Dependencies: US-0009

US-0032 (EPIC-0006): As a team member, I want to browse and cross-reference hard-won lessons in the dashboard, so that institutional knowledge is immediately accessible without navigating raw markdown files.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0032-lessons-tab
Acceptance Criteria:
  - [x] AC-0091: A Lessons tab appears in the tab bar after the Bugs tab
  - [x] AC-0092: Column view renders all lessons with ID, Rule, Context, Date, and Bug Ref columns
  - [x] AC-0093: Card view renders the same data in a card-per-lesson grid layout
  - [x] AC-0094: A toggle switches between column and card view; preference persists in localStorage
  - [x] AC-0095: Bug Ref cells in the Lessons tab link to the referencing bug row on the Bugs tab
  - [x] AC-0096: Lesson column on Bugs tab shows ✓ L-XXXX ↗ as a clickable link when a lesson ID is present
DoneDate: 2026-03-19
Dependencies: US-0009
```

---

## Tasks — EPIC-0006: Dashboard UX & Quality Improvements

```
TASK-0026 (US-0028): Add About button, modal dialog, version/build metadata, and version-bump workflow
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0023-about-dialog
Notes: About button in renderTopBar() wraps h1 in flex row; modal HTML injected before </body> in renderHtml(); openAbout/closeAbout/Escape JS in renderScripts(); data.version from package.json, data.buildNumber from git rev-list --count HEAD, data.githubUrl from config; version-bump.yml creates a chore/version-bump-* branch + auto-merge PR to develop on each PR merge; direct push to protected develop rejected by GH006 (fixed via auto-merge PR pattern)

TASK-0027 (US-0030): Implement attributeBugCosts() and wire into generate-plan.js
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0030-bug-fix-costs-tab
Notes: New function in compute-costs.js mirrors attributeAICosts() pattern; matches bug.fixBranch to costByBranch; result stored as costs._bugs in generate-plan.js

TASK-0028 (US-0030): Render Bug Fix Costs section in renderCostsTab()
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0030-bug-fix-costs-tab
Notes: Second table appended after closing </table> of story costs; only renders when data.bugs.length > 0; columns: Bug ID, Title, Severity, Status, Related Story, Fix Branch, AI Cost, Tokens

TASK-0029 (US-0030): Add unit tests for attributeBugCosts()
Type: Test
Assignee: Agent
Status: Done
Branch: feature/US-0030-bug-fix-costs-tab
Notes: 4 tests added to compute-costs.test.js; covers branch match, no branch, unmatched branch, empty array

TASK-0021 (US-0023): Implement mobile-responsive CSS overrides and traceability legend collapse
Type: Dev
Assignee: Agent
Status: Done
Branch: claude/fix-mobile-top-area-C7evU
Notes: @media (max-width: 767px) block compacts top bar; legend toggle via DOMContentLoaded; × close button added; flex-direction:column + order:-1 for trace layout; tokens-col hidden

TASK-0022 (US-0024): Fix AI cost key mismatch and add dual y-axis to Cost Breakdown chart
Type: Dev
Assignee: Agent
Status: Done
Branch: claude/fix-mobile-top-area-C7evU
Notes: Renamed aiCostUsd → costUsd in generate-plan.js costs object; added yAxisID per dataset + yProjected (left) / yAI (right) scale definitions in renderChartsTab

TASK-0023 (US-0025): Fix usd() rounding and consolidate top-bar stat tiles
Type: Dev
Assignee: Agent
Status: Done
Branch: claude/improvements-C7evU
Notes: usd() uses toFixed(2) for 0 < n < 1000; merged Lines Cov + Branch Cov into one Coverage tile; removed Stories and % tiles; progress bar label format "X/Y · Z% · N active"

TASK-0024 (US-0026): Add URL hash deep-linking and localStorage filter/tab persistence
Type: Dev
Assignee: Agent
Status: Done
Branch: claude/improvements-C7evU
Notes: history.replaceState in showTab(); applyFilters() saves all five filter values; clearFilters() removes them; DOMContentLoaded reads hash then localStorage to restore tab and filters

TASK-0025 (US-0027): Add npm generate script, config key validation, lazy chart init, and aria-labels
Type: Dev
Assignee: Agent
Status: Done
Branch: claude/improvements-C7evU
Notes: "generate" script added to package.json; KNOWN_KEYS check in loadConfig() logs warning for unknowns; initCharts guard via function reassignment; aria-label on Close/Collapse/Expand buttons

TASK-0030 (US-0031): Implement dark/light mode toggle, readability improvements, traceability epic row coloring, and header timestamp
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/dark-mode-readability
Notes: tailwind.config={darkMode:'class'} + IIFE flash-prevention script in <head>; toggleTheme() in renderScripts(); dark: variants added to all tabs, filter bar, kanban, hierarchy, traceability, charts, costs, bugs, activity panel; text-slate-400 raised to text-slate-500 on light backgrounds; traceability epic rows compute hasFail/hasNotRun from child TCs; generatedAt.slice(11,16) appended to header date string

TASK-0031 (US-0032): Implement parse-lessons.js
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab

TASK-0032 (US-0032): Wire parseLessons into generate-plan.js
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab

TASK-0033 (US-0032): renderLessonsTab() with column/card views and Bugs tab lesson hyperlink
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab

TASK-0034 (US-0032): Unit tests for parseLessons and renderLessonsTab
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
```

```
US-0033 (EPIC-0006): As a contributor, I want all dashboard colours defined as CSS custom properties, so that the light/dark theme is controlled from a single source of truth and extending the palette requires changing only one place.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0032-lessons-tab
Acceptance Criteria:
  - [x] AC-0097: All colour values in render-html.js are expressed as CSS custom properties (--clr-*); no standalone hex literals remain in CSS property rules
  - [x] AC-0098: Theme tokens are declared in :root (light defaults) and html.dark (dark overrides) blocks in renderPrintCSS()
  - [x] AC-0099: All tabs, filter bar, table headers, and chart text apply theme tokens and render correctly in both light and dark mode
DoneDate: 2026-03-19
Dependencies: US-0031

US-0034 (EPIC-0006): As a team member, I want to view the Hierarchy tab in either a column (tree) layout or a card layout, so that I can quickly scan stories grouped by epic.
Priority: Low (P3)
Estimate: S
Status: Done
Branch: feature/US-0032-lessons-tab
Acceptance Criteria:
  - [x] AC-0100: Hierarchy tab has ≡ Column and ⊞ Card toggle buttons at the top of the tab
  - [x] AC-0101: Column view shows the existing collapsible epic → story → AC tree
  - [x] AC-0102: Card view shows story cards grouped by epic in a responsive grid layout
  - [x] AC-0103: The selected view persists in localStorage and is restored on page reload
DoneDate: 2026-03-19
Dependencies: US-0009

US-0035 (EPIC-0006): As a dashboard user, I want the filter bar to show only the filters relevant to the currently active tab, so that irrelevant controls do not cause confusion.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0032-lessons-tab
Acceptance Criteria:
  - [x] AC-0104: Filter bar is positioned in the sticky navigation area immediately below the tab bar
  - [x] AC-0105: Story filters (epic, status, priority, search) are shown only when the Hierarchy or Kanban tab is active
  - [x] AC-0106: Bug filters (status, search) are shown only when the Bugs tab is active
  - [x] AC-0107: The filter bar is hidden entirely on Traceability, Charts, Costs, and Lessons tabs
DoneDate: 2026-03-19
Dependencies: US-0025

US-0036 (EPIC-0006): As a QA engineer, I want to filter the Bugs tab by status and free-text search, so that I can quickly find open or specific bugs.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0032-lessons-tab
Acceptance Criteria:
  - [x] AC-0108: Bug rows carry a data-status attribute matching the bug's Status field
  - [x] AC-0109: The f-bug-status dropdown filters bug rows by status in real time
  - [x] AC-0110: The search text box filters bug rows by matching text across ID, title, severity, story, and fix branch columns
DoneDate: 2026-03-19
Dependencies: US-0032

US-0037 (EPIC-0006): As a team member, I want Recent Activity entries to show the session number alongside the date, so that I can correlate activity items with specific session logs in progress.md.
Priority: Low (P3)
Estimate: XS
Status: Done
Branch: feature/US-0032-lessons-tab
Acceptance Criteria:
  - [x] AC-0111: Each Recent Activity entry displays the session number and date in the format 'Session N · YYYY-MM-DD'
  - [x] AC-0112: parse-progress.js captures sessionNum from the ## Session N — YYYY-MM-DD heading and returns it on each activity object
  - [x] AC-0113: Session number is displayed in a distinct style before the date
DoneDate: 2026-03-19
Dependencies: US-0009
```

```
TASK-0035 (US-0033): Replace hardcoded hex colours with CSS custom properties in render-html.js
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
Notes: Defined --clr-body-bg, --clr-panel-bg, --clr-surface-raised, --clr-border, --clr-header-bg, --clr-header-text, --clr-input-bg, --clr-input-border, --clr-chart-text, --clr-accent and text tokens in :root and html.dark blocks; replaced all hex colour strings in CSS sections with var(--clr-*); added .tab-fill flexbox class; scroll-table thead th background rule for opaque sticky headers; chartTextColor() reads via getComputedStyle

TASK-0036 (US-0034): Add column/card view toggle and card view grid to renderHierarchyTab()
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
Notes: Both views rendered server-side; JS setHierarchyView(v) toggles hidden class and persists selection to localStorage under 'hierarchyView'; card view groups story cards in a responsive grid under each epic heading; toggle buttons use hier-col-btn / hier-card-btn IDs

TASK-0037 (US-0035): Restructure renderFilterBar() with per-tab visibility; add updateFilterBar() JS
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
Notes: fgrp-story span wraps epic/status/priority/search controls; fgrp-bug span wraps bug status/search controls; updateFilterBar(tabName) called from showTab() on every tab switch; hides entire bar on Charts/Costs/Traceability/Lessons; f-type select removed

TASK-0038 (US-0036): Add data-status to bug rows; add f-bug-status select; extend applyFilters() for Bugs tab
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
Notes: <tr> elements in renderBugsTab() gain data-status="${bug.status}" and class="bug-row"; applyFilters() reads f-bug-status value and search text to filter .bug-row elements; clearFilters() resets f-bug-status to empty

TASK-0039 (US-0037): Update parse-progress.js to capture sessionNum; update renderRecentActivity()
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
Notes: Regex updated to /^## Session (\d+) — (\d{4}-\d{2}-\d{2})/gm capturing sessionNum as group 1 and date as group 2; push call includes { sessionNum, date, summary }; renderRecentActivity() displays 'Session N · YYYY-MM-DD' in each activity entry
```

```
US-0038 (EPIC-0006): As a user, I want to view the Costs tab in a card layout, so that I can scan story and bug cost data at a glance without reading a dense table.
Priority: Low
Estimate: S
Status: Done
Branch: feature/US-0032-lessons-tab
DoneDate: 2026-03-19
Dependencies: US-0024
Acceptance Criteria:
  - [x] AC-0114: Column/card toggle appears at the top of the Costs tab; preference persists in localStorage
  - [x] AC-0115: Card view shows story cards grouped by epic with Projected and AI Actual values
  - [x] AC-0116: Bug Fix Costs card section shows one card per bug with severity, status, projected, and AI actual
```

```
TASK-0040 (US-0038): Implement card view and column/card toggle in renderCostsTab()
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
Notes: setCostsView(v) toggles costs-column-view / costs-card-view; story cards grouped by epic; bug cards in grid; both sections in card view share overflow-y scroll container; tab-fill applied
```

```
US-0039 (EPIC-0006): As a user, I want to view the Bugs tab in a card layout, so that I can see key bug attributes in a compact, scannable grid.
Priority: Low
Estimate: S
Status: Done
Branch: feature/US-0032-lessons-tab
DoneDate: 2026-03-19
Dependencies: US-0036
Acceptance Criteria:
  - [x] AC-0117: Column/card toggle appears at the top of the Bugs tab; preference persists in localStorage
  - [x] AC-0118: Card view shows one card per bug with severity, status, related story, fix branch, and lesson link
  - [x] AC-0119: Bug status filter and text search apply to both column and card views
```

```
TASK-0041 (US-0039): Implement card view and column/card toggle in renderBugsTab()
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0032-lessons-tab
Notes: setBugsView(v) toggles bugs-column-view / bugs-card-view; card divs carry .bug-row class and data-status so existing applyFilters() works on both views without changes; setBugsView called in inline script on DOMContentLoaded
```

---

## Epic — EPIC-0007: Dashboard Visual Design Overhaul

```
EPIC-0007: Dashboard Visual Design Overhaul
Description: Replace the generic Tailwind slate palette and default blue accent with a distinctive dark design system. Improvements span the colour palette, badge styling, tab indicator, typography, hover interactions, and background texture to produce a visually unique dashboard.
Release Target: Release 1.3
Status: Done
StartDate: 2026-03-16
DoneDate: 2026-04-13
Dependencies: EPIC-0006
```

---

## User Stories — EPIC-0007: Dashboard Visual Design Overhaul

```
US-0040 (EPIC-0007): As a user, I want the dashboard dark mode to use a custom near-black palette instead of Tailwind slate defaults, so that the design feels distinctive rather than template-like.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0120: CSS custom properties in html.dark are replaced with custom dark values: body-bg #0b0d12, panel-bg #111318, surface-raised #1a1d24, border #252831, border-mid #32363f
  - [x] AC-0121: All dark: Tailwind class references to bg-slate-800/700/900 in render-html.js are updated to use var(--clr-*) tokens or removed in favour of the CSS variable fallbacks
  - [x] AC-0122: node tools/generate-plan.js regenerates plan-status.html with the new palette and no regression in light mode or existing tests
DoneDate: 2026-03-22
Dependencies: US-0033
```

```
US-0041 (EPIC-0007): As a user, I want the accent colour to be a distinctive indigo/violet instead of the default Tailwind blue-500, so that active states, links, and focus indicators feel intentional rather than generic.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0123: --clr-accent in both :root and html.dark is changed from #3b82f6 to #7c3aed (violet-600); all var(--clr-accent) usages automatically pick up the new value
  - [x] AC-0124: Hard-coded blue-600 / text-blue-600 colour literals in epic headers, tab active underline, and about modal title are updated to use the new accent token
DoneDate: 2026-03-22
Dependencies: US-0033
```

```
US-0042 (EPIC-0007): As a user, I want status and priority badges to use a dark outlined style instead of pastel fills, so that they are visually sharp and legible on dark backgrounds.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0125: The badge() function in render-html.js is updated so each status/priority key maps to border + tinted dark background + bright text (e.g. Done → bg-[#052e16] text-[#4ade80] border border-[#166534])
  - [x] AC-0126: All seven statuses (Done, In Progress, Planned, To Do, Blocked, Open, Fixed) and all priority levels (P0, P1, P2, Critical, High, Medium, Low, Pass, Fail, Not Run) have distinct outlined dark styles; no pastel bg-*-100 classes remain
DoneDate: 2026-03-22
Dependencies: US-0040
```

```
US-0043 (EPIC-0007): As a user, I want the active tab to be indicated by a filled pill/capsule rather than an underline, so that the navigation looks distinctive and modern.
Priority: Medium (P1)
Estimate: XS
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0127: renderTabs() removes the border-b-2 underline pattern; the active tab button receives a filled background (e.g. bg-[#7c3aed] text-white rounded-md) while inactive buttons are unstyled text with hover highlight
  - [x] AC-0128: The JS showTab() function updates the active class to apply the filled pill style and remove it from all other tabs; localStorage tab persistence continues to work
DoneDate: 2026-03-22
Dependencies: US-0041
```

```
US-0044 (EPIC-0007): As a user, I want subtle hover transforms on story cards and top-bar stat tiles, so that the dashboard feels responsive and interactive.
Priority: Medium (P1)
Estimate: XS
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0129: Story cards in card view (renderHierarchyTab) and kanban cards gain transition-transform duration-150 and hover:scale-[1.02] via an inline style or class addition
  - [x] AC-0130: Top-bar stat tiles (.topbar-tile) gain transition-transform duration-150 and hover:-translate-y-0.5 via a CSS rule so they lift slightly on hover
DoneDate: 2026-03-22
Dependencies: US-0040
```

```
US-0045 (EPIC-0007): As a user, I want bolder, more dramatically scaled typography in the dashboard header and section labels, so that information hierarchy is immediately clear.
Priority: Medium (P2)
Estimate: XS
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0131: The project title h1 in renderTopBar() uses text-4xl font-black tracking-tight (up from text-3xl font-bold) on desktop; mobile override is adjusted proportionally
  - [x] AC-0132: Section header labels (epic IDs, table column headers, kanban column titles) use uppercase tracking-widest text-xs font-semibold styling to create clear visual separation from body text
DoneDate: 2026-03-22
Dependencies: US-0040
```

```
US-0046 (EPIC-0007): As a user, I want a subtle dot-grid texture on the page background, so that the flat solid background gains visual depth without being distracting.
Priority: Low (P2)
Estimate: XS
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0133: The body element (or a full-height wrapper) receives a CSS background-image using a repeating radial-gradient that produces a faint dot grid (e.g. radial-gradient(rgba(255,255,255,0.03) 1px, transparent 1px) at 24px × 24px)
  - [x] AC-0134: The dot grid is visible in dark mode and invisible/negligible in light mode; it does not interfere with print styles (@media print hides it)
DoneDate: 2026-03-22
Dependencies: US-0040
```

```
US-0047 (EPIC-0007): As a user, I want each epic block to have a distinct left-border accent line using a per-epic colour, so that epics are visually differentiated at a glance in the Hierarchy tab.
Priority: Low (P3)
Estimate: S
Status: Done
Branch: feature/US-0040-visual-design-overhaul
Acceptance Criteria:
  - [x] AC-0135: renderHierarchyTab() defines a fixed palette of 6–8 accent colours (one per epic slot, cycling if there are more epics than colours); each epic block receives a border-l-4 left border in its assigned colour
  - [x] AC-0136: The left-border accent colour is also used to tint the epic header background very subtly (e.g. bg-[color]/10) so the visual association between border and header is clear; story rows within the epic retain standard card styling
DoneDate: 2026-03-22
Dependencies: US-0040

US-0048 (EPIC-0007): As a user, I want the dashboard to use a sidebar navigation, blue gradient header with glassmorphic stat tiles, and epic swimlanes on the Kanban board, so that the layout is more navigable and visually distinctive.
Priority: High (P1)
Estimate: L
Status: Done
Branch: feature/US-0048-ui-redesign-sidebar
Acceptance Criteria:
  - [x] AC-0137: Dashboard replaces horizontal tab strip with a vertical sidebar nav (200px on desktop, icon-only on mobile) with inline SVG icons and active state highlighting
  - [x] AC-0138: Topbar uses a blue gradient background with glassmorphic stat tiles showing Stories, In Progress, Bugs Open, Coverage, AI Cost, and Estimated projected cost
  - [x] AC-0139: Kanban tab groups stories into Epic swimlanes within each status column
  - [x] AC-0140: All 87 open bugs from prior sessions are resolved and marked Fixed
DoneDate: 2026-03-30
Dependencies: US-0047

US-0049 (EPIC-0007): As a user, I want the Kanban board to group stories into Epic swimlanes within each status column, so that I can see how each epic is progressing across the board at a glance.
Priority: Medium (P2)
Estimate: S
Status: Retired
Branch: feature/US-0048-ui-redesign-sidebar
Acceptance Criteria:
  - [x] AC-0141: Each status column groups its stories by Epic, with a coloured swimlane header (10px uppercase, epic ID) and a matching left border using a per-epic accent colour from a fixed 8-colour palette
  - [x] AC-0142: Stories with no epicId are rendered ungrouped after all swimlane groups in the column
Dependencies: US-0048

US-0050 (EPIC-0007): As a user, I want the Kanban board to display Epic swimlane rows that span all status columns, with collapsible rows, so that I can see the full picture of an epic across all statuses and hide epics I'm not focused on.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0048-ui-redesign-sidebar
Acceptance Criteria:
  - [x] AC-0143: Kanban is restructured as a 2D CSS grid — Epic rows (Y) × Status columns (X) — where each swimlane header row spans the full board width and each cell contains stories matching that epic + status combination
  - [x] AC-0144: Clicking an epic swimlane header collapses/expands its story row (▼/▶ toggle) using toggleKsw(); collapsed state is reflected in the arrow indicator
DoneDate: 2026-03-30
Dependencies: US-0049

US-0051 (EPIC-0007): As a user, I want the Bug Fix Costs section in the Costs tab to group bugs by their related epic (collapsible, ascending order), so that bug remediation spend is visible in the same structure as story costs.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0048-ui-redesign-sidebar
Acceptance Criteria:
  - [x] AC-0145: Bug Fix Costs column view groups bugs into collapsible per-epic <tbody> sections with accent-coloured headers showing epic ID, title, count, and per-epic projected/AI/token totals
  - [x] AC-0146: Bug Fix Costs card view groups bugs into collapsible bordered accordion blocks matching the story costs card view style
  - [x] AC-0147: All bug epic groups (Bugs tab and Bug Fix Costs) are sorted in ascending epic ID order with ungrouped bugs appearing last
DoneDate: 2026-03-30
Dependencies: US-0050

US-0052 (EPIC-0007): As a user, I want all epic group sections to start collapsed by default, the traceability epic header to match the hierarchy style, and the Stories chip to exclude Retired stories, so that the dashboard loads in a clean compact state with consistent visuals.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0048-ui-redesign-sidebar
Acceptance Criteria:
  - [x] AC-0148: All epic group accordion sections across Hierarchy, Kanban, Costs, Bugs, Lessons, and Traceability tabs render with hidden content and ▶ arrow on initial page load
  - [x] AC-0149: The Traceability tab epic header row uses EPIC_ACCENT_COLORS (tinted background, 4px coloured left border, mono uppercase epic ID, status badge) matching the Hierarchy tab epic header style
DoneDate: 2026-03-30
Dependencies: US-0051
```

---

## Technical Debt

```
US-0053 (EPIC-0014): As a developer, I want the render-html.js module to be split into smaller focused files, so that the codebase is easier to maintain and debug.
Priority: Low (P3)
Estimate: M
Status: Done
Branch: feature/US-0053-split-render-html
Acceptance Criteria:
  - [x] AC-0150: render-html.js is refactored into separate modules (render-utils.js, render-shell.js, render-tabs.js, render-scripts.js)
  - [x] AC-0151: Each module exports a single render function that follows the existing contract
  - [x] AC-0152: All existing tests pass after refactoring
  - [x] AC-0153: The generate-plan.js orchestrator imports from the new module files via render-html.js orchestrator
DoneDate: 2026-04-17
Dependencies: None
```

---

## Epic — EPIC-0008: Trend Analysis & Historical Tracking

```
EPIC-0008: Trend Analysis & Historical Tracking
Description: Capture and visualise project metrics over time. Store snapshots of dashboard data on each generation and display trend charts showing progress, costs, coverage, and velocity.
Release Target: Release 1.4
Status: Done
StartDate: 2026-03-30
DoneDate: 2026-04-13
Dependencies: EPIC-0007
```

---

## User Stories — EPIC-0008: Trend Analysis & Historical Tracking

```
US-0054 (EPIC-0008): As a user, I want the dashboard to store a JSON snapshot on each generation, so that historical data can be analysed over time.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/EPIC-0008-trends-snapshots
Acceptance Criteria:
  - [x] AC-0996: A .history/ directory is created in the project root (gitignored) if it does not exist
  - [x] AC-0997: On each generate-plan.js run, a timestamped JSON file (e.g., 2026-03-30T14-00-00Z.json) is saved to .history/ containing all parsed dashboard data (epics, stories, bugs, costs, coverage, lessons, progress)
  - [x] AC-0998: The snapshot includes a generation timestamp, Git commit SHA (if available), and all data sections that would otherwise be rendered to HTML
  - [x] AC-0999: Invalid or corrupt JSON files in .history/ are gracefully skipped without crashing
DoneDate: 2026-03-30
Dependencies: None

US-0055 (EPIC-0008): As a user, I want to view a progress trend chart showing story completion over time, so that I can see whether the project is accelerating or decelerating.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/EPIC-0008-trends-snapshots
Acceptance Criteria:
  - [x] AC-0154: The Charts tab displays a new "Progress Over Time" line chart with dates on X-axis and cumulative Done story count on Y-axis
  - [x] AC-0155: Data is sourced from .history/ snapshots; each point represents a generation timestamp
  - [x] AC-0156: If fewer than 2 snapshots exist, the chart shows a placeholder message "Generate the dashboard at least twice to see trends"
  - [x] AC-0157: Hovering a data point shows a tooltip with the date and Done/Total story count
DoneDate: 2026-03-30
Dependencies: US-0054

US-0294 (EPIC-0008): As a user, I want to view a cost trend chart showing AI spend over time, so that I can track budget burn rate.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0008-trends-snapshots
Acceptance Criteria:
  - [x] AC-0158: The Charts tab displays a new "AI Cost Over Time" line chart with dates on X-axis and cumulative AI spend ($) on Y-axis
  - [x] AC-0159: Data is sourced from .history/ snapshots; the line shows total spend to date
  - [x] AC-0160: If fewer than 2 snapshots exist, the chart shows the same placeholder as AC-0156
  - [x] AC-0161: Hovering a data point shows a tooltip with the date and total spend
DoneDate: 2026-03-30
Dependencies: US-0054

US-0057 (EPIC-0008): As a user, I want to view a coverage trend chart showing test coverage over time, so that I can verify coverage improvements are sustained.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0008-trends-snapshots
Acceptance Criteria:
  - [x] AC-0162: The Charts tab displays a new "Coverage Over Time" line chart with dates on X-axis and overall coverage % on Y-axis
  - [x] AC-0163: Data is sourced from .history/ snapshots; each point shows the overall coverage percentage from that snapshot
  - [x] AC-0164: A horizontal reference line at 80% is drawn to visualise the coverage target
  - [x] AC-0165: If fewer than 2 snapshots exist, the chart shows the placeholder message
DoneDate: 2026-03-30
Dependencies: US-0054

US-0058 (EPIC-0008): As a user, I want to view a velocity chart showing story points completed per release, so that I can predict future delivery dates.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0008-trends-snapshots
Acceptance Criteria:
  - [x] AC-0166: The Charts tab displays a new "Velocity" bar chart with release names on X-axis and total completed story points (Done) on Y-axis
  - [x] AC-0167: Points are summed from story estimates (L=5, M=3, S=1, XS=0.5) where status is Done
  - [x] AC-0168: If no stories have estimates, the chart shows a placeholder "Add estimates to stories to see velocity"
DoneDate: 2026-03-30
Dependencies: US-0054

US-0079 (EPIC-0008): As a user, I want to backfill historical trend data when no real snapshots exist, so that the Trends charts are useful from the first generation.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0247: A backfillHistory(options) function in tools/lib/historical-sim.js generates synthetic snapshots going back ~30 days from project start
  - [x] AC-0248: Backfill distributes actual costs proportionally across simulated time periods using average tokens per story estimate from Done stories
  - [x] AC-0249: The function is exported as a module and can be called programmatically
  - [x] AC-0250: The install.sh script prompts users "Would you like to estimate historical data? (y/n)" and runs backfillHistory() if yes
DoneDate: 2026-04-01
Dependencies: US-0054

US-0080 (EPIC-0008): As a user, I want the Trends charts to show bug count and risk trends over time, so that I can visualise defect and at-risk story trends.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/EPIC-0008-trends-snapshots
Acceptance Criteria:
  - [x] AC-0251: Trends tab displays an "Open Bugs Over Time" line chart sourced from .history/ snapshots
  - [x] AC-0252: Trends tab displays an "At-Risk Stories Over Time" line chart sourced from .history/ snapshots
  - [x] AC-0253: Trends tab displays a "Token Usage Over Time" stacked area chart showing input/output tokens over time
DoneDate: 2026-03-30
Dependencies: US-0054

US-0084 (EPIC-0008): As a user, I want the Trends charts to be visually polished, so that x-axis labels are readable, token values are abbreviated, grid lines work in dark mode, and the At-Risk chart is not misleadingly scaled.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0084-trends-ui-polish
Spec: docs/superpowers/specs/2026-04-08-trends-ui-dashboard-date-design.md
Plan: docs/superpowers/plans/2026-04-08-trends-ui-dashboard-date.md
Acceptance Criteria:
  - [x] AC-0264: X-axis shows ≤8 short date labels (M/D format) with no overlap across all 7 Trends charts
  - [x] AC-0265: Token chart y-axis shows abbreviated numbers (e.g., 45M not 45,000,000)
  - [x] AC-0266: Grid lines are subtle in dark mode (rgba(255,255,255,0.07)) and standard in light mode (#e2e8f0)
  - [x] AC-0267: At-Risk chart y-axis uses suggestedMax: 5 — never collapses to 0–1.0 scale
DoneDate: 2026-04-08
Dependencies: US-0054
```

---

## Epic — EPIC-0009: Budget Forecasting

```
EPIC-0009: Budget Forecasting
Description: Track burn rate and predict when budget exhausts. Alert when projected costs exceed thresholds. Help teams stay on budget by visualising spend velocity and forecasting future costs.
Release Target: Release 1.5
Status: Done
StartDate: 2026-04-08
DoneDate: 2026-04-27
Dependencies: EPIC-0008
```

---

## User Stories — EPIC-0009: Budget Forecasting

```
US-0059 (EPIC-0009): As a project manager, I want to set a total budget ceiling and per-epic budget limits, so that I can track spend against defined limits.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0169: plan-visualizer.config.json accepts a "budget" object with "totalUsd" (number) and "byEpic" (object mapping epicId to budget amounts)
  - [x] AC-0170: The dashboard displays a budget progress bar in the top bar showing "Spent $X / $Y Budget" with a percentage
  - [x] AC-0171: If total spend exceeds budget, the progress bar turns red and shows an warning icon
  - [x] AC-0172: Config validation warns if budget values are not positive numbers
DoneDate: 2026-04-01
Dependencies: None

US-0060 (EPIC-0009): As a project manager, I want to see a burn rate calculation (daily/weekly spend), so that I can predict when the budget will be exhausted.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0173: Using .history/ snapshots, calculate the average daily spend over the last 30 days (or available history)
  - [x] AC-0174: The Costs tab displays "Burn Rate: $X/day" and "Projected Exhaustion: Y days remaining" based on current spend velocity
  - [x] AC-0175: If burn rate is zero or negative (no recent spend), show "No recent spend data" instead of a projection
  - [x] AC-0176: A line on the Cost Trend chart extrapolates forward using the calculated burn rate, shown as a dotted line
DoneDate: 2026-04-01
Dependencies: US-0054, US-0059

US-0061 (EPIC-0009): As a project manager, I want to receive alerts when projected costs exceed configurable thresholds, so that I can take action before going over budget.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0177: Config accepts "budget.thresholds" as an array of percentage triggers (e.g., [50, 75, 90, 100])
  - [x] AC-0178: When spend crosses a threshold, a dismissible alert banner appears at the top of the dashboard: "Budget Alert: X% of budget consumed"
  - [x] AC-0179: Alert state is stored in localStorage so it doesn't reappear after being dismissed for the current generation
  - [x] AC-0180: Alerts are colour-coded: green (50%), amber (75%), red (90%+)
DoneDate: 2026-04-01
Dependencies: US-0059, US-0060

US-0062 (EPIC-0009): As a project manager, I want to see per-epic budget breakdown and remaining amounts, so that I can identify which epics are over/under budget.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0181: The Costs tab displays a per-epic budget table with columns: Epic ID, Budget, Spent, Remaining, % Used
  - [x] AC-0182: Rows are sorted by % Used descending (most over-budget first); epics without defined budgets are shown at the bottom with "—"
  - [x] AC-0183: Per-epic budget rows use the same accent colours as the epic swimlanes for visual consistency
DoneDate: 2026-04-01
Dependencies: US-0059

US-0063 (EPIC-0009): As a developer, I want to export a budget report as CSV, so that I can share financial status with stakeholders who don't use the dashboard.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0184: A "Export Budget CSV" button appears on the Costs tab
  - [x] AC-0185: Clicking downloads a CSV with columns: Date, Epic ID, Epic Title, Budget, Spent, Remaining, % Used, Burn Rate, Projected Exhaustion
  - [x] AC-0186: CSV includes all historical snapshots as rows for trend analysis in external tools
DoneDate: 2026-04-01
Dependencies: US-0060

US-0081 (EPIC-0009): As a project manager, I want the budget to automatically estimate Planned story costs and set total budget to actuals plus estimated, so that I don't have to manually configure budgets.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/EPIC-0009-budget-forecasting
Acceptance Criteria:
  - [x] AC-0254: computeBudgetMetrics() calculates average tokens per story estimate (XS, S, M, L, XL) from Done stories
  - [x] AC-0255: For each Planned story, estimated cost is calculated using average tokens × rates ($3/M input, $15/M output tokens)
  - [x] AC-0256: Total budget = actual spent + sum of estimated Planned story costs (auto-calculated if not manually configured)
  - [x] AC-0257: Per-epic budgets are estimated proportionally if not manually configured
DoneDate: 2026-04-01
Dependencies: US-0059, US-0079
```

---

## Epic — EPIC-0010: Risk Analytics

```
EPIC-0010: Risk Analytics
Description: More sophisticated risk scoring weighted by priority and severity. Risk trend chart over time. Predict project completion date based on velocity.
Release Target: Release 1.6
Status: Done
StartDate: 2026-04-19
DoneDate: 2026-04-19
Dependencies: EPIC-0009
```

---

## User Stories — EPIC-0010: Risk Analytics

```
US-0064 (EPIC-0010): As a project manager, I want stories to have a composite risk score based on priority, severity, and status, so that I can prioritise mitigation efforts.
Priority: High (P0)
Estimate: M
Status: Done
Branch: bugfix/BUG-0098-stale-open-status
Acceptance Criteria:
  - [x] AC-0187: Each story receives a risk score calculated as: (priorityWeight × 0.4) + (severityWeight × 0.3) + (statusWeight × 0.3)
  - [x] AC-0188: Priority weights: P0=4, P1=3, P2=2, P3=1; Severity weights (for bugs): Critical=4, High=3, Medium=2, Low=1; Status weights: Blocked=4, In Progress=3, Planned=2, To Do=1, Done=0
  - [x] AC-0189: The Hierarchy tab displays a risk badge (Low/Medium/High/Critical) on each story card based on score thresholds (0-1: Low, 1.1-2: Medium, 2.1-3: High, 3.1+: Critical)
  - [ ] AC-0190: Stories can be sorted by risk score descending in the Hierarchy tab
DoneDate: 2026-04-19
Dependencies: None

US-0065 (EPIC-0010): As a project manager, I want a risk trend chart showing aggregate risk over time, so that I can see if the project is becoming more or less risky.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: bugfix/BUG-0098-stale-open-status
Acceptance Criteria:
  - [x] AC-0191: The Charts tab displays a "Risk Trend" line chart with dates on X-axis and average risk score on Y-axis
  - [x] AC-0192: Data is sourced from .history/ snapshots; each point is the average risk score of all stories at that point in time
  - [ ] AC-0193: A horizontal reference line at 2.0 (High threshold) helps identify when risk crosses into critical territory
  - [x] AC-0194: If fewer than 2 snapshots exist, show placeholder message
DoneDate: 2026-04-19
Dependencies: US-0054, US-0064

US-0066 (EPIC-0010): As a project manager, I want to predict the project completion date based on current velocity, so that I can set realistic delivery expectations.
Priority: High (P0)
Estimate: M
Status: Done
Branch: bugfix/BUG-0098-stale-open-status
Acceptance Criteria:
  - [x] AC-0195: Using .history/ data, calculate weekly velocity as the average story points completed per week over the last 4 weeks
  - [x] AC-0196: Remaining story points = sum of estimates for all non-Done stories
  - [x] AC-0197: Projected completion = today + (remainingPoints / weeklyVelocity × 7 days)
  - [x] AC-0198: The dashboard displays "Estimated Completion: YYYY-MM-DD (based on N weeks of velocity data)" in the top bar
  - [x] AC-0199: If insufficient velocity data (< 2 weeks), show "Insufficient data for completion estimate"
DoneDate: 2026-04-19
Dependencies: US-0054, US-0058

US-0067 (EPIC-0010): As a project manager, I want to see an at-risk epic summary highlighting which epics are most likely to miss deadlines, so that I can focus rescue efforts.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: bugfix/BUG-0098-stale-open-status
Acceptance Criteria:
  - [x] AC-0200: Each epic receives an aggregate risk score = average of all story risk scores within that epic
  - [ ] AC-0201: The Hierarchy tab epic headers display a risk indicator (Low/Medium/High/Critical) matching the epic's aggregate score
  - [ ] AC-0202: Epics are sorted by risk score descending by default within each tab that shows epics
  - [ ] AC-0203: A filter allows showing only High/Critical risk epics
DoneDate: 2026-04-19
Dependencies: US-0064

US-0068 (EPIC-0010): As a project manager, I want to see a Monte Carlo simulation for completion date range, so that I can provide stakeholders with optimistic, likely, and pessimistic delivery dates.
Priority: Low (P2)
Estimate: L
Status: Planned
Branch:
Acceptance Criteria:
  - [ ] AC-0204: Using historical velocity data, run 1000 Monte Carlo iterations sampling from weekly velocity distribution
  - [ ] AC-0205: Display three completion dates: Optimistic (10th percentile), Likely (50th percentile), Pessimistic (90th percentile)
  - [ ] AC-0206: Show as a date range in the top bar: "Completion: Mar 15 — Apr 20 (likely Apr 1)"
  - [ ] AC-0207: If velocity data is insufficient (< 4 weeks), fall back to the simple projection from US-0066
Dependencies: US-0066

US-0169 (EPIC-0010): As a project manager, I want sort, filter, and threshold UI enhancements for risk analytics, so that I can quickly surface the highest-risk stories and epics in the Hierarchy tab.
Priority: Low (P2)
Estimate: M
Status: Done
Branch: feature/US-0169-hierarchy-risk-ui
Acceptance Criteria:
  - [x] AC-0601: Stories can be sorted by risk score descending in the Hierarchy tab (deferred from AC-0190)
  - [x] AC-0602: Risk trend chart shows a horizontal reference line at 2.0 (High threshold) (deferred from AC-0193)
  - [x] AC-0603: Hierarchy tab epic headers display a risk indicator badge matching the epic's aggregate risk score (deferred from AC-0201)
  - [x] AC-0604: Epics are sorted by risk score descending by default within tabs that show epics (deferred from AC-0202)
  - [x] AC-0605: A filter in the Hierarchy tab allows showing only High/Critical risk epics (deferred from AC-0203)
DoneDate: 2026-05-03
Dependencies: US-0064, US-0065, US-0067
```

---

## Epic — EPIC-0011: Search

```
EPIC-0011: Search
Description: Global search across all stories, bugs, and lessons. Quick jump to any item by ID.
Release Target: Release 1.7
Status: Done
StartDate: 2026-04-08
DoneDate: 2026-04-08
Dependencies: EPIC-0010
```

---

## User Stories — EPIC-0011: Search

```
US-0069 (EPIC-0011): As a user, I want a global search bar that searches across all content types, so that I can quickly find any story, bug, or lesson.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0069-global-search
Acceptance Criteria:
  - [x] AC-0208: A global search input appears in the sidebar (or top bar on mobile) with placeholder "Search stories, bugs, lessons..."
  - [x] AC-0209: Search indexes: story ID, title, description; bug ID, title, severity; lesson ID, rule, context
  - [x] AC-0210: Results appear in a dropdown as the user types (debounced 200ms); max 10 results shown
  - [x] AC-0211: Each result shows: type icon (story/bug/lesson), ID, title, and parent context (e.g., "in EPIC-0003")
  - [x] AC-0212: Clicking a result navigates to the relevant tab and scrolls to/expands the item
DoneDate: 2026-04-08
Dependencies: None

US-0070 (EPIC-0011): As a user, I want to jump directly to any item by typing its ID, so that I can quickly access known items without searching.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0069-global-search
Acceptance Criteria:
  - [x] AC-0213: Typing a known ID (e.g., "US-0042", "BUG-0015", "TC-0099") in the global search immediately shows that single result
  - [x] AC-0214: If the ID exists, the result is highlighted with a "Jump to" label
  - [x] AC-0215: Pressing Enter with a valid ID navigates directly to the item
  - [x] AC-0216: Invalid IDs show "No results found" rather than an empty dropdown
DoneDate: 2026-04-08
Dependencies: US-0069

US-0071 (EPIC-0011): As a user, I want search to support fuzzy matching, so that I can find items even with typos or partial matches.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0069-global-search
Acceptance Criteria:
  - [x] AC-0217: Search uses fuzzy matching (e.g., "stor" matches "story", "bug" matches all bugs)
  - [x] AC-0218: Results are sorted by relevance score (exact match > starts with > contains)
  - [x] AC-0219: Matched text portions are highlighted in results (e.g., "<strong>stor</strong>y")
DoneDate: 2026-04-08
Dependencies: US-0069

US-0072 (EPIC-0011): As a user, I want recent searches to be remembered, so that I can quickly re-run previous searches.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: feature/US-0069-global-search
Acceptance Criteria:
  - [x] AC-0220: The last 5 unique search queries are stored in localStorage under 'recentSearches'
  - [x] AC-0221: When the search input is focused but empty, show a "Recent Searches" section with clickable pills
  - [x] AC-0222: Clicking a recent search populates the input and runs the search
  - [x] AC-0223: A clear (×) button clears the recent searches list
DoneDate: 2026-04-08
Dependencies: US-0069
```

---

## Epic — EPIC-0012: Stakeholder View

```
EPIC-0012: Stakeholder View
Description: Simplified read-only view for non-technical stakeholders. Exportable summary report.
Release Target: Release 1.8
Status: Done
StartDate: 2026-04-22
DoneDate: 2026-04-28
Dependencies: EPIC-0011
```

---

## User Stories — EPIC-0012: Stakeholder View

```
US-0073 (EPIC-0012): As a project manager, I want a stakeholder-friendly view that hides technical details, so that non-technical team members can understand project status without confusion.
Priority: High (P0)
Estimate: M
Status: Done
Branch: claude/gifted-johnson-5e162a
Acceptance Criteria:
  - [x] AC-0224: A "Stakeholder" tab appears in the sidebar nav
  - [x] AC-0225: The tab shows a simplified layout: Progress tile, Milestones (epics), Risks, and Budget sections
  - [x] AC-0226: Technical elements are hidden: branch names, token counts, lesson IDs, bug fix branches, raw per-epic cost breakdowns
  - [x] AC-0227: Status labels use plain language: "In Progress" → "Being Worked On", "At Risk"/"Blocked" → "Needs Attention"
DoneDate: 2026-04-22
Dependencies: None

US-0074 (EPIC-0012): As a stakeholder, I want to see a high-level milestone progress view, so that I can understand which epics are on track.
Priority: High (P0)
Estimate: S
Status: Done
Branch: claude/gifted-johnson-5e162a
Acceptance Criteria:
  - [x] AC-0228: Each epic appears as a milestone row with: Epic ID (mono), Title, Status chip, Progress bar (% Done)
  - [x] AC-0229: Progress = Done stories / non-Retired stories for that epic
  - [x] AC-0230: Composite status: Complete (all done), On Track (any active), Needs Attention (blocked/open critical bug), Planned (all planned)
  - [x] AC-0231: Clicking an epic row expands to show story summaries with icons; clicking a story expands to show AC list
DoneDate: 2026-04-22
Dependencies: US-0073

US-0075 (EPIC-0012): As a stakeholder, I want to see a budget summary with simple traffic-light indicators, so that I can understand financial health at a glance.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: claude/gifted-johnson-5e162a
Acceptance Criteria:
  - [x] AC-0232: Summary bar Budget tile shows: traffic-light dot (green <50%, amber 50–80%, red >80%), Est. USD, AI spend USD
  - [x] AC-0233: Burn rate narrative: "At current pace, budget lasts N more weeks" rendered when budget configured
  - [x] AC-0234: Token counts, per-epic breakdowns, and raw cost fields hidden
DoneDate: 2026-04-22
Dependencies: US-0073, US-0060

US-0076 (EPIC-0012): As a project manager, I want to export a PDF summary report for stakeholders, so that I can share status via email without granting dashboard access.
Priority: High (P0)
Estimate: M
Status: Done
Branch: claude/gifted-johnson-5e162a
Acceptance Criteria:
  - [x] AC-0235: A sticky "Export PDF" bar appears at the bottom of the Stakeholder tab with a button and hint text
  - [x] AC-0236: Clicking calls window.print(); @media print shows only the stakeholder tab content
  - [x] AC-0237: Print CSS hides interactive chrome (sidebar, export bar, other tabs) for a clean output
  - [x] AC-0238: No library dependency — uses browser native print-to-PDF; html2pdf.js tracked as future roadmap
DoneDate: 2026-04-22
Dependencies: US-0073, US-0074, US-0075

US-0077 (EPIC-0012): As a stakeholder, I want to subscribe to weekly email digests, so that I receive updates without accessing the dashboard.
Priority: Low (P2)
Estimate: L
Status: Planned
Branch:
Acceptance Criteria:
  - [ ] AC-0239: A "Subscribe to Updates" form in the Stakeholder View accepts an email address
  - [ ] AC-0240: Email subscriptions are stored in a JSON file (e.g., stakeholders.json) in the project
  - [ ] AC-0241: A new script (tools/email-digest.js) generates a plain-text or HTML email summary from the latest .history/ snapshot
  - [ ] AC-0242: The script can be run manually or via cron; it outputs an email-ready HTML fragment (not a full dashboard)
Dependencies: US-0054, US-0076

US-0078 (EPIC-0012): As a developer, I want to password-protect the stakeholder view, so that sensitive project data is not exposed to unintended audiences.
Priority: Medium (P1)
Estimate: S
Status: Planned
Branch:
Acceptance Criteria:
  - [ ] AC-0243: plan-visualizer.config.json accepts a "stakeholderPassword" string field
  - [ ] AC-0244: When set, accessing the dashboard prompts for a password; stakeholder view is only accessible after authentication
  - [ ] AC-0245: Password is hashed (bcrypt) or compared client-side (simpler for static deployment)
  - [ ] AC-0246: The regular dashboard view remains accessible without password; only stakeholder view requires it
Dependencies: US-0073
```

```

US-0056 (EPIC-0024): As a user, I want to filter trend charts by date range, so that I can focus on specific time periods.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0056-trends-date-range
DoneDate: 2026-05-03
Acceptance Criteria:

- [x] AC-0606: A From and To date input appear in the Trends filter bar beside the preset buttons
- [x] AC-0607: Selecting a date range filters all trend charts to snapshots within that window
- [x] AC-0608: Clicking a preset button (All/90d/30d/7d) clears the date inputs and restores count-based slicing
- [x] AC-0609: Date range selection persists in localStorage and is restored on next page load
- [x] AC-0610: The chart-velocity-weekly chart is excluded from date-range filtering
      Dependencies: US-0055

```

```

US-0292 (EPIC-0008): As a user, I want to see velocity metrics in the trends, so that I can predict project completion and budget burn rate.
Priority: Medium (P1)
Estimate: S
Status: Planned
Branch:
Acceptance Criteria:

- [ ] AC-0168: Velocity chart shows stories completed per session/week
- [ ] AC-0169: Average velocity (stories per session) displayed as a dashed reference line
- [ ] AC-0170: Projected completion date calculated based on remaining stories and average velocity
      Dependencies: US-0055

```

```

US-0293 (EPIC-0008): As a user, I want snapshot storage to be managed automatically, so that old snapshots don't accumulate indefinitely.
Priority: Low (P2)
Estimate: S
Status: Planned
Branch:
Acceptance Criteria:

- [ ] AC-0171: Config option snapshots.retainDays (default: 90) deletes snapshots older than N days
- [ ] AC-0172: Config option snapshots.maxCount (default: 100) limits total snapshot count, keeping most recent
- [ ] AC-0173: Cleanup runs on each generate-plan.js execution
      Dependencies: US-0054

```

---

## Epic — EPIC-0024: Backlog Closure

```

EPIC-0024: Backlog Closure
Description: Ships deferred stories US-0056 (Trends date-range), US-0169 (Hierarchy risk UI), US-0116 (lap history), US-0117 (telemetry + animation) before EPIC-0025 begins.
Release Target: Release 2.1
Status: In Progress
StartDate: 2026-05-03
DoneDate:
Dependencies: EPIC-0008, EPIC-0010, EPIC-0019

```

---

## User Stories — EPIC-0024: Backlog Closure

```

US-0170 (EPIC-0024): As a developer, I want artefact ID sequences to support more than 9,999 entries, so that the project tracking system does not hit an artificial ceiling as the codebase grows.
Priority: Low (P2)
Estimate: XS
Status: Done
Branch: feature/US-0170-id-regex-variable-length
DoneDate: 2026-05-05
Acceptance Criteria:

- [x] AC-0611: All parser regexes updated from \d{4} to \d+ (parse-bugs.js, parse-release-plan.js, parse-test-cases.js, parse-lessons.js, render-utils.js normalizeStoryRef, compute-risk.js \_normalizeRef)
- [x] AC-0612: ID_REGISTRY.md format note updated — zero-padding is cosmetic/optional beyond 4 digits
- [x] AC-0613: Existing 4-digit IDs are unchanged and remain valid
- [x] AC-0614: A new ID assigned beyond 9999 renders correctly in the dashboard (e.g. AC-10000 displays without truncation)
      Dependencies: None

```

---

## Epic — EPIC-0025: GitHub Issues Sync

```

EPIC-0025: GitHub Issues Sync
Description: Optional bidirectional sync between BUGS.md/RELEASE_PLAN.md and a GitHub repository's Issues. Enabled via plan-visualizer.config.json and configured through a Settings tab in plan-status.html.
Release Target: Release 2.2
Status: Planned
StartDate:
DoneDate:
Dependencies: EPIC-0024

```

---

## User Stories — EPIC-0025: GitHub Issues Sync

```

US-0171 (EPIC-0025): As a developer, I want BUGS.md to sync bidirectionally with GitHub Issues, so that bug tracking stays consistent across both systems.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0171-github-sync-engine
DoneDate: 2026-05-05
Acceptance Criteria:

- [x] AC-0615: sync-github.js CLI runs without error when GITHUB_TOKEN is set and config.github.enabled is true
- [x] AC-0616: --dry-run flag prints planned changes without modifying any files or calling the GitHub API
- [x] AC-0617: A new BUG entry with no GH Issue field creates a GitHub Issue with correct title, labels, and body
- [x] AC-0618: A BUG marked Fixed closes the linked GitHub Issue
- [x] AC-0619: A GitHub Issue closed externally updates the matching BUG status to Fixed in BUGS.md
- [x] AC-0620: A GitHub Issue with a defaultLabels label and no matching BUG entry creates a new BUG entry in BUGS.md with an allocated BUG ID
- [x] AC-0621: docs/github-sync-state.json is written after every sync run with correct summary counts
- [x] AC-0622: If GITHUB_TOKEN is absent, sync is skipped with a warning and generate-plan.js exits 0
      Dependencies: US-0170

```

```

US-0172 (EPIC-0025): As a developer, I want a Settings tab in plan-status.html to configure and monitor GitHub sync, so that I can manage the feature without editing config files manually.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0172-settings-panel
DoneDate: 2026-05-05
Acceptance Criteria:

- [x] AC-0623: A Settings tab appears in the plan-status.html sidebar
- [x] AC-0624: Settings tab renders current config.github values embedded at generation time
- [x] AC-0625: Copy config JSON button copies the JSON block to the clipboard
- [x] AC-0626: Last sync summary (date, created, closed counts) is displayed when github-sync-state.json exists
- [x] AC-0627: A warning badge appears on the Settings tab icon when lastError is non-null
- [x] AC-0628: Token status shows Set or Not set based on the generation-time flag; the token value is never rendered
      Dependencies: US-0171

```

```

US-0173 (EPIC-0025): As a developer, I want RELEASE_PLAN.md stories to optionally sync with GitHub Issues, so that story progress is visible in the GitHub Issues board.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: feature/US-0173-github-story-sync
DoneDate: 2026-05-05
Acceptance Criteria:

- [x] AC-0629: When syncStories is true, new US entries without GH Issue create GitHub Issues
- [x] AC-0630: When a US reaches Status Done, the linked GitHub Issue is closed
- [x] AC-0631: syncStories defaults to false — story sync is entirely opt-in
      Dependencies: US-0171

```

---

## Epic — EPIC-0026: Memory Token Optimisation

```

EPIC-0026: Memory Token Optimisation
Description: Improve the developer experience around claude-mem. Two tracks: (1) reduce token cost of loading MEMORY.md and linked topic files into context (compact mode + staleness archive); (2) integrate the live claude-mem worker dashboard with the agentic SDLC dashboard so memory activity is visible alongside pipeline state.
Release Target: TBD
Status: Planned
StartDate:
DoneDate:
Dependencies: None

```

## User Stories — EPIC-0026: Memory Token Optimisation

```

US-0175 (EPIC-0026): As a developer, I want a --compact flag on the memory system that produces a trimmed version of MEMORY.md and topic files, so that I can reduce the token overhead of memory injection in token-sensitive sessions.
Priority: Low (P3)
Estimate: M
Status: Planned
Branch: feature/US-0175-memory-token-optimisation
Acceptance Criteria:

- [ ] AC-0635: Running the compact command produces a MEMORY.compact.md that contains only the one-line index entries from MEMORY.md (no topic file content inlined)
- [ ] AC-0636: Memories older than a configurable staleness threshold (default: 90 days, based on file mtime) are moved to a MEMORY.archive.md and removed from the active index
      Dependencies: None

```

```

US-0176 (EPIC-0026): As a developer running the agentic SDLC dashboard, I want a live link to the local claude-mem worker dashboard so I can correlate agent pipeline activity with memory observations being captured in real time.
Priority: Low (P3)
Estimate: S
Status: Done
Branch: bugfix/BUG-0254-0257-dashboard-ux-and-data-issues
DoneDate: 2026-05-10
Acceptance Criteria:

- [x] AC-0637: Agentic dashboard sidebar shows a "MEMORY" widget when claude-mem is detected (~/.claude-mem/settings.json exists at generate time), with a "view live →" link to http://${CLAUDE_MEM_WORKER_HOST}:${CLAUDE_MEM_WORKER_PORT} (defaults: 127.0.0.1:37701)
- [x] AC-0638: Widget shows observation count from claude-mem.db when accessible; falls back to "live" status indicator when DB read fails
- [x] AC-0639: Widget is hidden when claude-mem is not installed (no settings.json present); no errors thrown
      Dependencies: None (claude-mem detection is independent of EPIC-0026 US-0175)

```

```

US-0177 (EPIC-0026): As a developer adopting PlanVisualizer, I want install.sh and update.sh to detect and offer to install/upgrade superpowers and claude-mem so I can wire up both optional plugins without separate manual steps.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/plugin-install-integration
DoneDate: 2026-05-10
Acceptance Criteria:

- [x] AC-0640: install.sh §0 detects superpowers, fetches latest release tag from the GitHub API, prompts to upgrade if a newer version is available, and exits 0 on either install or upgrade y-path
- [x] AC-0641: install.sh §0.1 detects claude-mem via ~/.claude-mem/settings.json; runs `npx claude-mem install` (interactive) when not installed; shows version when installed
- [x] AC-0642: update.sh §0 mirrors install.sh §0 with [update] prefix
- [x] AC-0643: update.sh §0.1 runs `npx claude-mem update` when claude-mem is installed; prompts to install otherwise
- [x] AC-0644: README "Optional Plugins" section under Prerequisites documents both plugins; Updating section notes plugin checks
      Dependencies: None

```

```

US-0178 (EPIC-0026): As a maintainer running the memory layout migration, I want a single `tools/memory.js migrate-commit` command that runs the migration, patches CLAUDE.md, runs tests, commits, and optionally creates a PR — so PR B is reproducible and gated rather than a manual three-step ritual.
Priority: Low (P3)
Estimate: M
Status: Planned
Branch: feature/US-0178-memory-migrate-commit
Acceptance Criteria:

- [ ] AC-0645: New `tools/memory.js migrate-commit` subcommand orchestrates pre-flight checks → `migrate` → CLAUDE.md patch → `npx jest` → `validate` → `git add` (only memory paths) → `git commit` with templated message including counts
- [ ] AC-0646: `--push` flag adds `git push -u origin <branch>` after commit; `--pr` flag adds `gh pr create` with auto-discovered PR-A reference (via `gh pr list --search "feature/US-0175 in:head"`)
- [ ] AC-0647: `--dry` prints every operation (including unified diff of proposed CLAUDE.md changes and full commit message) without writing
- [ ] AC-0648: CLAUDE.md patcher is AST-style (find `## Mandatory Session Startup` heading, insert templated bullet at known position; renumber subsequent items; for Session Close Checklist, replace the canonical "MEMORY.md updated with new learnings" checkbox with 4 nested lines)
- [ ] AC-0649: Idempotency — when CLAUDE.md already contains the spec marker string, patcher is a no-op; when `docs/memory/topics/` exists and is non-empty, command aborts unless `--force`
- [ ] AC-0650: Abort safely on dirty working tree, on `develop`/`main` branch, on test failures, on validate drift, on patcher detecting an edited Session Close Checklist (not matching canonical text); commit never lands when any abort fires
      Dependencies: US-0175 (PR A merged)

```

```

US-0179 (EPIC-0026): As a developer using the subagent-driven pipeline, I want the memory system to recommend the appropriate model for each task based on topic complexity signals, so I don't have to manually decide between haiku/sonnet/opus for every dispatch.
Priority: Low (P3)
Estimate: M
Status: Planned
Branch: feature/US-0179-memory-model-optimisation
Acceptance Criteria:

- [ ] AC-0651: Each topic file optionally includes a `<!-- complexity: low|medium|high -->` comment on its second line; `readEntries` surfaces this as a `complexity` field on each entry
- [ ] AC-0652: New `tools/memory.js suggest-model --task "<brief description>"` subcommand reads all topic files, matches task keywords against topic titles and content, returns a recommended model (`haiku|sonnet|opus`) with a brief justification listing which topics were matched and what drove the decision
- [ ] AC-0653: `renderIndex` includes a `Complexity` column in the compact MEMORY.md listing per topic (e.g. `[Project Identity](path) · 2026-03-09 · low`) so a session can scan complexity at a glance before choosing a model
- [ ] AC-0654: CLAUDE.md updated to reference `npm run memory:suggest-model -- --task "..."` as a pre-task step for choosing the right model in agent workflows
      Dependencies: US-0175 (PR A merged)

```

---

## Epic — EPIC-0027: Data Store Architecture Assessment

```

EPIC-0027: Data Store Architecture Assessment
Description: Structured markdown files (RELEASE_PLAN.md, BUGS.md, TEST_CASES.md, AI_COST_LOG.md, MEMORY.md) are the current data store. Assess whether migrating to a proper data store (SQLite, JSON, or a hybrid) would reduce parse complexity, improve query performance, and unlock richer analytics — and produce a concrete recommendation with a migration plan or a justified decision to stay on markdown.
Release Target: TBD
Status: Planned
StartDate:
DoneDate:
Dependencies: None

```

## User Stories — EPIC-0027: Data Store Architecture Assessment

```

US-0181 (EPIC-0027): As a project maintainer, I want a documented assessment of replacing structured markdown files with an alternative data store, so that I can make an informed architectural decision before the project scales further.
Priority: Low (P3)
Estimate: L
Status: Planned
Branch: feature/US-0181-data-store-assessment
Acceptance Criteria:

- [ ] AC-0659: Assessment document at `docs/architecture/data-store-assessment.md` covering: (1) current markdown schema surface (tables, parse time, query patterns), (2) candidate alternatives (SQLite via better-sqlite3, JSON sidecar files, DuckDB, PostgreSQL), (3) pros/cons matrix for each candidate against the criteria: parse performance, query flexibility, git-diffability, zero-dependency install, schema evolution, multi-agent concurrency safety
- [ ] AC-0660: Assessment includes benchmarks — parse time of current RELEASE_PLAN.md (≈3,000 lines) vs equivalent SQLite query; median generate-plan.js wall time with and without proposed store
- [ ] AC-0661: Assessment concludes with a clear recommendation (migrate or stay) with justification; if "migrate", includes a phased migration plan (which files first, backward-compat strategy, rollback path); if "stay", lists the specific thresholds that would trigger a future reassessment
- [ ] AC-0662: Assessment reviewed and approved by project owner before any migration work begins
      Dependencies: None

```

---

## Standalone Stories

```

US-0085 (EPIC-0013): As a user, I want the agentic dashboard footer to show the full date and time of the last generation, so that I know how fresh the data is.
Priority: Medium (P1)
Estimate: XS
Status: Done
Branch: feature/US-0084-trends-ui-polish
Spec: docs/superpowers/specs/2026-04-08-trends-ui-dashboard-date-design.md
Plan: docs/superpowers/plans/2026-04-08-trends-ui-dashboard-date.md
DoneDate: 2026-04-08
Acceptance Criteria:

- [x] AC-0268: Footer shows "Last refreshed: [date and time]", e.g. "Last refreshed: Apr 8, 2026, 04:32 PM"
- [x] AC-0269: Date/time uses en-US locale with month (short), day, year, hour, minute, hour12 format
      Dependencies: None

```

```

US-0086 (EPIC-0011): As a user, I want the Bugs, Traceability, and Lessons tabs to have a search/filter bar so I can quickly find entries without scrolling through all items.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: develop
DoneDate: 2026-04-08
Acceptance Criteria:

- [x] AC-0270: Bugs tab filter bar shows Epic, Status, and Severity dropdowns plus text search
- [x] AC-0271: Traceability and Lessons tabs show the shared text search box in the filter bar
- [x] AC-0272: Filter bar Clear button resets all filters including the new bug epic/severity dropdowns
- [x] AC-0273: Bug cards and lesson cards include data-severity attribute enabling severity filter to work on card view
      Dependencies: US-0069

```

```

US-0087 (EPIC-0015): As a user, I want the Plan Visualizer topbar buttons to use the same pill style as the Agentic Dashboard so both pages feel visually consistent.
Priority: Low (P2)
Estimate: XS
Status: Done
Branch: develop
DoneDate: 2026-04-08
Acceptance Criteria:

- [x] AC-0274: Topbar buttons use rounded pill shape (border-radius: 20px) with semitransparent fill matching Agentic Dashboard btn-header style
- [x] AC-0275: About button shows ℹ️ icon prefix; Agent Dashboard link shows ← Agentic Dashboard
- [x] AC-0276: Theme toggle shows "☀️ Light" or "🌙 Dark" text instead of a bare symbol
      Dependencies: US-0085

```

```

---

### Epic 13: Agentic SDLC Pipeline & Live Dashboard

```

EPIC-0013: Agentic SDLC Pipeline & Live Dashboard
Description: The orchestration framework, agent roster, multi-platform spawn helper, concurrency safety utilities, live HTML dashboard, sdlc-status schema, and plan visualizer that powered the agentic build of the CTC-Mobile-Wishlist POC and now ship as features of PlanVisualizer.
Release Target: Tooling (internal)
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-27
Dependencies: None

```

```

US-0088 (EPIC-0013): As a pipeline engineer, I want a documented agent roster and orchestration framework with named roles, icons, and prompt templates, so that any team member can understand and extend the agentic pipeline.
Priority: High
Estimate: M
Status: Done
Branch: develop
DoneDate: 2026-04-13
Dependencies: None
Acceptance Criteria:

- [x] AC-0277: agents.config.json exists as the single source of truth, defining name, role, icon, color, and instructionFile for each agent
- [x] AC-0278: Nine agent roles are defined — Conductor (DM), Compass (PO), Keystone (Architect), Lens (Reviewer), Palette (UI Designer), Forge (BE Dev), Pixel (FE Dev), Sentinel (Functional Tester), Circuit (Automation Tester)
- [x] AC-0279: Each agent has a dedicated instruction file in docs/agents/ with mandatory startup steps, responsibilities, and tool instructions
- [x] AC-0280: docs/AGENT_PLAN.md documents the full 6-phase pipeline (Blueprint → Architect → Build → Integration → Test → Polish) with phase entry/exit criteria, the PR review lifecycle, BLOCK recovery protocol, and execution mode options

```

```

TASK-0042 (US-0088): Create agents.config.json with 9 agent definitions and dashboard/orchestrator metadata
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Single JSON file; agents map, dashboard branding block, orchestrator.dmAgent/reviewer/avatarGrid; loaded by spawn.js, generate-dashboard.js, process-avatars.js, and init-sdlc-status.js

```

```

TASK-0043 (US-0088): Write 9 agent instruction files in docs/agents/ with roles, responsibilities, and prompt templates
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: DM_AGENT.md, PO_AGENT.md, ARCHITECT_AGENT.md, CODE_REVIEWER_AGENT.md, UI_DESIGNER_AGENT.md, BE_DEV_AGENT.md, FE_DEV_AGENT.md, FUNCTIONAL_TESTER_AGENT.md, AUTOMATION_TESTER_AGENT.md

```

```

TASK-0044 (US-0088): Write docs/AGENT_PLAN.md — 6-phase pipeline, PR/review flow, BLOCK recovery, execution modes, concurrency safety rules, and config-driven setup guide
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Covers sequential, parallel, Agent-tool delegation, and spawn helper execution modes; references all concurrency utilities

```

```

US-0089 (EPIC-0013): As a pipeline engineer, I want a CLI spawn helper that generates correct launch commands for any supported AI coding platform, so that agents can be started consistently across environments without manual prompt assembly.
Priority: High
Estimate: M
Status: Done
Branch: develop
DoneDate: 2026-04-13
Dependencies: US-0088
Acceptance Criteria:

- [x] AC-0281: orchestrator/spawn.js supports --list-platforms, --list-agents, --agent <name>, and --print-all flags
- [x] AC-0282: Seven platform adapters exist for claude-code, codex-cli, gemini-cli, aider, codemie, elitea, and opencode
- [x] AC-0283: spawn.js loads all agent definitions from agents.config.json — no hardcoded agent data in the script
- [x] AC-0284: Running --print-all outputs a complete prompt block for every agent on the detected platform
- [x] AC-0285: Running --agent <name> outputs a ready-to-paste launch command with the agent's instruction file path resolved

```

```

TASK-0045 (US-0089): Implement orchestrator/spawn.js with CLI flag parsing and dynamic agent/platform resolution from agents.config.json
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Reads agents.config.json; delegates to adapter modules; supports all 4 CLI flags; prints platform-specific spawn syntax

```

```

TASK-0046 (US-0089): Implement 7 platform adapter modules in orchestrator/adapters/ (claude-code.js, codex-cli.js, gemini-cli.js, aider.js, codemie.js, elitea.js, opencode.js)
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Each adapter exports formatSpawnCommand(agent, config); adapters differ in flag syntax and instruction file handling

```

```

US-0090 (EPIC-0013): As a pipeline engineer, I want atomic file utilities for shared state during parallel agent execution, so that simultaneous agents cannot corrupt shared pipeline files.
Priority: High
Estimate: M
Status: Done
Branch: develop
DoneDate: 2026-04-13
Dependencies: US-0088
Acceptance Criteria:

- [x] AC-0286: orchestrator/file-lock.js provides withLock() and withLockSync() using mkdir-based locking with configurable stale timeout
- [x] AC-0287: orchestrator/atomic-write.js provides atomicReadModifyWriteJson() for safe concurrent JSON mutation, atomicAppend() for locked log appends, and reserveId() for race-free ID allocation
- [x] AC-0288: orchestrator/git-safe.js provides safePush() with exponential backoff (4 retries) and checkOverlap() to detect conflicting file edits across parallel branches before merging
- [x] AC-0289: All shared pipeline files (sdlc-status.json, progress.md, BUGS.md, ID_REGISTRY.md, AI_COST_LOG.md) are protected by these utilities in agent instruction files

```

```

TASK-0047 (US-0090): Implement orchestrator/file-lock.js — mkdir-based mutual exclusion with stale lock detection and configurable retry backoff
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Uses fs.mkdirSync as atomic lock primitive; stale detection via mtime; exposes withLock(path, fn) and withLockSync(path, fn)

```

```

TASK-0048 (US-0090): Implement orchestrator/atomic-write.js — atomicReadModifyWriteJson, atomicAppend, reserveId backed by file-lock.js
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: atomicReadModifyWriteJson parses, calls transform fn, writes back atomically; reserveId reads ID_REGISTRY, increments, writes back; atomicAppend acquires lock before fs.appendFileSync

```

```

TASK-0049 (US-0090): Implement orchestrator/git-safe.js — safePush with retry/backoff and checkOverlap for parallel branch conflict detection
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: safePush wraps git push; retries on exit code 1 with pull-rebase; checkOverlap diffs two branches and reports overlapping file paths

```

```

US-0091 (EPIC-0013): As a pipeline engineer, I want a self-contained HTML dashboard that visualises real-time phase progress, agent statuses, and delivery metrics, so that I can monitor the agentic build at a glance without reading JSON.
Priority: High
Estimate: L
Status: Done
Branch: develop
DoneDate: 2026-04-13
Dependencies: US-0088, US-0092
Acceptance Criteria:

- [x] AC-0290: tools/generate-dashboard.js reads sdlc-status.json and agents.config.json and emits a self-contained docs/dashboard.html with no external dependencies
- [x] AC-0291: Dashboard displays the 6-phase pipeline as a visual flow with per-phase completion status (planned/in-progress/done/blocked)
- [x] AC-0292: Dashboard shows a status card per agent with icon, role, current status (idle/active/done/blocked), and active task label; icons and colours are driven by agents.config.json
- [x] AC-0293: Dashboard shows a metrics panel: stories done/total, tasks done/total, tests passed, code coverage percentage, and open bug count
- [x] AC-0294: Dashboard auto-refreshes every 30 seconds via JS interval; skips reload when a modal is open
- [x] AC-0295: Dashboard plays distinct audio tones and surfaces browser notifications when a phase completes, an agent transitions to blocked, or a new critical bug is opened; alert toggle persists via localStorage
- [x] AC-0296: All dashboard branding (title, subtitle, footer, primary colour, author, repo URL) is driven by the dashboard section of agents.config.json — no hardcoded project values in the generator
- [x] AC-0297: npm run dashboard runs a one-shot generation; npm run dashboard:watch re-generates on every sdlc-status.json change

```

```

TASK-0050 (US-0091): Implement tools/generate-dashboard.js — reads sdlc-status.json + agents.config.json, renders phase pipeline, agent cards, metrics panel, and alert triggers into a single self-contained HTML file
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Generator; getDashboardMeta() reads branding from config; 30s JS-based reload (skips when modal open); all CSS/JS inlined; audio context for tone alerts

```

```

TASK-0051 (US-0091): Add config-driven branding layer to generate-dashboard.js — title, subtitle, footer, primaryColor, author, authorTitle, repoUrl all sourced from agents.config.json dashboard block
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: getDashboardMeta() falls back to package.json name only when config is absent

```

```

TASK-0052 (US-0091): Add audio alert and browser notification system to generated dashboard — distinct tones for phase-complete, agent-blocked, and bug-opened events
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Web Audio API oscillator tones; Notification API with on/off toggle persisted in localStorage; event detection compares previous vs current sdlc-status.json on each poll cycle; tested via docs/alert-test.html

```

```

US-0092 (EPIC-0013): As a pipeline engineer, I want a typed sdlc-status.json schema and an initialiser script, so that any new project can bootstrap a clean dashboard state from agents.config.json in a single command.
Priority: Medium
Estimate: S
Status: Done
Branch: develop
DoneDate: 2026-04-13
Dependencies: US-0088
Acceptance Criteria:

- [x] AC-0298: docs/sdlc-status.json schema captures currentPhase, phases array (each with id, name, status, stories), agents map (each with status, currentTask), and metrics (storiesDone, tasksTotal, testsPassed, coveragePercent, bugsOpen)
- [x] AC-0299: tools/init-sdlc-status.js generates a valid sdlc-status.json from agents.config.json with all agents initialised to idle and all phases to planned
- [x] AC-0300: npm run init:status runs the initialiser; subsequent npm run dashboard immediately renders a blank but valid dashboard

```

```

TASK-0053 (US-0092): Implement tools/init-sdlc-status.js — generates docs/sdlc-status.json from agents.config.json, producing all phases planned and all agents idle
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: Reads agents.config.json; writes sdlc-status.json; idempotent — safe to re-run; does not overwrite if --no-overwrite flag is passed

```

```

US-0093 (EPIC-0013): As a pipeline engineer, I want a plan visualizer that renders epic and story progress from RELEASE_PLAN.md as a navigable HTML page, so that stakeholders can track delivery status without reading raw markdown.
Priority: Medium
Estimate: M
Status: Done
Branch: develop
DoneDate: 2026-04-13
Dependencies: None
Acceptance Criteria:

- [x] AC-0301: tools/generate-plan.js parses RELEASE_PLAN.md and emits a self-contained docs/plan-status.html
- [x] AC-0302: Plan visualizer shows all epics with story and task counts, grouped by Done / In Progress / To Do
- [x] AC-0303: Each story row shows its ID, title, status badge, estimate, and linked acceptance criteria completion ratio
- [x] AC-0304: npm run plan:generate runs a one-shot generation; npm run plan:watch re-generates on RELEASE_PLAN.md changes
- [x] AC-0305: plan-status.html is fully self-contained — no external CSS, JS, or font dependencies

```

```

TASK-0054 (US-0093): Implement tools/generate-plan.js — parses RELEASE_PLAN.md fenced blocks, extracts epics/stories/tasks/ACs, and renders docs/plan-status.html with status grouping and progress bars
Type: Dev
Assignee: Agent
Status: Done
Branch: develop
Notes: tools/lib/parse-release-plan.js handles markdown parsing; requires (EPIC-XXXX) in US headers to associate stories; stories without an epic tag are excluded from grouping

```

---

## Epic — EPIC-0014: Follow-Up Changes

```

EPIC-0014: Follow-Up Changes
Description: Planned and in-progress work that was added after its original epic was marked Done. Collects follow-up stories to preserve the integrity of completed epics.
Release Target: Backlog
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-27
Dependencies: None

```

---

## User Stories — EPIC-0014: Follow-Up Changes

```

US-0083 (EPIC-0014): As a developer, I want all GitHub Actions steps to use Node.js 24-compatible action versions, so that no deprecation warnings appear in CI runs after June 2, 2026.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0083-actions-node24-upgrade
DoneDate: 2026-04-17
Acceptance Criteria:

- [x] AC-0262: actions/checkout updated to v5 (or later) in plan-visualizer.yml
- [x] AC-0263: actions/setup-node updated to v5 (or later) in plan-visualizer.yml
      Dependencies: None

```

```

US-0108 (EPIC-0014): As a Conductor agent, I want a CLI tool to update docs/sdlc-status.json at each pipeline phase transition, so that the agentic dashboard stays live without manual JSON editing and without each sub-agent needing to understand the file schema.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0108-sdlc-status-updater
DoneDate: 2026-04-14
Acceptance Criteria:

- [x] AC-0334: `tools/update-sdlc-status.js` exposes 10 commands (agent-start, agent-done, review, test-pass, test-fail, coverage, story-start, story-complete, phase, log) with --flag parsing
- [x] AC-0335: Uses `atomicReadModifyWriteJson` from orchestrator/atomic-write for safe concurrent updates
- [x] AC-0336: Canonical phase definitions (name, agents, deliverables) auto-seeded when phase handler auto-expands the phases array
- [x] AC-0337: Log array is trimmed to last 200 entries to prevent unbounded growth
- [x] AC-0338: DM_AGENT.md updated with the command table replacing the manual JSON-edit instructions
- [x] AC-0339: Unit tests cover all 10 command handlers (17 tests in tests/unit/update-sdlc-status.test.js)
      Dependencies: EPIC-0013

```

```

US-0109 (EPIC-0014): As a user switching between the Plan Visualizer and Agentic SDLC dashboards, I want both About modals to share the same layout so I can easily find project metadata in either view.
Priority: Medium (P1)
Estimate: XS
Status: Done
Branch: feature/US-0109-agentic-about-modal-parity
DoneDate: 2026-04-14
Acceptance Criteria:

- [x] AC-0340: Agentic Dashboard About modal has "This Project" section with Name, Version, Branch, Build+commit (matches plan-status)
- [x] AC-0341: Agentic Dashboard About modal has "Dashboard Tool" section identifying it as "Agentic SDLC Dashboard" + showing Generated by tool name/version + Generated at timestamp
- [x] AC-0342: Title and subtitle use DASH_META.title/subtitle from agents.config.json (configurable per project)
- [x] AC-0343: Author attribution (if present in agents.config.json) renders as a centered footer line below the metadata
      Dependencies: US-0108

```

```

US-0174 (EPIC-0014): As a developer, I want a dedicated PR Status tab in plan-status.html showing open pull requests, CI check results, and deployment history, so that I can monitor GitHub activity in full detail without leaving the dashboard.
Priority: Low (P3)
Estimate: M
Status: Planned
Branch: feature/US-0174-pr-status-tab
Acceptance Criteria:

- [ ] AC-0632: A "GitHub" tab appears in the sidebar when github.enabled = true and GITHUB_TOKEN is set
- [ ] AC-0633: The tab lists all open PRs with title, PR number (linked), CI check status (pass/fail/pending), review count, and age
- [ ] AC-0634: A deployment history section shows the last 5 deployments with environment, status, sha/tag, and timestamp
      Dependencies: US-0171, US-0172, US-0173

```

```

US-0180 (EPIC-0014): As the Conductor and each specialist agent in the agentic SDLC pipeline, I want to select the appropriate LLM model (haiku/sonnet/opus) based on task complexity at dispatch time, so that routine tasks use cheaper/faster models and only high-complexity decisions escalate to more capable models.
Priority: Medium (P1)
Estimate: M
Status: Planned
Branch: feature/US-0180-agent-model-selection
Acceptance Criteria:

- [ ] AC-0655: Each agent instruction file in `docs/agents/` gains a `## Model Selection` section that maps task type to recommended model tier (e.g. "code review → sonnet", "simple grep/read → haiku", "architecture decision → opus"); the DM_AGENT reads this section before dispatching
- [ ] AC-0656: `docs/agents/DM_AGENT.md` updated with a model-selection decision table covering all 9 specialist agents and common dispatch scenarios (story-start, code review, test execution, bug triage, release prep)
- [ ] AC-0657: `tools/update-sdlc-status.js` gains a `dispatch-model` command that the Conductor calls to log which model was selected for a given dispatch, surfacing model-spend attribution in the agentic dashboard's Agent Workload section
- [ ] AC-0658: Agentic dashboard Agent Workload widget shows model tier (H/S/O badge) alongside each agent's active/idle status
      Dependencies: US-0108

```

```

EPIC-0015: UI Review and Redesign
Description: Editorial Operations Dashboard aesthetic pass. Promotes PlanVisualizer from "generic utility dashboard" to a refined, information-dense interface with display typography, semantic badge tokens, shadow-based cards, zebra-striped tables, and per-tab polish across Hierarchy, Kanban, Traceability, Status, Trends, Costs, Bugs, and Lessons.
Release Target: Release 1.9
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-18
Dependencies: EPIC-0007

```

---

## User Stories — EPIC-0015: UI Review and Redesign

```

US-0094 (EPIC-0015): As a user, I want distinctive display typography for section headers and KPIs, so that the dashboard has a clear editorial voice and tabular numeric data aligns cleanly.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0094-typography-upgrade
DoneDate: 2026-04-14
Acceptance Criteria:

- [x] AC-0306: A display face (Instrument Serif / Fraunces / Geist) is loaded via Google Fonts with font-display:swap
- [x] AC-0307: Tab supertitles and topbar H1 use the new display face
- [x] AC-0308: All numeric/monetary cells use font-variant-numeric:tabular-nums
- [x] AC-0309: A .display-title utility class exists and is consistently applied
      Dependencies: None

```

```

US-0095 (EPIC-0015): As a user, I want cards to use layered shadows instead of hard 1px borders, so that the interface feels refined and depth-aware.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0095-shadow-cards
DoneDate: 2026-04-14
Acceptance Criteria:

- [x] AC-0310: A --shadow-card token exists with light and dark mode variants
- [x] AC-0311: All chart/story/bug/lesson card containers use box-shadow instead of 1px borders
- [x] AC-0312: BUG-0111 (mixed bg-white/slate-800 tokens) is resolved
      Dependencies: None

```

```

US-0096 (EPIC-0015): As a user, I want zebra striping and hover highlighting on all tables, so that rows are easier to scan and track.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0096-zebra-tables
DoneDate: 2026-04-14
Acceptance Criteria:

- [x] AC-0313: A --clr-row-alt token with light/dark variants exists
- [x] AC-0314: All .scroll-table tbody rows alternate background colour
- [x] AC-0315: A --clr-row-hover token drives hover-row highlighting in all tables
      Dependencies: None

```

```

US-0097 (EPIC-0015): As a user, I want status/severity/priority badges to adapt to light and dark modes, so that they render correctly regardless of theme.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0097-semantic-badges
DoneDate: 2026-04-14
Acceptance Criteria:

- [x] AC-0316: The badge() function uses five semantic CSS variable triples (success/warn/danger/info/neutral)
- [x] AC-0317: A .badge-dot variant is available for dense contexts
- [x] AC-0318: BUG-0110 (dark-mode-only badges) is resolved
      Dependencies: None

```

```

US-0098 (EPIC-0015): As a user, I want tab content to animate in with a staggered reveal, so that the interface feels alive without feeling busy.
Priority: Medium (P2)
Estimate: XS
Status: Done
Branch: feature/US-0098-staggered-reveals
DoneDate: 2026-04-17
Acceptance Criteria:

- [x] AC-0319: Epic blocks, table rows, and chart cards animate with a fadeInUp of 240ms
- [x] AC-0320: Stagger delay uses --i custom property (20ms per item, first 20 items)
- [x] AC-0321: Animation is CSS-only (no JS library dependency)
      Dependencies: None

```

```

US-0099 (EPIC-0015): As a user, I want KPI numbers to be visually prominent, so that my eye lands on the most important metrics first.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0099-hero-numbers
DoneDate: 2026-04-14
Acceptance Criteria:

- [x] AC-0322: A .hero-num class applies display-font sizing with clamp() and tabular figures
- [x] AC-0323: Budget totals, coverage %, and bug count tiles adopt .hero-num
- [x] AC-0324: No more than 3 hero numbers appear per tab
      Dependencies: US-0094

```

```

US-0100 (EPIC-0015): As a user, I want the Hierarchy tab to have stronger epic identity and AC visual structure, so that I can scan a 90+ story backlog quickly.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0100-hierarchy-polish
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0325: Epic headers render the ID in display face as "EPIC / XXXX" tracked-out in accent colour
- [x] AC-0326: Each epic header has a 2px progress rule filled to done/total ratio
- [x] AC-0327: AC lists have a left vertical guide line creating a tree-structure visual
- [x] AC-0328: Card-view story cards show a small accent dot mapping back to their epic
      Dependencies: US-0094

```

```

US-0101 (EPIC-0015): As a user, I want the Kanban board to differentiate columns and priority visually, so that WIP and high-priority work stand out at a glance.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0101-kanban-polish
DoneDate: 2026-04-18
Acceptance Criteria:

- [x] AC-0329: Column headers use a subtle gradient and 2px bottom accent rule
- [x] AC-0330: Cards have a left priority stripe (P0=danger, P1=warn, else transparent)
- [x] AC-0331: The In-Progress column has a subtle CSS pulse animation
- [x] AC-0332: WIP count renders as a coloured pill (red if >configured threshold)
- [x] AC-0333: BUG-0112 (invisible hover in light mode) is resolved
      Dependencies: US-0097

```

```

US-0102 (EPIC-0015): As a user, I want the Traceability matrix to be scannable at a glance, so that I can spot coverage gaps without translating P/F/N letters.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0102-traceability-redesign
DoneDate: 2026-04-18
Acceptance Criteria:

- [x] AC-1000: Pass/Fail/Not Run are rendered as filled colour dots (8px) instead of letters
- [x] AC-1001: Cross-hair hover highlights the full row and TC column header on cell hover
- [x] AC-1002: Legend moves inline with the table caption and shows live counts
- [x] AC-1003: First column (story ID + title) is sticky during horizontal scroll
      Dependencies: US-0097

```

```

US-0103 (EPIC-0015): As a user, I want the Status tab charts to read like an editorial report, so that it's clear what each chart means at a glance.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0103-status-editorial
DoneDate: 2026-04-18
Acceptance Criteria:

- [x] AC-1004: Chart boxes are replaced with hairline top rule + display-face title + subtitle
- [x] AC-1005: Charts are grouped under "Delivery" and "Financial" supertitles
- [x] AC-1006: All doughnut charts have a centered hero number
- [x] AC-1007: Chart.js legends use Inter font family with point-style circular dots
      Dependencies: US-0094, US-0095, US-0099

```

```

US-0104 (EPIC-0015): As a user, I want to filter Trends by time range and see charts grouped by theme, so that I can focus on the analysis question at hand.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0104-trends-polish
DoneDate: 2026-04-17
Acceptance Criteria:

- [x] AC-1008: A time-range toggle (7d / 30d / 90d / All) filters all Trends charts client-side
- [x] AC-1009: Charts are grouped under "Progress", "Cost & Spend", "Quality" supertitles
- [x] AC-0344: Line charts use stroke-gradient fills via Chart.js createLinearGradient
- [ ] AC-0345: Empty state shows an animated SVG placeholder instead of text-only copy
      Dependencies: US-0095

```

```

US-0105 (EPIC-0015): As a user, I want the Costs tab to show cost trends inline and highlight big numbers, so that budget analysis is fast.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0105-costs-polish
DoneDate: 2026-04-17
Acceptance Criteria:

- [x] AC-0346: Budget totals use .hero-num with delta arrows
- [x] AC-0347: Each story/epic row shows a 24x12 SVG sparkline of cumulative cost
- [x] AC-0348: Cost columns use lighter-weight $ sign and tabular figures
- [x] AC-0349: Progress bars use a reusable .progress-bar component with three threshold classes
- [ ] AC-0350: Token column is split into IN/OUT with labels, or hidden by default
      Dependencies: US-0094, US-0099

```

```

US-0106 (EPIC-0015): As a user, I want severity and status to be visually distinct on bug cards, so that I can triage by severity at a glance.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0106-bugs-severity
DoneDate: 2026-04-18
Acceptance Criteria:

- [x] AC-0351: Severity badges use a different shape/style from status badges
- [x] AC-0352: Bug cards have a 4px severity stripe down the full left edge
- [x] AC-0353: Fix Branch field has a title attribute and copy-on-hover micro-icon
- [x] AC-0354: Lesson link renders as a full pill (e.g., L-0003 ↗) not a bare arrow
- [x] AC-0355: A compact timeline view is available as a third view mode
      Dependencies: US-0097

```

```

US-0107 (EPIC-0015): As a user, I want Lesson cards to visually link back to their source epic and category, so that patterns are easier to discover.
Priority: Low (P2)
Estimate: XS
Status: Done
Branch: feature/US-0107-lessons-polish
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0356: Lesson cards have a left accent bar using the epic accent colour cycle
- [x] AC-0357: A category icon (security/performance/testing) is derived from keyword match in the rule text
- [x] AC-0358: Related bugs expand inline with severity dots
      Dependencies: US-0097

```

---

## Epic — EPIC-0016: Agentic Dashboard Mission Control Redesign

```

EPIC-0016: Agentic Dashboard Mission Control Redesign
Description: Mission Control / Broadcast Studio aesthetic pass on the Agentic SDLC Dashboard (docs/dashboard.html). Replaces the 30s location.reload() with live fetch-and-patch, wires up agent portraits, rebuilds the phase pipeline as an iterative three-tier display (current lap + lap history + telemetry), differentiates the metric cards, gives the activity log a terminal aesthetic, and tightens header/footer/alert treatments. Sibling to EPIC-0015 (shared semantic badge tokens from US-0097, distinct voice — report vs. live channel).
Release Target: Release 1.10
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-27
Dependencies: EPIC-0013, EPIC-0015

```

---

## User Stories — EPIC-0016: Agentic Dashboard Mission Control Redesign

```

US-0110 (EPIC-0016): As a user, I want the Agentic Dashboard canvas to use a darker neutral ground with subtle dot-grid texture and a distinctive display typeface, so that it reads as a live technical display rather than a generic operations panel.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0110-dashboard-canvas-refresh
DoneDate: 2026-04-15
Acceptance Criteria:

- [x] AC-0359: Canvas background changes from #1a1a2e to #0b0d12 (aligns with plan-status dark canvas)
- [x] AC-0360: A subtle dot-grid background (radial-gradient, rgba(148,163,184,0.06), 24px spacing) is applied at the canvas level
- [x] AC-0361: Departure Mono and Geist are loaded via Google Fonts with font-display:swap
- [x] AC-0362: A .section-header utility class applies tracked-out uppercase in Geist for section labels (ACTIVE AGENT, PIPELINE, TELEMETRY)
      Dependencies: None

```

```

US-0111 (EPIC-0016): As a user, I want the Agentic Dashboard to update in place without reloading the page, so that my scroll position and any open modal state are preserved across refreshes.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0111-live-fetch-and-patch
DoneDate: 2026-04-15
Acceptance Criteria:

- [x] AC-0363: The existing alert IIFE in generate-dashboard.js is extracted into a runAlertCheck(status) function callable on every fetch tick (not just page load)
- [x] AC-0364: Diff logic patches only changed DOM nodes (agent statuses, phase states, metric values) instead of re-rendering the whole page
- [x] AC-0365: Scroll position, open modals, and filter chip state are preserved across refreshes
- [x] AC-0366: A "Last updated: HH:MM:SS ago" ticker renders in JetBrains Mono and updates per tick
- [x] AC-0367: BUG-0159 (location.reload scroll wipe) is resolved
- [x] AC-0434: A refreshState() function fetches docs/sdlc-status.json every 5-10 seconds, invokes the DOM diff+patch logic, and calls runAlertCheck(status) so browser notifications and audio cues continue to fire on state transitions
      Dependencies: US-0124

```

```

US-0112 (EPIC-0016): As a user, I want a consistent live-dot indicator beside every live-updating element, so that I can see at a glance which parts of the dashboard are actively polling and healthy.
Priority: Medium (P1)
Estimate: XS
Status: Done
Branch: feature/US-0112-live-dot-indicator
DoneDate: 2026-04-15
Acceptance Criteria:

- [x] AC-0368: A .live-dot CSS class with .ok / .warn / .err variants exists (green, amber, red)
- [x] AC-0369: Live dots pulse via CSS animation on a 2-4s cycle
- [x] AC-0370: The component is reused across the header clock, agent spotlight, metric cards, and activity log header
      Dependencies: US-0110

```

```

US-0113 (EPIC-0016): As a user, I want each agent to display a size-appropriate portrait photograph in the spotlight, grid, and About modal, so that the dashboard has a distinct on-air identity for every agent and total avatar page weight stays under 200KB.
Priority: High (P0)
Estimate: XS
Status: Done
Branch: feature/US-0113-agent-portraits
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0371: Renderer reads portraits from docs/agents/images/optimized/{name}-{size}.png (size 64 for grid, 160 for spotlight, 320 for About modal) — using the PNG variants already produced by Session 17 sips preprocessing, no new build step required
- [x] AC-0372: agents.config.json gains an avatar field per agent (base name such as "conductor"); the renderer appends -{size}.png so paths are config-driven rather than hardcoded
- [x] AC-0373: Fallback chain simplifies to: optimized variant → existing headshot PNG → emoji icon
- [x] AC-0375: Grid avatars are 64px with a 2px agent-color ring; spotlight avatar is 160px rounded-square with a 3px ring; both use object-fit:cover and object-position:center top to handle the rectangular source aspect ratio cleanly
- [x] AC-0376: BUG-0163 (portraits exist but not wired up) is resolved
      Dependencies: US-0110

```

```

US-0114 (EPIC-0016): As a user, I want a three-zone header with project title on the left, live phase indicator in the center, and a UTC clock on the right, so that the dashboard reads as mission control rather than a blue-gradient web app.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0114-header-3-zone
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0377: The blue-to-red header gradient is removed; header uses #0b0d12 solid with a 1px bottom border
- [x] AC-0378: Left zone shows project title in Geist semibold 14px with a Departure Mono subtitle below
- [x] AC-0379: Center zone shows the current phase indicator ("PHASE 3 / BUILD") in Departure Mono tracked-out with a green live-dot
- [x] AC-0380: Right zone shows a UTC clock in JetBrains Mono (HH:MM:SS) plus the existing theme/alerts/about controls
- [x] AC-0381: When any agent/phase is BLOCKED, a 2px top-border in --clr-danger plus an incident strip appears
- [x] AC-0382: BUG-0162 (hardcoded dark-red gradient reading as warning) is resolved
      Dependencies: US-0110, US-0112, US-0113

```

```

US-0115 (EPIC-0016): As a user, I want the phase pipeline to show the current implementation cycle as a 6-phase timeline with phase numbers, elapsed times, and a partial-progress fill on the active phase, so that I can see exactly where the current build is and how far into the phase it has progressed.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0115-pipeline-tier-a
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0383: The six canonical pipeline phases (Blueprint, Architect, Build, Integration, Test, Polish — matching tools/update-sdlc-status.js:210-217) render as a timeline with phase number (01/02/03/04/05/06) in Departure Mono 32px above the phase name, connected by 1px rules
- [x] AC-0384: A cycle counter above the timeline shows "CYCLE N · IMPLEMENTING US-XXXX · elapsed HH:MM:SS" with a live-dot
- [x] AC-0385: The active phase shows a partial-progress fill gradient based on story-completion ratio within that phase
- [x] AC-0386: Completed phases render a checkmark plus elapsed-time footer in JetBrains Mono
- [x] AC-0387: BLOCKED state renders a rotating beacon animation (1s diagonal gradient sweep) over the stuck phase
      Dependencies: US-0110, US-0112

```

```

US-0118 (EPIC-0016): As a user, I want the Phase Progress, Quality, and Reviews cards to be visually differentiated by scale and chart type, so that each tells its own story at a glance instead of three identical rectangles.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0118-metric-cards-differentiation
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0396: Phase Progress card shows a hero number in Departure Mono 56px with a sparkline below
- [x] AC-0397: Quality card shows a doughnut chart with a center number (coverage %) and status tint
- [x] AC-0398: Reviews card shows a compact list of recent reviews with agent avatar chips
- [x] AC-0399: Each card's lead metric uses semantic color (brand blue / green-amber-red / green-red) keyed to state
- [x] AC-0400: Each card footer has a hairline 1px rule with "LAST UPDATED HH:MM" in muted JetBrains Mono
      Dependencies: US-0110, US-0112

```

```

US-0119 (EPIC-0016): As a user, I want the agent spotlight and agent grid to feel like a broadcast stage with photographed station cards, so that the active agent is visibly "on air" and idle agents are clearly queued up.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0119-agent-spotlight-stations
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0401: Spotlight panel is 240px tall with a 160px portrait, name in Geist Display 28px, role in small caps, current task in JetBrains Mono, and an elapsed-time ticker
- [x] AC-0402: Agent grid cards use a vertical layout: portrait on top (80x80 circle with 2px agent-color ring), name, role micro-copy, status pill
- [x] AC-0403: The active station has a 3px agent-color box-shadow glow and a pulsing green "now on air" dot
- [x] AC-0404: Idle stations fade to 50% opacity
- [x] AC-0405: Hover replaces filter:brightness(1.12) with a 4px agent-color outline glow
- [x] AC-0406: BUG-0161 (brightness hover invisible in light mode) is resolved
      Dependencies: US-0110, US-0112, US-0113

```

```

US-0120 (EPIC-0016): As a user, I want the User Stories panel to show a left status-strip on each row plus an elapsed timer on in-progress stories, so that I can triage the active backlog with a single scan.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0120-stories-panel-polish
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0407: Story rows gain a 3px vertical status strip on the left (Complete=green, InProgress=amber, ToDo=muted)
- [x] AC-0408: In-progress stories display an elapsed-time pill ("6h 23m") in JetBrains Mono
- [x] AC-0409: Epic headers use the Departure Mono tracked-out treatment for consistency with other sections
- [x] AC-0410: When a story is assigned to an agent, a color-dot plus agent initial renders in the row
      Dependencies: US-0110, US-0112

```

```

US-0121 (EPIC-0016): As a user, I want the activity log to adopt a terminal aesthetic with filter chips and a tail-mode toggle, so that I can scan recent events fast and control whether the log auto-scrolls.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0121-activity-log-terminal
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0411: Log entries render in monospace with an agent-color left bar and format [HH:MM:SS] [AGENT] message
- [x] AC-0412: Timestamps use muted gray, agent tokens use agent color, message text uses primary foreground
- [x] AC-0413: Filter chips at the top ([All] [Errors] [Reviews] [Tests] [Bugs]) filter the log; chips toggle on click
- [x] AC-0414: A tail-mode toggle ("pause scroll at bottom when new entries arrive") is on by default
- [x] AC-0415: Empty state shows a blinking terminal-cursor with "Awaiting agent activity…"
      Dependencies: US-0110, US-0112

```

```

US-0122 (EPIC-0016): As a user, I want BLOCKED states to trigger a full-viewport red border, an incident ticker, and a reused AudioContext, so that I see a clear alert state and the audio subsystem doesn't leak contexts on repeated blocks.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0122-alerts-incident-ticker
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0416: A full-viewport 4px red border pulses whenever any agent/phase is BLOCKED
- [x] AC-0417: An incident ticker beneath the header shows "INCIDENT HH:MM:SS · <agent> blocked on <story>" in Departure Mono red with a subtle shimmer
- [x] AC-0418: Existing audio/notification behavior is preserved (no regressions vs. current playBeep + browser notifications)
- [x] AC-0419: playBeep() reuses a single module-level AudioContext instance instead of instantiating per call
- [x] AC-0420: BUG-0160 (AudioContext leak) is resolved
      Dependencies: US-0111, US-0112

```

```

US-0123 (EPIC-0016): As a user, I want the Agentic Dashboard About modal to use a two-column layout with mission statement, agent roster, and build info, so that it matches plan-status About parity and surfaces version/branch/commit data.
Priority: Low (P2)
Estimate: XS
Status: Done
Branch: feature/US-0123-about-modal-two-column
DoneDate: 2026-04-16
Acceptance Criteria:

- [x] AC-0421: Left column renders the team image framed like a playbill
- [x] AC-0422: Right column shows mission statement, agent roster list, config links, and version info
- [x] AC-0423: Commit / Branch / Build lines match the plan-status About modal format (from US-0109)
      Dependencies: US-0109

```

```

US-0124 (EPIC-0016): As a developer, I want a baseline test harness for tools/generate-dashboard.js, so that every subsequent EPIC-0016 story has a regression safety net against accidental breakage of the 969-line generator.
Priority: High (P0)
Estimate: XS
Status: Done
Branch: feature/US-0124-dashboard-test-harness
DoneDate: 2026-04-15
Acceptance Criteria:

- [x] AC-0424: tests/unit/generate-dashboard.test.js is created and imports generateHTML (or the equivalent exportable function) from tools/generate-dashboard.js
- [x] AC-0425: A healthy fixture status object (6 phases, 9 agents, no BLOCKED state) feeds generateHTML() and the result begins with <!DOCTYPE html> and is non-empty
- [x] AC-0426: The rendered HTML includes every agent name from the fixture (Conductor, Compass, Keystone, Lens, Palette, Forge, Pixel, Sentinel, Circuit)
- [x] AC-0427: The rendered HTML includes every canonical phase name (Blueprint, Architect, Build, Integration, Test, Polish)
- [x] AC-0428: When a fixture is mutated to set an agent status to "blocked", the rendered HTML contains the blocked alert markup (e.g. blocked CSS class, NEEDS REVIEW ribbon text, or equivalent incident indicator present in the current renderer)
- [x] AC-0429: The About modal section renders with the project name sourced from the fixture's project metadata
      Dependencies: None

```

```

US-0125 (EPIC-0016): As a developer, I want badge tokens and the badge() helper extracted from tools/lib/render-html.js into a shared tools/lib/theme.js module, so that the Plan Visualizer and Agentic SDLC dashboards share a single source of truth for semantic tones and cannot drift.
Priority: Medium (P1)
Estimate: XS
Status: Done
Branch: feature/US-0125-theme-shared-lib
DoneDate: 2026-04-15
Acceptance Criteria:

- [x] AC-0430: tools/lib/theme.js is created and exports BADGE_TONE (the 17 label→tone map) and badge(label) (HTML-producing helper) with no change to their observable outputs
- [x] AC-0431: tools/lib/render-html.js imports BADGE_TONE and badge from theme.js; the previous inline definitions are removed, and all existing render-html tests continue to pass unmodified
- [x] AC-0432: tools/generate-dashboard.js imports the same module and uses the shared helpers wherever badges render (status pills, severity chips, review state)
- [x] AC-0433: A new tests/unit/theme.test.js asserts the export surface (BADGE_TONE keys, badge() output for 3 representative labels) so drift is detected at test time
      Dependencies: None

US-0148 (EPIC-0016): As a user, I want the Agentic Dashboard to display a Mission Control layout with a roster row per agent, stat tile strip, pipeline phase cards, and a right-side attention + event-log panel, so that the dashboard matches the original Mission Control design intent for EPIC-0016.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0148-mission-control-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0539: A sticky 42px topbar shows ON AIR badge, current epic/story breadcrumb, assigned agent name, elapsed HH:MM:SS, cycle number, clock, LIVE badge, and Light/Dark toggle
- [x] AC-0540: A Mission Control hero section shows 8 stat tiles (Phase, Active, Queue, Reviews, Blocked, Tests, Coverage, AI Spend) in a responsive row
- [x] AC-0541: The Pipeline section renders each phase as a horizontal card with phase name and active agent names; the active phase is visually highlighted
- [x] AC-0542: The Roster section renders each agent as a full-width row (colored initial circle, name + role, task/branch text, status badge) replacing the agent circle grid
- [x] AC-0543: A right sidebar panel contains a Needs Attention section (blocked/review/bug chips and alert items) and an Event Log (last 10 timestamped entries)
- [x] AC-0544: All existing dashboard tests continue to pass (1867 tests green)
      Dependencies: EPIC-0016

```

---

## Epic — EPIC-0017: Agentic Dashboard Effectiveness Review

```

EPIC-0017: Agentic Dashboard Effectiveness Review
Description: Discovery / retrospective epic. Review the Agentic SDLC Dashboard (originally built for a hackathon demo, now extracted as a reusable component) and define what it takes to make it genuinely effective as a general-purpose agentic pipeline visualization. Output: a gap analysis and a set of implementation stories in a follow-on epic. Complements EPIC-0016 (Mission Control aesthetic redesign) by focusing on schema, data model, workflow coverage, and integration patterns — not just visual polish.
Release Target: Release 2.0
Status: Done
StartDate: 2026-04-13
DoneDate: 2026-04-18
Dependencies: EPIC-0013, EPIC-0016

```

---

## User Stories — EPIC-0017: Agentic Dashboard Effectiveness Review

```

US-0126 (EPIC-0017): As a developer onboarding to PlanVisualizer, I want the install script to detect and prompt for the superpowers plugin, and as a Conductor or sub-agent, I want each agent instruction file to explicitly list which superpowers skills to invoke at which pipeline stage, so that the full DM_AGENT workflow leverages structured skill discipline without requiring me to remember which skills apply where.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0126-skills-integration
DoneDate: 2026-04-18
Acceptance Criteria:

- [x] AC-0435: scripts/install.sh §0 detects ~/.claude/plugins/cache/claude-plugins-official/superpowers/; if absent prompts Y/N; if Y prints the slash command and exits; if N continues
- [x] AC-0436: All 8 docs/agents/\*.md files have a ## Superpowers Skills section immediately after the opening callout block listing applicable skills and stages
- [x] AC-0437: The conditional note ("If not installed — skip these invocations") is present in every agent file's Skills section
- [x] AC-0438: docs/skills-integration.md is created with installation instructions, full agent × skill × stage table, and skill catalogue
- [x] AC-0439: docs/skills-integration.md skill catalogue covers all 12 skills listed in the design spec
- [x] AC-0440: docs/ID_REGISTRY.md AC sequence updated to AC-0441 after this story is written
      Dependencies: EPIC-0013, EPIC-0016

```

---

## Epic — EPIC-0019: Dashboard Cycle History

```

EPIC-0019: Dashboard Cycle History
Description: Comprehensive effectiveness improvement for the Agentic SDLC Dashboard. Covers three tracks: (A) schema generalization — replacing hackathon framing with a project config block, externalizing phase definitions, and removing hardcoded project identity from the HTML; (B) CLI completeness — epic lifecycle commands, session reset, coverage/bug/phase wiring in DM_AGENT.md; (C) new features — cycle history lap strip, aggregate telemetry, and a dashboard extraction guide for adopting projects. Supersedes the original narrow cycle-history scope.
Release Target: Release 1.11
Status: Done
StartDate: 2026-04-15
DoneDate: 2026-04-27
Dependencies: EPIC-0016

```

---

## User Stories — EPIC-0019: Dashboard Cycle History

```

US-0116 (EPIC-0019): As a user, I want a lap-history strip beneath the current cycle showing the last 10 completed cycles, so that I can see operational tempo and open any past cycle for phase-timing details.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0116-lap-history-strip
DoneDate: 2026-05-03
Acceptance Criteria:

- [x] AC-0388: docs/sdlc-status.json schema gains a cycles[] array: {id, implementationTarget, startedAt, endedAt, phaseTimings, outcome, incidents}; retention keeps the last 50
- [x] AC-0389: Tier B renders a 32px-tall horizontal strip of the last 10 cycles as mini segmented bars (one segment per phase, matching the 6-phase canonical pipeline from US-0115)
- [x] AC-0390: Hovering a bar shows a tooltip ("Cycle N · US-XXXX · HH:MM · Xd ago"); failed phases render red segments
- [x] AC-0391: Clicking a bar opens a cycle-detail popover with per-phase timings and outcome
      Dependencies: US-0115

```

```

US-0117 (EPIC-0019): As a user, I want a telemetry row summarizing aggregate cycle performance plus a satisfying animation when a cycle completes, so that the dashboard reinforces the "machine that keeps running" feel.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0117-telemetry-completion
DoneDate: 2026-05-03
Acceptance Criteria:

- [x] AC-0392: Tier C row shows "AVG CYCLE TIME · CYCLES TODAY · INCIDENTS · SUCCESS RATE" in Departure Mono tracked-out muted text
- [x] AC-0393: Values are derived from cycles[] aggregation in sdlc-status.json
- [x] AC-0394: On cycle completion the dashboard plays a phase-6 flash, green sweep left-to-right, cycle-counter flip, and a new lap-bar push into Tier B
- [ ] AC-0395: A 200ms ascending audio chime plays on cycle completion (respects user's alert-mute preference) — deferred: requires alert-mute preference story
      Dependencies: US-0115, US-0116

```

```

US-0127 (EPIC-0019): As a project adopter, I want sdlc-status.json to use a project config block instead of hackathon, so that the schema is meaningful for any ongoing project.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0127-schema-generalization
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0441: agents.config.json gains project section with name, description, repoUrl, startDate fields
- [x] AC-0442: init-sdlc-status.js reads config.project and writes it as sdlc-status.json.project
- [x] AC-0443: sdlc-status.json no longer contains a hackathon key
- [x] AC-0444: update-sdlc-status.js handlers preserve data.project on every mutation
- [x] AC-0445: sdlc-status.json migration maps hackathon.name → project.name, hackathon.date → project.startDate
- [x] AC-0446: init-sdlc-status.js exports buildStatus for unit testing; unit tests cover init and mutation preservation
      Dependencies: None

```

```

US-0128 (EPIC-0019): As a project adopter, I want the dashboard to read its title and repo links from sdlc-status.json, so that I do not need to edit HTML to adopt it.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0128-dashboard-dynamic-identity
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0447: title tag is updated at page load from state.project.name on first successful fetch
- [x] AC-0448: header-title and header-subtitle elements are patched to project.name and project.description on each refreshState tick
- [x] AC-0449: about panel h3 and GitHub repo links read from project.name and project.repoUrl
- [x] AC-0450: log time field changed to ISO 8601 in update-sdlc-status.js; dashboard formats it as HH:MM for display
- [x] AC-0451: all hardcoded My Project and yourorg/your-project strings removed from dashboard.html
- [x] AC-0452: unit test covers patchDOM with mock state containing project fields
      Dependencies: US-0127

```

```

US-0129 (EPIC-0019): As a project adopter, I want phase names and agents to come from agents.config.json, so that my project phases appear correctly without editing update-sdlc-status.js.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0129-phase-config-externalization
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0453: agents.config.json gains a phases array with name, agents, deliverables fields per phase
- [x] AC-0454: init-sdlc-status.js seeds sdlc-status.json.phases from config.phases with id, status:pending, startedAt:null, completedAt:null
- [x] AC-0455: update-sdlc-status.js phase handler reads definitions from data.phases (already seeded) with generic fallback
- [x] AC-0456: PHASE_DEFS constant is removed from update-sdlc-status.js
- [x] AC-0457: unit tests updated to pre-seed phases before calling phase handler
      Dependencies: US-0127

```

```

US-0130 (EPIC-0019): As a Conductor agent, I want epic-start and epic-complete CLI commands, so that the dashboard shows epic-level progress alongside story progress.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0130-epic-lifecycle-commands
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0458: epic-start creates epics[id] entry with name, status:in-progress, startedAt, completedAt:null, storiesCompleted:0, storiesTotal:N
- [x] AC-0459: epic-complete sets status:complete and completedAt on epics[id]
- [x] AC-0460: story-complete with --epic increments epics[id].storiesCompleted if epic entry exists
- [x] AC-0461: dashboard renders a compact epic-progress strip showing name, storiesCompleted/storiesTotal, percent bar, status
- [x] AC-0462: DM_AGENT.md updated with epic-start and epic-complete Conductor calls
- [x] AC-0463: unit tests cover epic-start, epic-complete, and story-complete epic increment
      Dependencies: US-0127

```

```

US-0131 (EPIC-0019): As a Conductor agent, I want a session-start command and validated required flags, so that each new pipeline session begins with clean state and ghost data cannot accumulate.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0131-session-reset
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0464: session-start --stories N resets phases, stories, metrics while preserving project, agents, epics, cycles, log
- [x] AC-0465: agent-start and agent-done exit non-zero with --agent is required if opts.agent is undefined or the string undefined
- [x] AC-0466: story-start no longer modifies storiesTotal; storiesTotal is set by session-start
- [x] AC-0467: DM_AGENT.md updated: Conductor calls session-start before first story of each epic
- [x] AC-0468: unit tests cover session-start reset, flag validation, and storiesTotal initialization
      Dependencies: US-0127

```

```

US-0132 (EPIC-0019): As a Conductor agent, I want coverage, bug, and phase transition calls in the standard pipeline checklist, so that dashboard metrics reflect real execution state.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/US-0132-metrics-wiring
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0469: bug-open --story US-XXXX increments metrics.bugsOpen
- [x] AC-0470: bug-fix --story US-XXXX decrements metrics.bugsOpen (floored at 0) and increments metrics.bugsFixed
- [x] AC-0471: story-complete auto-idles the story assignedAgent (status:idle, currentTask:null) if agent exists
- [x] AC-0472: DM_AGENT.md post-phase checklist gains phase command calls at start and complete of each phase
- [x] AC-0473: DM_AGENT.md Test-phase exit gains coverage command call with Circuit percent
- [x] AC-0474: unit tests cover bug-open, bug-fix (including floor guard), and story-complete agent auto-idle
      Dependencies: US-0130, US-0131

```

```

US-0133 (EPIC-0019): As a Conductor reviewing pipeline performance, I want completed cycle snapshots in the dashboard, so that I can see lap history, average cycle time, and trend data.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0133-cycle-history
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0475: sdlc-status.json gains a cycles:[] array at root level
- [x] AC-0476: cycle-complete snapshots metrics (storiesCompleted, testsPassed, coveragePercent, bugsFixed, phaseDurations) into cycles[] with id and completedAt
- [x] AC-0477: phaseDurations computed from phase startedAt/completedAt in seconds
- [x] AC-0478: cycle-complete applies the same reset as session-start via shared resetSession() function (not recursive CLI call)
- [x] AC-0479: dashboard renders a lap-history strip of the last 10 cycles as compact cards
- [x] AC-0480: dashboard renders an aggregate telemetry row (total cycles, today count, avg cycle time, success rate)
- [x] AC-0481: a three-note audio animation plays when cycles.length increases between refreshState ticks
- [x] AC-0482: DM_AGENT.md updated: Conductor calls cycle-complete after all epic stories merge
- [x] AC-0483: unit tests cover cycle-complete snapshot, reset side-effect, phaseDurations computation
      Dependencies: US-0131

```

```

US-0134 (EPIC-0019): As a developer adopting PlanVisualizer's dashboard for a new project, I want a documented extraction procedure and install step, so that I can set up the dashboard without manual search-and-replace.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0134-extraction-guide
DoneDate: 2026-04-19
Acceptance Criteria:

- [x] AC-0484: docs/dashboard-extraction.md documents step-by-step adoption: copy files, populate agents.config.json project and phases, run init, open dashboard, wire Conductor
- [x] AC-0485: scripts/install.sh §7 copies dashboard.html, update-sdlc-status.js, init-sdlc-status.js, atomic-write.js to target; prompts user before copying
- [x] AC-0486: install.sh §7 is skipped (with note) if docs/dashboard.html already exists in target
- [x] AC-0487: docs/dashboard-extraction.md is linked from README.md under a Dashboard section
      Dependencies: US-0128, US-0129

```

```

---

## Epic — EPIC-0020: Cross-Dashboard Redesign (CD-Redesign)

```

EPIC-0020: Cross-Dashboard Redesign
Description: Unify Plan-Status and Agentic dashboards under a single Editorial × Mission Control design language. Share a token set (neutrals, semantic colors, typography, card/chip/bar primitives) while differentiating each dashboard with its own accent hue, mode badge (REPORT vs LIVE), and voice (calm report vs live broadcast). First-class light and dark themes. Replaces the saturated navy gradient header, consolidates the chart palette, lifts the Status tab out of sparseness, promotes active agents and event activity on the Agentic surface, and removes pipeline/agent-roster redundancy.
Release Target: Release 1.11
Status: Done
StartDate: 2026-04-21
DoneDate: 2026-04-27
Dependencies: EPIC-0015, EPIC-0016

```

---

## User Stories — EPIC-0020: Cross-Dashboard Redesign

```

US-0135 (EPIC-0020): As a Plan-Status viewer, I want a Status hero that answers "is the release on track?" in one glance, so that I do not need to visit three tabs to triangulate release health.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0488: Status tab renders a hero card with release name, a one-word verdict (On track / At risk / Off track), a stable/warn/risk chip, and a one-sentence narrative summary
- [x] AC-0489: Hero includes three stat blocks — Forecast (P50 ship date ± buffer), Velocity (stories/wk with week-over-week delta), Budget (% of cap with absolute $)
- [x] AC-0490: Hero includes three at-a-glance mini-viz: 14-week progress bars, 30-day coverage heat strip, cumulative AI spend burn line
- [x] AC-0491: All numeric fields use tabular-nums and the display serif; mini-viz share the shared palette token set from US-0140
      Dependencies: US-0140

```

```

US-0136 (EPIC-0020): As any viewer, I want the corporate navy gradient header replaced with a neutral chrome plus a mode badge, so that the two dashboards are instantly distinguishable without a loud header dominating the page.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0492: The fixed topbar uses a blurred neutral surface (surface/opacity token) with a 1px bottom border, no saturated gradient
- [x] AC-0493: A mode badge renders in the chrome — "REPORT" (solid plan accent pip) on Plan-Status, "LIVE" (pulsing live accent pip) on Agentic
- [x] AC-0494: Both dashboards expose a two-segment brand/dashboard switcher and a light/dark theme toggle in the chrome
- [x] AC-0495: Chrome height ≤ 52px; does not repeat the page title (mastheads own title)
      Dependencies: US-0138

```

```

US-0137 (EPIC-0020): As a developer, I want a shared theme.js (tokens.js) module exporting every color, font, radius, shadow, and spacing primitive used across both dashboards, so that adjusting the design system in one place updates every surface.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0496: tools/lib/theme.js exports `palette`, `type`, `radius`, `shadow`, `spacing`, `charts` objects consumed by both render-html.js and dashboard.html generators
- [x] AC-0497: tokens are exposed as CSS custom properties under :root / [data-theme="dark"] blocks generated from the same source
- [x] AC-0498: No color literal (`#xxxxxx` or `rgb(…)`) remains inline in either dashboard's HTML or inline style; audited by a lint rule in tests/unit/theme.test.js
- [x] AC-0499: Existing badge/BADGE_TONE helpers in theme.js are preserved and extended (non-breaking)
      Dependencies: None

```

```

US-0138 (EPIC-0020): As a viewer, I want the page chrome to carry a REPORT / LIVE mode badge whose color matches the dashboard accent, so that I can tell which dashboard I am looking at in peripheral vision.
Priority: Medium (P1)
Estimate: XS
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0500: Badge renders as a pill with a colored pip + uppercase mono text ("REPORT" / "LIVE")
- [x] AC-0501: LIVE pip pulses at 1.6s; REPORT pip is static
- [x] AC-0502: Badge color uses the dashboard's accent token (plan-accent on Plan-Status, live-accent on Agentic)
- [x] AC-0503: Badge is keyboard-focusable and carries aria-label "Mode: Report" / "Mode: Live"
      Dependencies: US-0137

```

```

US-0139 (EPIC-0020): As a Plan-Status viewer, I want the Status tab to surface additional decision-grade widgets — top risks, this-week summary, agent workload — so that the tab is a true release report and not a chart gallery.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0504: Status tab includes a Top Risks card with severity-chipped items drawn from open bugs + blocked stories + overdue epics
- [x] AC-0505: Status tab includes a This Week card with stories shipped, PRs merged, bugs opened/fixed, AI spend
- [x] AC-0506: Status tab includes an Agent Workload card with a bar per agent, ranked by current assignment count
- [x] AC-0507: All three cards remain legible at 1280px and collapse to single-column at ≤1100px
      Dependencies: US-0135, US-0137

```

```

US-0140 (EPIC-0020): As a viewer, I want every chart across Status, Charts, Trends, Bugs and the Agentic dashboard to draw from one semantic palette, so that "Done", "Blocked", and "At risk" always read the same color.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0508: A single chartColors map in theme.js defines ok/warn/risk/info/accent/mute keys
- [x] AC-0509: Chart.js global defaults (colors, grid, tooltip) are initialised from chartColors on page load
- [x] AC-0510: Doughnut center label, bar fill, line stroke, and legend swatches all read from the same tokens
- [x] AC-0511: Visual regression test captures Status, Charts, Trends in both themes and diffs under a 1% tolerance
      Dependencies: US-0137

```

```

US-0141 (EPIC-0020): As a viewer, I want first-class dark and light themes on both dashboards, so that either theme feels designed rather than ported.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0512: [data-theme="dark"] and [data-theme="light"] declarations cover every surface, border, shadow, and chip in both dashboards
- [x] AC-0513: Theme choice persists in localStorage under key `pv-theme` and falls back to prefers-color-scheme on first visit
- [x] AC-0514: Dark theme uses a low-chroma warm neutral base (not pure black); light theme uses a near-white surface with a subtly tinted canvas (not #FFF)
- [x] AC-0515: Neither theme relies on box-shadow alone to separate cards — a 1px border is also present so cards render in any printout
      Dependencies: US-0137

```

```

US-0142 (EPIC-0020): As an Agentic viewer, I want currently-active agents to pop visually against idle/blocked peers, so that "who is working right now" is a 1-second glance.
Priority: High (P0)
Estimate: S
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0516: Active agent cards render with a 3px left accent rail in live-accent, a tinted background (~9% accent mix), and an outlined border in live-accent
- [x] AC-0517: The live-dot on active cards pulses at 1.4s; idle/blocked dots are static
- [x] AC-0518: The status chip on active cards is filled with live-accent; idle/blocked use neutral / risk tokens
- [x] AC-0519: Accessible focus ring does not conflict with the left accent rail
      Dependencies: US-0137

```

```

US-0143 (EPIC-0020): As an Agentic viewer, I want Conductor hand-offs to be visible even when each dispatch lasts a few hundred milliseconds, so that I can see orchestration happening.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0520: When Conductor transitions active → idle, the UI holds the active state for a minimum of 3s before fading back
- [x] AC-0521: Each dispatch fires a "Dispatched US-XXXX → AgentName" entry at the top of the Event Log and the live ticker in the Live Bar
- [x] AC-0522: A dispatch counter increments on the Conductor card ("37 tasks") and animates on change
      Dependencies: US-0142, US-0145

```

```

US-0144 (EPIC-0020): As an Agentic viewer, I want the 6-phase Pipeline to stop duplicating the agent roster, so that each widget does a distinct job.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0523: Pipeline phase cards show phase number, name, agent-group label, and a partial-progress fill bar
- [x] AC-0524: Pipeline phase cards do NOT list per-agent status or current task (that is roster's job)
- [x] AC-0525: Active phase gets a solid accent underline + pulsing corner beacon; completed phases use the ok token; blocked phases use risk
- [x] AC-0526: Pipeline occupies one row at ≥1200px and wraps to 3×2 at ≤1024px
      Dependencies: US-0137

```

```

US-0145 (EPIC-0020): As an Agentic viewer, I want a prominent terminal-style Event Log as a primary widget, so that the chronology of what the agents just did is visible without hunting in a side rail.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0527: Event Log renders as a main-column card (not sidebar) with monospace rows: timestamp · agent · message
- [x] AC-0528: Event rows are semantically colored by tag (start / done / review / block / dispatch)
- [x] AC-0529: Log auto-scrolls on new events; pauses on hover; resumes on pointer-leave
- [x] AC-0530: A compressed "Activity Stream" card remains in the right rail for peripheral glance, with newest-item accent rail
      Dependencies: US-0137

```

```

US-0146 (EPIC-0020): As an Agentic viewer, I want a persistent Live Bar carrying ON AIR, cycle, ticker, and wall clock, so that broadcast context is always present without stealing header real estate.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0531: Live Bar sits between chrome and masthead, ~48px tall, with a horizontal live-accent gradient wash
- [x] AC-0532: Shows ON AIR chip, CYCLE NNN · elapsed, rotating ticker of last 3 events, and a tabular HH:MM:SS clock
- [x] AC-0533: Hidden entirely on Plan-Status (REPORT mode)
- [x] AC-0534: Respects prefers-reduced-motion — ticker becomes static most-recent event only
      Dependencies: US-0138

```

```

US-0147 (EPIC-0020): As an Agentic viewer, I want the Agent Workload widget to reflect live pipeline assignments from sdlc-status.json rather than static Assignee fields in RELEASE_PLAN.md, so that the workload display stays accurate as stories pass through multiple agents.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/EPIC-0020-cross-dashboard-redesign
DoneDate: 2026-04-23
Acceptance Criteria:

- [x] AC-0535: Agent Workload widget reads from data.sdlcStatus (derived from docs/sdlc-status.json) — not story.assignee — and shows in-flight story count per named agent
- [x] AC-0536: Agent rows use colour and icon from agents.config.json so each agent is visually distinct
- [x] AC-0537: Stories counted as "active" for an agent while that agent's phase is in progress; completed stories are excluded from the bar length but shown as a "(N done)" sub-label
- [x] AC-0538: When sdlc-status.json is absent or unparseable the widget falls back gracefully to a "No live data" empty state rather than the old Assignee-derived "Unassigned N" row
      Dependencies: US-0142, US-0145

```

EPIC-0021
Title: Test Case Audit
Status: Done
StartDate: 2026-04-27
DoneDate: 2026-04-27
Completed: 2026-04-27
ReleaseTarget: v1.x
Description: Retroactive test case coverage for epics shipped without formal TCs. One story per epic; each story produces written TCs, executed results, and any defects logged.

```

```

US-0149 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0008 Trend Analysis & Historical Tracking, so that the trend snapshot and extraction logic is verified against its acceptance criteria.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0149-tc-audit-epic-0008
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0545: Test cases written covering all ACs from US-0047 (snapshot), US-0048 (extraction), US-0049 (trend charts), US-0050 (multi-snapshot dedup)
- [x] AC-0546: All written test cases executed and Pass/Fail status recorded in RELEASE_PLAN.md under each TC entry
- [x] AC-0547: Any failures result in a logged BUG entry in docs/BUGS.md with severity and reproduction steps

```

```

US-0150 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0009 Budget Forecasting, so that cost parsing, projection, and display logic is verified.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0150-tc-audit-epic-0009
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0548: Test cases written covering all ACs from EPIC-0009 stories (cost parsing, t-shirt projection, per-epic budget display)
- [x] AC-0549: All written test cases executed and Pass/Fail status recorded
- [x] AC-0550: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0151 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0011 Search, so that the client-side search index and filtering logic is verified.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0151-tc-audit-epic-0011
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0551: Test cases written covering all ACs from EPIC-0011 stories (search index build, filter bar, result highlighting)
- [x] AC-0552: All written test cases executed and Pass/Fail status recorded
- [x] AC-0553: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0152 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0013 Agentic SDLC Dashboard, so that the dashboard scaffold, sdlc-status parsing, and agent rendering are verified.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0152-tc-audit-epic-0013
DoneDate: 2026-04-27
Acceptance Criteria:

- [x] AC-0554: Test cases written covering all ACs from EPIC-0013 stories (generate-dashboard, sdlc-status parsing, agent roster, pipeline phase cards)
- [x] AC-0555: All written test cases executed and Pass/Fail status recorded
- [x] AC-0556: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0153 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0014 Follow-Up Changes, so that miscellaneous post-epic improvements are regression-tested.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0153-tc-audit-epic-0014
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0557: Test cases written covering all ACs from EPIC-0014 stories (CLI sdlc-status tool, About modal, Agentic dashboard parity)
- [x] AC-0558: All written test cases executed and Pass/Fail status recorded
- [x] AC-0559: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0154 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0016 Agentic Dashboard Mission Control Redesign, so that the MC layout, roster, pipeline, and live bar widgets are verified.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0154-tc-audit-epic-0016
DoneDate: 2026-04-27
Acceptance Criteria:

- [x] AC-0560: Test cases written covering all ACs from EPIC-0016 stories (MC header/roster/pipeline/live-bar redesign, US-0148 layout closure)
- [x] AC-0561: All written test cases executed and Pass/Fail status recorded
- [x] AC-0562: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0155 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0017 Agentic Dashboard Effectiveness Review, so that the skills-integration doc and effectiveness audit outputs are verified.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: feature/US-0155-tc-audit-epic-0017
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0563: Test cases written covering all ACs from EPIC-0017 stories (skills integration table, superpowers adoption metrics, US-0126)
- [x] AC-0564: All written test cases executed and Pass/Fail status recorded
- [x] AC-0565: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0156 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0019 Dashboard Cycle History, so that the cycle schema, CLI commands, and extraction guide are verified.
Priority: Medium (P1)
Estimate: M
Status: Done
Branch: feature/US-0156-tc-audit-epic-0019
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0566: Test cases written covering all ACs from EPIC-0019 stories (cycle-complete command, cycle history schema, sdlc-status cycle array, extraction guide)
- [x] AC-0567: All written test cases executed and Pass/Fail status recorded
- [x] AC-0568: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0157 (EPIC-0021): As a QA lead, I want formal test cases written and executed for EPIC-0020 Cross-Dashboard Redesign, so that the shared theme tokens, neutral chrome, status hero, and agent workload widget are verified.
Priority: High (P0)
Estimate: L
Status: Done
Branch: feature/US-0157-tc-audit-epic-0020
DoneDate: 2026-04-27
Acceptance Criteria:

- [x] AC-0569: Test cases written covering all ACs from EPIC-0020 stories (theme.js tokens, render-chrome.js, CSS custom properties, no hex literals, status hero density, agent workload from sdlc-status)
- [x] AC-0570: All written test cases executed and Pass/Fail status recorded
- [x] AC-0571: Any failures result in a logged BUG entry in docs/BUGS.md

```

```

US-0158 (EPIC-0021): As a project lead, I want AI cost data correctly attributed to all stories and bugs (including those worked in worktree branches), so that the Cost Breakdown by Epic chart reflects true spend and zero-cost entries are eliminated.
Priority: High (P0)
Estimate: M
Status: Done
Branch: feature/US-0158-ai-cost-attribution-fix
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0572: Parse-cost-log.js branch-prefix matching is extended to recognise worktree branch patterns (claude/_, and any non-feature/_ branch prefixes used by Claude Code) so sessions worked in worktrees are attributed to the correct story/epic
- [x] AC-0573: A one-time backfill script reads AI_COST_LOG.md entries with branch=null or unmatched branches, uses git log to identify which story was active during each session's timestamp, and writes estimated cost rows to close the data gap
- [x] AC-0574: After backfill, no Done story or Fixed bug dated before 2026-04-24 shows $0 AI cost (excluding stories that genuinely had no Claude usage)
- [x] AC-0575: Cost Breakdown by Epic chart shows non-zero spend for EPIC-0010, EPIC-0012, EPIC-0016, EPIC-0017, EPIC-0019, EPIC-0020, and other epics that were primarily worked in worktrees
- [x] AC-0576: LESSONS.md updated with the worktree branch-naming gap and the fix so future sessions prevent recurrence

```

```

EPIC-0022
Title: Analytics & Charting Enhancements
Status: Done
DoneDate: 2026-04-29
StartDate: 2026-04-24
ReleaseTarget: v2.x
Description: New data visualisations that deepen delivery insight — velocity, throughput, and flow metrics — giving teams a clearer picture of team pace and predictability over time.

```

## User Stories — EPIC-0022: Analytics & Charting Enhancements

```

US-0159 (EPIC-0022): As a project lead, I want a Velocity chart in the Trends tab showing story points (or story count) completed per sprint/week over time, so that I can see team throughput trends and forecast delivery pace.
Priority: Medium (P1)
Estimate: L
Status: Done
Branch: feature/US-0159-velocity-chart
DoneDate: 2026-04-28
Acceptance Criteria:

- [x] AC-0577: Velocity chart renders as a bar chart in the Trends tab, with one bar per completed sprint or rolling week, height representing story count (or t-shirt-size points) completed in that period
- [x] AC-0578: Chart draws data from existing parse-progress.js session logs and RELEASE_PLAN.md story completion dates; no new data-source files are required
- [x] AC-0579: A 4-period rolling average trend line is overlaid on the bars so viewers can distinguish noise from trend
- [x] AC-0580: Chart respects the shared semantic palette from theme.js (no hardcoded hex literals); renders correctly in both light and dark mode

```

```

US-0160 (EPIC-0022): As a developer, I want the remaining Tailwind CSS utility classes in plan-status removed and replaced with the OKLCH CSS custom property system already used throughout the codebase, so that the CDN dependency is eliminated and the styling system is unified across both dashboards.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: bugfix/BUG-0228-0230-remove-cdn-deps
DoneDate: 2026-04-28
Acceptance Criteria:

- [x] AC-0581: The Tailwind CDN <script> tag is removed from the plan-status HTML output; no Tailwind class strings remain in render-html.js, render-shell.js, or render-scripts.js
- [x] AC-0582: All replaced Tailwind utility classes (budget alert banner, filter bar, search input) are implemented as named CSS classes using var(--clr-\*) custom properties consistent with the OKLCH theme system in theme.js
- [x] AC-0583: Dark mode for converted elements works via [data-theme=dark] attribute selectors, not Tailwind dark: variants
- [x] AC-0584: Visual regression — the budget alert banner, filter bar, and search input render identically in both light and dark mode after conversion
- [x] AC-0585: All existing tests pass; no new hex literals are introduced (AC-0498 equivalent enforced for plan-status output)

```

```

US-0161 (EPIC-0022): As a user, I want the About modal on both dashboards to use a redesigned layout with a large full-width hero image at the top and a 3×3 agent roster grid, so that the modal is visually distinctive and the team is showcased prominently.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: bugfix/hierarchy-hidden-default
DoneDate: 2026-04-25
Acceptance Criteria:

- [x] AC-0586: The About modal renders a full-width hero image (team.png) cropped to 400px height at the top of the modal, with object-fit:cover so it fills the space without distortion
- [x] AC-0587: The project title and tagline appear on the same line below the hero image, with the title in the accent colour and the tagline in muted text to its right
- [x] AC-0588: The agent roster renders as a 3×3 grid spanning the full modal width; each cell shows avatar, agent name, and role
- [x] AC-0589: The "View on GitHub" button is removed; the GitHub repo URL appears as an inline text link in the links row, with the "Implemented by" attribution right-aligned on the same row
- [x] AC-0590: The "Links" section label is removed; the modal contains no redundant section headings above the repo/attribution row

```

## EPIC-0023: Dashboard Quality & Reliability

```

EPIC-0023: Dashboard Quality & Reliability
Description: Fix bugs identified by Session 31 Lens code review across both the plan-status and agentic dashboards. Covers chart rendering correctness, CSS token consistency, Stakeholder tab bug-risk accuracy, and agentic dashboard live-update reliability.
Release Target: v2.x
Status: Done
StartDate: 2026-04-29
DoneDate: 2026-04-29
Dependencies: EPIC-0022

```

## User Stories — EPIC-0023: Dashboard Quality & Reliability

```

US-0164 (EPIC-0023): As a developer, I want chart axis labels, grid lines, and legend text to use the correct theme colours in both light and dark mode, so that charts are readable without hardcoded greys.
Priority: High (P1)
Estimate: S
Status: Done
Branch: feature/US-0164-BUG-0242-0244-chart-fixes
DoneDate: 2026-04-29
Acceptance Criteria:

- [x] AC-0591: Chart.defaults.color and Chart.defaults.borderColor resolve to actual colour values at init time using getComputedStyle, not raw CSS custom-property strings
- [x] AC-0592: Canvas gradient color stops use rgba(r, g, b, a) comma-separated syntax, not space-separated rgb(), ensuring compatibility across all browsers
- [x] AC-0593: pvChartColors is defined once in a shared script block (or with window.pvChartColors = window.pvChartColors || ...) — not twice as separate var declarations
- [x] AC-0594: Switching between light and dark mode after visiting the Trends tab updates trend chart label and grid colours (updateTrendsChartTheme added, called from pvSetTheme)

```

```

US-0165 (EPIC-0023): As a project lead, I want the Stakeholder tab to correctly flag epics that have open Critical/High bugs as Needs Attention, so that risk is accurately communicated to stakeholders.
Priority: High (P1)
Estimate: XS
Status: Done
Branch: bugfix/BUG-0239-0241-0248-stakeholder-fixes
DoneDate: 2026-04-29
Acceptance Criteria:

- [x] AC-0595: shEpicCompositeStatus cross-references bugs via story→epic map (using normalizeStoryRef) instead of b.epicId (which is never set)
- [x] AC-0596: Open bug count filter in \_renderStatusHero uses the same canonical denylist pattern as renderStatusTab: !/^(Fixed|Retired|Cancelled|Rejected)/i

```

```

US-0166 (EPIC-0023): As a user, I want patchDOM to preserve branch link anchors in agent task cells and correctly style InProgress stories, so that live updates do not degrade the agentic dashboard display.
Priority: Medium (P1)
Estimate: S
Status: Done
Branch: bugfix/BUG-0245-0246-0247-dashboard-fixes
DoneDate: 2026-04-29
Acceptance Criteria:

- [x] AC-0597: patchDOM updates agent task cell with an <a href="..."> anchor when branch is set, not raw textContent that destroys the link
- [x] AC-0598: isInProgress check in generate-dashboard.js story renderer uses /^In[ -]?Progress$/i regex, matching both 'In Progress' (space) and 'InProgress' (camelCase from update-sdlc-status.js)
- [x] AC-0599: dispatch tag added to appendEventLog tone-map with a distinct evt-dispatch CSS class, making conductor dispatch events visually distinct from story-start events
- [x] AC-0600: \_dispatchCount persists across page loads (initialized from localStorage or computed from status.log)

```

## Epic — EPIC-0028: Agentic Orchestration Engine

```

EPIC-0028: Agentic Orchestration Engine
Description: Close the quality and isolation gaps between the superpowers subagent-driven-development pipeline and the PlanVisualizer DM_AGENT workflow. All four stories shipped: US-0182 pre-dispatch orchestration, US-0183 task lifecycle protocol, US-0184 context curator, US-0185 Conductor dispatch protocol with per-task review gates. EPIC-0028 complete as of Session 47 (2026-05-17).
Release Target: v2.4.0
Status: Done
Dependencies: EPIC-0014, EPIC-0026

```

## User Stories — EPIC-0028: Agentic Orchestration Engine

```

US-0182 (EPIC-0028): As the Conductor, I want the pre-dispatch orchestration engine to drive every story through spec → plan → ready_for_dispatch with Compass/Keystone/Lens review loops and user approval gates, so that specialist agents only start implementation on a reviewed, approved plan.
Priority: High (P1)
Estimate: XL
Status: Done
Branch: feature/US-0181-pre-dispatch-orchestration
Spec: docs/superpowers/specs/2026-05-11-us-0181-pre-dispatch-spec-plan-orchestration-design.md
Plan: docs/superpowers/plans/2026-05-11-us-0181-pre-dispatch-spec-plan-orchestration.md
DoneDate: 2026-05-11
Acceptance Criteria:

- [x] AC-0700: spec-start/spec-await-ac/spec-await-final/plan-start/plan-await-approval CLI commands transition state correctly
- [x] AC-0701: Iteration cap (default 3) auto-escalates to escalated state when exceeded
- [x] AC-0702: Pending Approvals widget appears in Agentic Dashboard sidebar and updates via patchDOM without page reload
- [x] AC-0703: Flag-file approval path (download → docs/pending-approvals/ → apply-pending) works end-to-end
- [x] AC-0704: DM_AGENT verbal-cue gate prompts replace manual CLI instructions for users
- [x] AC-0705: agent-start/agent-done in update-sdlc-status.js auto-regen the Agentic Dashboard

```

```

US-0183 (EPIC-0028): As the Conductor, I want a per-task lifecycle state machine so each specialist agent's work within a story is tracked at task granularity with DONE/DONE_WITH_CONCERNS/NEEDS_CONTEXT/BLOCKED status transitions and smart BLOCKED routing, so that the orchestrator can detect stalls and escalate rather than silently failing.
Priority: High (P1)
Estimate: L
Status: Done
Branch: feature/US-0183-task-lifecycle-protocol
PR: #1037 (merged to develop, Session 45)
DoneDate: 2026-05-14
Dependencies: US-0182 (EPIC-0028)
Additional scope from US-0182 test run:

- plan-update CLI command (set planPath after plan-start)
- specApprove() idempotency guard (double-approve should no-op, not error)
- Verbal-cue fallback cleanup (DM_AGENT should run approve CLI on user's behalf, not show CLI commands)
  Acceptance Criteria:

- [x] AC-0710: tools/agent-lifecycle.js exports start/status/done/blocked commands tracked in sdlc-status.json tasks[] object
- [x] AC-0711: DONE/DONE_WITH_CONCERNS/NEEDS_CONTEXT/BLOCKED state transitions validated; illegal transitions exit 1 with informative message
- [x] AC-0712: BLOCKED smart routing inspects reason text and emits one of: MORE_CONTEXT / UPGRADE_MODEL / SPLIT_TASK / ESCALATE_HUMAN
- [x] AC-0713: After 2 failed BLOCKED resolution attempts, forced human escalation with progress.md BLOCKED entry
- [x] AC-0714: DM_AGENT.md updated with per-task dispatch ritual referencing agent-lifecycle.js
- [x] AC-0715: plan-update --story X --field planPath --value ... command added to agent-spec-plan.js
- [x] AC-0716: specApprove() is idempotent (second call on already-approved spec returns 0, no state change)

```

```

US-0184 (EPIC-0028): As the Conductor, I want a context curator CLI that assembles structured markdown context payloads (task, acceptance criteria, plan excerpt, prior-work summaries, agent-tagged lessons) for sub-agent dispatches, so that specialist agents start with exactly the context they need instead of burning tokens discovering it.
Priority: High (P1)
Estimate: L
Status: Done
Branch: claude/trusting-zhukovsky-cb5402
PR: #1039 (merged to develop, Session 46)
DoneDate: 2026-05-16
Dependencies: US-0182 (EPIC-0028), US-0183 (EPIC-0028)
Spec: docs/superpowers/specs/2026-05-14-us-0184-context-curator-design.md
Plan: docs/superpowers/plans/2026-05-14-us-0184-context-curator.md
Bundled schema patches from US-0183:

- --plan-task-index on agent-lifecycle.js start (optional, stored on task record)
- --summary on agent-lifecycle.js done (optional, rendered in prior-work section)
  Acceptance Criteria:

- [x] AC-0720: tools/agent-context.js generate --story X --agent Y --task-id Z writes a markdown payload to stdout and exits 0 on the happy path
- [x] AC-0721: Payload includes "Your task" plus (when content available) "Story acceptance criteria", "Plan excerpt", "Prior work on this story", "Relevant lessons for <Agent>" — empty sections are suppressed entirely
- [x] AC-0722: --plan-task-index and --summary added as optional CLI flags to agent-lifecycle.js; corresponding task fields default to null and persist when provided
- [x] AC-0723: LESSONS.md @agent: tagging convention is documented; every existing L-XXXX entry receives a canonical tag; validateLessonsTags() returns zero untagged and zero invalid agent names
- [x] AC-0724: DM_AGENT.md §Per-Task Dispatch Ritual is updated with --plan-task-index capture, new step 1b context generation, and --summary on the done row
- [x] AC-0725: Coverage gate (>=80% statements) remains green; all new test files meet the per-file targets in spec §10

```

```

US-0185 (EPIC-0028): As the Conductor, I want automatic per-task Lens review gates after each specialist agent dispatch completes, so that spec compliance and code quality are verified before the next task begins and the pipeline can self-regulate without human intervention between tasks.
Priority: High (P1)
Estimate: XL
Status: Done
Branch: chore/us-0185-spec
PR: #1048 (merged to develop, Session 47)
DoneDate: 2026-05-17
Dependencies: US-0182 (EPIC-0028), US-0183 (EPIC-0028), US-0184 (EPIC-0028)
Spec: docs/superpowers/specs/2026-05-15-us-0185-conductor-dispatch-protocol-design.md
Plan: docs/superpowers/plans/2026-05-17-us-0185-conductor-dispatch-protocol.md
Acceptance Criteria:

- [x] AC-0726: After each task reaches done/done_with_concerns, Conductor auto-dispatches Lens for spec compliance; verdict stored on task.taskReview.specVerdict; stdout token contract (READY_FOR_SPEC → PROCEED_TO_QUALITY → TASK_CLEARED)
- [x] AC-0727: On REQUEST_CHANGES, Conductor routes findings to Forge via forge-retry; loop retries until APPROVED or iterationCap.taskReview (default 2) exhausted; escalates on cap
- [x] AC-0728: After spec compliance passes, Conductor auto-dispatches Lens code quality reviewer; verdict stored on task.taskReview.qualityVerdict; quality retry preserves spec verdict
- [x] AC-0729: sdlc-status.json task schema extended with taskReview: { status, baseSha, headSha, specVerdict, specFindings, qualityVerdict, qualityFindings, forgeRetries, lastRetryTriggeredBy, startedAt, completedAt }; [sha:<commit>] convention added to agent-lifecycle.js done
- [x] AC-0730: DM_AGENT.md §Per-Task Dispatch Ritual updated with 6 edits (BASE_SHA capture, steps 3b/3c/3d review gate loop, automated BLOCKED routing for MORE_CONTEXT/UPGRADE_MODEL); Conductor persona used throughout

```

## Epic — EPIC-0029: Agentic Pipeline UX

```

EPIC-0029: Agentic Pipeline UX
Description: Surface the agentic pipeline's runtime behaviour (US-0182 spec/plan gates, US-0183 task lifecycle, US-0184 context, US-0185 review gates) on the Agentic Dashboard so operators can observe and intervene. First story: US-0186 review-gate visualization.
Release Target: v2.5.0
Status: In Progress
Dependencies: EPIC-0028

```

## User Stories — EPIC-0029: Agentic Pipeline UX

```

US-0186 (EPIC-0029): As an operator, I want the per-task review gate state (US-0185) visible on the Agentic Dashboard so I can see at a glance which tasks have cleared review, which are mid-retry, and which have escalated — without leaving the dashboard.
Priority: High (P1)
Estimate: S
Status: Done
Branch: chore/us-0186-spec
PR: #1055 (merged to develop, Session 48)
DoneDate: 2026-05-18
Dependencies: US-0185 (EPIC-0028)
Spec: docs/superpowers/specs/2026-05-17-us-0186-dashboard-review-gate-visualization-design.md
Plan: docs/superpowers/plans/2026-05-17-us-0186-dashboard-review-gate-visualization.md
Acceptance Criteria:

- [x] AC-0731: Agentic Dashboard topbar has an S/M/L density pill in `mc-topbar-right`; default is L on first load; selection persists across reloads via `localStorage['pv-task-density']`
- [x] AC-0732: Each `done` / `done_with_concerns` task row on an active agent card displays review-gate status in the format defined by the selected density mode (icon-only S / chips M / second-line L)
- [x] AC-0733: `deriveDisplayState(taskReview)` returns the correct struct for all 9 documented state combinations; returns `null` for pre-US-0185 tasks; returns `{ skipped: true }` when `headSha === 'none'`
- [x] AC-0734: All chips, lines, and icons use theme tokens (`--ok`, `--warn`, `--risk`, `--live-accent`) — no hex literals introduced in the review-gate CSS block (per L-0064)
- [x] AC-0735: `⟳` icon animates continuously via `@keyframes pv-rev-spin`; new chips/lines/icons fade in via `@keyframes pv-rev-appear` (200ms); density toggle button background transitions over 150ms; all animations disabled when `prefers-reduced-motion: reduce` is set
- [x] AC-0736: All chips and icons carry `title=` attributes describing the state; `window.pvTaskReviewCap` is emitted as a JS literal in the generated HTML from `plan-visualizer.config.json → orchestration.iterationCap.taskReview` (default 2)

```

## Epic — EPIC-0036: Step 1 Persistence — Repository Foundation (Phase A)

Phase A of the open-core persistence Step 1, per `docs/superpowers/specs/2026-05-19-step-1-repository-abstraction-design.md` § 3 and `docs/superpowers/plans/2026-05-19-step-1-repository-abstraction.md` Phase A. Establishes the repository abstraction skeleton, AST parser/serializer, SQLite datastore with fallback chain, migration framework, and read-only `pv:*` commands. No tool migrations yet — this is the library layer.

```

EPIC-0036: Step 1 Persistence — Repository Foundation (Phase A)
Description: Stand up tools/lib/repository/ with file-lock wrapper, AST parser+serializer, IndexDatastore (better-sqlite3 → node:sqlite → --no-index fallback), schema migrations, MarkdownDatastore, validation/warnings/refresh, Repository singleton, project-state migration framework, and read-only pv:check-upgrade + pv:doctor. Hard gate: every existing markdown source round-trips idempotent-on-second-pass; better-sqlite3 smoke passes on dev matrix; Repository.getInstance opens cleanly.
Release Target: v2.5.0
Status: Done
Dependencies: EPIC-0028
Spec: docs/superpowers/specs/2026-05-19-step-1-repository-abstraction-design.md
Plan: docs/superpowers/plans/2026-05-19-step-1-repository-abstraction.md

```

## User Stories — EPIC-0036: Repository Foundation (Phase A)

```

US-0215 (EPIC-0036): As the Repository owner, I want better-sqlite3 + proper-lockfile added as dependencies with corresponding npm scripts wired in, so that the rest of Phase A has its toolchain available.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: A.1
Branch: claude/trusting-ptolemy-a305f1
PR: (pending — session-50 branch)
DoneDate: 2026-05-20
Acceptance Criteria:

- [x] AC-0853: package.json declares dependencies on better-sqlite3 ^11.5.0 and proper-lockfile ^4.1.2, engines.node >= 22.0.0
- [x] AC-0854: npm scripts plan:index, plan:lint, pv:check-upgrade, pv:upgrade, pv:rollback, pv:doctor are registered
- [x] AC-0855: .gitignore covers .cache/, docs/.pv-state.local.json, docs/.pv-backup/

```

```

US-0216 (EPIC-0036): As any repository caller, I want a cross-platform file-lock wrapper with withFileLock(file, fn) and acquireMany(files) helpers, so that single-file and multi-file lock acquisition happens consistently and lexicographically.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: A.2
Related Bug: BUG-0259
Branch: claude/trusting-ptolemy-a305f1
DoneDate: 2026-05-20
Acceptance Criteria:

- [x] AC-0856: tools/lib/repository/file-lock.js exports withFileLock(file, fn) using proper-lockfile with 30s stale timeout
- [x] AC-0857: acquireMany(files) sorts paths lexicographically before acquisition; release callbacks reverse the order on cleanup
- [x] AC-0858: locks are released even when fn throws (try/finally semantics covered by unit test)
- [x] AC-0859: jest unit test exercises concurrent-write serialisation and add/add scenarios

```

```

US-0217 (EPIC-0036): As the markdown layer, I want an AST parser that splits markdown into an ordered sequence of prose and fenced-block nodes, so that writes to a single block preserve all surrounding prose byte-identically.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: A.3
Branch: claude/trusting-ptolemy-a305f1
DoneDate: 2026-05-20
Acceptance Criteria:

- [x] AC-0860: tools/lib/repository/ast/parser.js exports parseMarkdown(src) returning [{kind:'prose'|'fenced', ...}]
- [x] AC-0861: nodes preserve exact whitespace; concatenating .raw / .text reproduces input byte-identical
- [x] AC-0862: handles edge cases — no fenced blocks, file starting with a fenced block, trailing newline preservation
- [x] AC-0863: jest fixture exists at tests/fixtures/repository/sample-release-plan.md and the round-trip test asserts on real prose interstitials

```

```

US-0218 (EPIC-0036): As the markdown layer, I want a serializer that converts the AST back to markdown plus a round-trip test harness running against every managed production file, so that any parser/serializer drift fails CI before Phase E ships.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: A.4
Branch: claude/trusting-ptolemy-a305f1
DoneDate: 2026-05-20
Dependencies: US-0217 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0864: serializer exports serializeAst, replaceBlock(ast, idx, newBody), insertBlock(ast, beforeIdx, body)
- [x] AC-0865: replaceBlock rewrites only the targeted fenced block; surrounding prose remains byte-identical
- [x] AC-0866: round-trip harness at tests/integration/repository/round-trip.test.js iterates over docs/RELEASE_PLAN.md, BUGS.md, LESSONS.md, TEST_CASES.md, ID_REGISTRY.md
- [x] AC-0867: every existing production file passes idempotent-on-second-pass round-trip (Phase A hard gate)

```

```

US-0219 (EPIC-0036): As any repository caller, I want an IndexDatastore that prefers better-sqlite3, falls back to node:sqlite (Node 22+), and finally degrades to a --no-index legacy mode, so that PlanVisualizer keeps working on platforms without native build support.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: A.5
DoneDate: 2026-05-20
Acceptance Criteria:

- [x] AC-0868: openIndexDatastore({path}) auto-detects in order: better-sqlite3 → node:sqlite → no-index
- [x] AC-0869: WAL mode enabled on open (journal_mode pragma returns 'wal')
- [x] AC-0870: --no-index mode (or PV_NO_INDEX=1) returns a no-op datastore that doesn't throw on exec/prepare
- [x] AC-0871: PRAGMA foreign_keys = ON, synchronous = NORMAL applied at open time

```

```

US-0220 (EPIC-0036): As the indexer, I want SQLite schema migrations 001 + 002 with a meta_status('schema_version') gate, so that the schema evolves predictably across upgrades.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: A.6
DoneDate: 2026-05-20
Dependencies: US-0219 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0872: migrations/001_initial_schema.sql creates epics, stories, acs, planning_tasks, bugs, lessons, test_cases, id_registry, sdlc_tasks, sdlc_events, sdlc_programme, cost_rows, coverage, meta_sources, meta_status, warnings
- [x] AC-0873: migrations/002_normalised_refs.sql creates story_dependencies, epic_dependencies, lesson_agents, bug_stories with proper FKs and ON DELETE CASCADE
- [x] AC-0874: applySchemaMigrations is idempotent — running twice does not fail and leaves schema_version unchanged

```

```

US-0221 (EPIC-0036): As any repository caller, I want a MarkdownDatastore that owns reading and (later in Phase E) writing managed markdown files, so that AST operations and source-meta lookups are encapsulated.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: A.7
DoneDate: 2026-05-20
Dependencies: US-0217 (EPIC-0036), US-0218 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0875: MarkdownDatastore.readAst(rel) returns the parsed AST for a managed path
- [x] AC-0876: sourceMeta(rel) returns { mtime, size, hash:sha256 } for staleness detection
- [x] AC-0877: writeAst(rel, ast) writes through the file lock and an atomic rename via .tmp

```

```

US-0222 (EPIC-0036): As any repository caller, I want validation tiers, a warnings channel, and a mtime+hash refresh function, so that referential integrity failures are surfaced consistently and the index stays in sync with markdown.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: A.8
DoneDate: 2026-05-20
Acceptance Criteria:

- [x] AC-0878: validation.js exports TIER (error/warning/report), RULES map, classify(violation), and a ValidationError class
- [x] AC-0879: WarningsChannel appends one JSON row per violation to .cache/repo-warnings.jsonl
- [x] AC-0880: refresh({datastores, sources}) uses mtime+size first-pass, recomputes hash only on suspicion of change
- [x] AC-0881: refresh returns { sources: [...], entitiesAffected: [...] } and is safe to call repeatedly

```

```

US-0223 (EPIC-0036): As any caller, I want Repository.getInstance() as a singleton that auto-refreshes on first call and at every agent-dispatch start, so that cross-process freshness is guaranteed without manual orchestration.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: A.9
DoneDate: 2026-05-20
Dependencies: US-0219 (EPIC-0036), US-0220 (EPIC-0036), US-0221 (EPIC-0036), US-0222 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0882: Repository.getInstance({root}) returns the same instance across calls; Repository.\_reset() releases for tests
- [x] AC-0883: getInstance auto-runs refresh() once at construction; subsequent dispatch-prelude calls reuse the cheap mtime+size pass
- [x] AC-0884: orchestrator/spawn.js (if present) calls Repository.getInstance().refresh() at the top of every dispatch

```

```

US-0224 (EPIC-0036): As an upgrade orchestrator, I want a project-state migration framework with pv-state read/write, backup snapshots, and a migration runner, so that future migrations (001, 002, 003) plug in declaratively.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: A.10
DoneDate: 2026-05-20
Acceptance Criteria:

- [x] AC-0885: tools/lib/migrations/pv-state.js distinguishes committed state (docs/.pv-state.json with planvisualizerVersion + appliedMigrations) from local state (docs/.pv-state.local.json with lastUpgradeAt + lastUpgradeBy)
- [x] AC-0886: backup.js snapshot({root, label, files}) copies files into docs/.pv-backup/<label>/ preserving relative paths
- [x] AC-0887: backup.js restore({root, label}) reverses the snapshot; throws on missing label
- [x] AC-0888: migrations/index.js exports pending({root}) and run({root, dryRun, actor}); idempotent and writes pv-state on success

```

```

US-0225 (EPIC-0036): As a user upgrading PlanVisualizer, I want read-only pv:check-upgrade and pv:doctor commands plus a better-sqlite3 install smoke check, so that I can introspect upgrade state and diagnose issues without risk.
Priority: Medium (P2)
Estimate: S
Status: Done
Plan Task: A.11
DoneDate: 2026-05-20
Dependencies: US-0224 (EPIC-0036), US-0223 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0889: npm run pv:check-upgrade prints installed version, project-state version, applied migrations, pending migrations, and warns on mismatch without failing
- [x] AC-0890: npm run pv:doctor prints repo mode (better-sqlite3 / node:sqlite / no-index), warnings file path, total warnings, count-by-code
- [x] AC-0891: better-sqlite3 in-memory smoke test passes on darwin-arm64, darwin-x64, linux-x64; fallback to node:sqlite verified on a CI matrix entry

```

## Epic — EPIC-0037: Step 1 Persistence — Indexer as Spectator (Phase B)

Phase B of Step 1. Per-file indexers populate the SQLite index from markdown; `generate-plan.js` emits the index alongside HTML/JSON; cross-entity validators run; `plan:lint` reports tiered violations. No tool migrations yet — the index just shadows the truth.

```

EPIC-0037: Step 1 Persistence — Indexer as Spectator (Phase B)
Description: Build per-source indexers (release-plan, bugs, lessons, test-cases, id-registry, sdlc-status), wire them into generate-plan.js, implement cross-entity referential checks, and ship npm run plan:lint. Hard gate: a full session produces an index consistent with markdown, with warnings rate < 10/session on current production data.
Release Target: v2.5.0
Status: Done
Dependencies: EPIC-0036

```

## User Stories — EPIC-0037: Indexer as Spectator (Phase B)

```

US-0226 (EPIC-0037): As the indexer, I want six per-source indexer functions that populate the SQLite tables from markdown/JSON, so that the index can be rebuilt from any clean checkout.
Priority: High (P1)
Estimate: L
Status: Done
Plan Task: B.1
DoneDate: 2026-05-20
Dependencies: US-0220 (EPIC-0036), US-0221 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0892: indexers/release-plan-indexer.js ingests epics, stories, ACs with source_file/source_line provenance
- [x] AC-0893: indexers/bugs-indexer.js, lessons-indexer.js, test-cases-indexer.js, id-registry-indexer.js, sdlc-status-indexer.js each ingest their respective sources
- [x] AC-0894: indexers/index.js exports indexAll({index, markdown, warningsChannel}) returning {counts, warnings}
- [x] AC-0895: indexing an empty/missing source emits zero counts and zero warnings (no throw)

```

```

US-0227 (EPIC-0037): As the build pipeline, I want generate-plan.js to emit the SQLite index alongside the existing HTML/JSON outputs, so that the index always reflects the latest markdown after every build.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: B.2
DoneDate: 2026-05-20
Dependencies: US-0226 (EPIC-0037)
Acceptance Criteria:

- [x] AC-0896: tools/generate-plan.js calls indexAll(...) after writing HTML/JSON and logs the counts
- [x] AC-0897: tools/plan-index.js exists as a standalone CLI mapped to npm run plan:index for manual rebuilds
- [x] AC-0898: failure in the index emit step does not abort the HTML build (best-effort during Phase B)

```

```

US-0228 (EPIC-0037): As the validation layer, I want a cross-entity validator that runs after every indexAll pass, so that orphan ACs, dangling dependencies, and id-registry drift surface automatically.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: B.3
Related Bug: BUG-0258
DoneDate: 2026-05-20
Dependencies: US-0226 (EPIC-0037)
Acceptance Criteria:

- [x] AC-0899: validators/cross-entity.js detects dangling story/epic dependencies via LEFT JOIN
- [x] AC-0900: it detects id-registry drift (next_id ≤ max actual ID) per sequence
- [x] AC-0901: detects orphan ACs (acs.story_id with no matching story)

```

```

US-0229 (EPIC-0037): As a maintainer, I want npm run plan:lint to print tiered violations (errors / warnings / reports) and exit non-zero only on errors, so that data-quality regressions get caught in CI without blocking local development.
Priority: Medium (P2)
Estimate: S
Status: Done
Plan Task: B.4
DoneDate: 2026-05-20
Dependencies: US-0228 (EPIC-0037)
Acceptance Criteria:

- [x] AC-0902: tools/plan-lint.js outputs counts per tier and lists each violation with one-line summary
- [x] AC-0903: exit code is 1 only if errors-tier is non-empty; warnings/reports do not fail the build at Phase B
- [x] AC-0904: Phase B hard gate verified — warnings on current production data < 10

```

## Epic — EPIC-0038: Step 1 Persistence — First Read Consumer (Phase C)

Phase C of Step 1. Migrates the dashboard's read path from re-parsing markdown to querying the repo, behind a feature flag, with a byte-identical parity test as the gate.

```

EPIC-0038: Step 1 Persistence — First Read Consumer (Phase C)
Description: Implement base + entity read APIs (stories, epics, ACs), then migrate dashboard rendering to read via the repository instead of re-parsing markdown. Feature-flagged with PV_DASHBOARD_VIA_REPO=1; flag flipped to default once snapshot parity holds.
Release Target: v2.5.0
Status: Done
Dependencies: EPIC-0037

```

## User Stories — EPIC-0038: First Read Consumer (Phase C)

```

US-0230 (EPIC-0038): As any consumer, I want repository read APIs (repo.stories, repo.epics, repo.acs) with list filters, so that downstream tools don't need to re-parse markdown for the same data.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: C.1
DoneDate: 2026-05-20
Dependencies: US-0226 (EPIC-0037)
Acceptance Criteria:

- [x] AC-0905: tools/lib/repository/entities/base-repo.js exports a BaseRepo class with get(id), list(), and a root path for write APIs (Phase E)
- [x] AC-0906: story-repo.js, epic-repo.js, ac-repo.js wire into Repository as repo.stories, repo.epics, repo.acs with list filters (epicId, status, storyId)
- [x] AC-0907: column→property mapping (e.g. epic_id → epicId, pr_number → prNumber) is consistent across entity repos

```

```

US-0231 (EPIC-0038): As the dashboard consumer, I want generate-plan.js to read epics/stories/ACs through the repository under a PV_DASHBOARD_VIA_REPO=1 flag, so that we can validate parity before deleting the legacy parse path.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: C.2
DoneDate: 2026-05-20
Dependencies: US-0230 (EPIC-0038)
Acceptance Criteria:

- [x] AC-0908: PV_DASHBOARD_VIA_REPO=1 path uses repo.stories.list() / repo.epics.list() / repo.acs.list() to feed renderHtml
- [x] AC-0909: mergeRepoData shim overlays repo-sourced structural data on legacy computed fields (costs, snapshots) without breaking renderHtml's contract
- [x] AC-0910: snapshot test runs both paths and diffs docs/plan-status.html — zero meaningful semantic diff
- [x] AC-0911: flag default flipped to PV_DASHBOARD_VIA_REPO=1 with PV_DASHBOARD_VIA_REPO=0 left as a fallback escape hatch

```

## Epic — EPIC-0042: Step 1 Persistence — Indexer Hardening (Phase C.5)

Phase C.5 of Step 1 — pre-flight for Phase D. Closes three indexer gaps surfaced by the Phase C parity gate (L-0075 prose-node scan, L-0076 silent CHECK rejections, L-0077 priority shape) so the SdlcStatus cutover starts from a complete, normalized SQLite baseline. Once all three stories land, AC-0911 (the deferred PV_DASHBOARD_VIA_REPO default flip) can be closed separately.

```

EPIC-0042: Step 1 Persistence — Indexer Hardening (Phase C.5)
Description: Widen release-plan-indexer to scan prose AST nodes; surface CHECK-rejected rows via a rejected-rows counter and migrate the schema to accept Retired; normalize priority at indexer write time. Each story corresponds to one lesson captured in Session 53 (L-0075/L-0076/L-0077). Hard gate: parity rerun on production RELEASE_PLAN.md shows zero "in legacy, not in repo" entity drops.
Release Target: v2.5.0
Status: Done
Dependencies: EPIC-0038

```

## User Stories — EPIC-0042: Indexer Hardening (Phase C.5)

```

US-0253 (EPIC-0042): As an indexer consumer, I want release-plan-indexer.js to scan both fenced and prose AST nodes, so that ~31 entities currently in prose nodes enter SQLite and the repo path matches legacy parity without falling back.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: C5.1
DoneDate: 2026-05-21
Dependencies: US-0227 (EPIC-0037), US-0230 (EPIC-0038)
Related Lesson: L-0075
Acceptance Criteria:

- [x] AC-0980: release-plan-indexer.js iterates prose nodes in addition to kind === 'fenced'; production index shows >0 prose entities ingested
- [x] AC-0981: parity gate run with PV_DASHBOARD_VIA_REPO=1 on production docs/RELEASE_PLAN.md shows zero "in legacy, not in repo" entity drops (instrumented in dashboard-repo-reader.js)
- [x] AC-0982: plan:lint warns when an entity header lives in a prose node that wouldn't have been indexed pre-fix (regression guard so the gap never silently reopens)

```

```

US-0254 (EPIC-0042): As an indexer maintainer, I want CHECK-rejected rows surfaced via a rejected-rows counter and the schema migrated to accept Retired, so that INSERT OR IGNORE never silently drops valid data.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: C5.2
DoneDate: 2026-05-21
Dependencies: US-0227 (EPIC-0037)
Related Lesson: L-0076
Acceptance Criteria:

- [x] AC-0983: Migration 003 extends epics.status and stories.status CHECK to include 'Retired'; existing rows unaffected
- [x] AC-0984: indexer surfaces a rejected_rows counter in its return value; release-plan-indexer.js logs each CHECK violation with id + reason
- [x] AC-0985: plan:lint emits a warning when rejected_rows > 0 so silently-dropped entities surface during normal lint runs (not just parity audits)

```

```

US-0255 (EPIC-0042): As a future repo consumer, I want priority normalized at indexer write time, so that "High (P0)" and "P0" never coexist in the database and read APIs return a single stable shape.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: C5.3
DoneDate: 2026-05-21
Dependencies: US-0227 (EPIC-0037)
Related Lesson: L-0077
Acceptance Criteria:

- [x] AC-0986: release-plan-indexer.js normalizes priority strings (e.g. "High (P0)" → "P0") before insert, using the same logic as tools/lib/parse-release-plan.js
- [x] AC-0987: unit test inserts raw-format priority "High (P0)" and asserts stored value is "P0"; same coverage for Medium/Low variants
- [x] AC-0988: dashboard-repo-reader.js shim no longer needs to prefer legacy priority — story-repo returns the normalized value directly (shim simplified accordingly)

```

## Epic — EPIC-0043: Post-C.5 Indexer Hygiene

Standalone follow-up to EPIC-0042 (Phase C.5). Closes ENH-0003 (bugs/lessons table CHECK divergence + sweep all 5 remaining indexers with the shared try/catch pattern) and ENH-0004 (14 duplicate AC declarations + 3 duplicate BUG declarations in production markdown). Lands before Phase D so D contributors start with `plan:lint` returning 0/0/0.

```

EPIC-0043: Post-C.5 Indexer Hygiene
Description: Resolve duplicate-ID data drift in docs/RELEASE_PLAN.md and docs/BUGS.md. Migration 004 widens bugs.status CHECK to canonical set Open|In Progress|Fixed|Verified|WontFix|Closed. Extract the C5.2 inline tryInsert helper to tools/lib/repository/insert-helper.js. Sweep all 5 remaining indexers (bugs, lessons, test-cases, id-registry, sdlc-status) so CHECK + PRIMARYKEY/UNIQUE violations surface as warnings.
Release Target: v2.5.0
Status: Done
Dependencies: EPIC-0042

```

## User Stories — EPIC-0043: Post-C.5 Indexer Hygiene

```

US-0256 (EPIC-0043): As a future indexer contributor, I want all 5 remaining indexers to use a shared try/catch helper that surfaces SQLite CHECK + duplicate-ID violations as warnings, so silent data drops are never hidden again.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: Tasks 3 & 4 of 2026-05-21-post-c5-hygiene.md
DoneDate: 2026-05-21
Dependencies: US-0253 (EPIC-0042)
Related Enhancement: ENH-0003
Acceptance Criteria:

- [x] AC-0989: Migration 004 widens bugs.status CHECK to accept 'Verified', 'WontFix', 'Closed'; existing rows preserved; unknown statuses still rejected
- [x] AC-0990: Shared createTryInsert helper exists at tools/lib/repository/insert-helper.js with dedicated unit test (5 cases: success, CHECK rejection, PRIMARYKEY rejection, UNIQUE rejection, rethrow on unexpected error)
- [x] AC-0991: All 6 indexers (release-plan + bugs + lessons + test-cases + id-registry + sdlc-status) wrap INSERTs via the shared helper; CHECK + PRIMARYKEY + UNIQUE violations surface as warnings
- [x] AC-0992: docs/BUGS.md format-doc convention line lists the new canonical status set (Open | In Progress | Fixed | Verified | WontFix | Closed)

```

```

US-0257 (EPIC-0043): As a maintainer, I want all duplicate ACs and BUG declarations resolved in production markdown so plan:lint returns 0/0/0 and the indexer sweep doesn't break CI on bad data.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: Tasks 1 & 2 of 2026-05-21-post-c5-hygiene.md
DoneDate: 2026-05-21
Dependencies: (none — must ship before US-0256 in the same PR)
Related Enhancement: ENH-0004
Acceptance Criteria:

- [x] AC-0993: 14 duplicate AC declarations (AC-0150..0153, AC-0334..0343) resolved in docs/RELEASE_PLAN.md via diff-each-pair
- [x] AC-0994: 3 duplicate BUG declarations (BUG-0098, BUG-0099, BUG-0100) resolved in docs/BUGS.md
- [x] AC-0995: plan:lint returns errors: 0, warnings: 0, reports: 0 on production data

```

## Epic — EPIC-0044: Pre-Phase-D Cleanup

Address three deferred items from EPIC-0043's Session 55 close before Phase D starts: delete misplaced US-0083 declaration in EPIC-0004 section of RELEASE_PLAN.md (canonical placement at EPIC-0014 retained); delete orphaned AC-0154..0164 planning blocks (pre-implementation cruft that diverged from canonical Done versions); renumber Phase D plan doc's "Migration 002" references to "Migration 005" to reflect that Migrations 003 (C.5) and 004 (EPIC-0043) have shipped. Pure janitorial — no code touched, no tests added.

```

EPIC-0044: Pre-Phase-D Cleanup
Description: Pre-Phase-D doc hygiene: delete misplaced US-0083 and orphan AC-0154..0164 planning blocks from RELEASE_PLAN.md; renumber Phase D's Migration 002 references to Migration 005 across RELEASE_PLAN.md (EPIC-0039 description + US-0233 + US-0239 ACs) and the Phase D plan doc (8 refs).
Release Target: v2.5.0
Status: Done
Dependencies: EPIC-0043

```

## User Stories — EPIC-0044: Pre-Phase-D Cleanup

```

US-0258 (EPIC-0044): As a Phase D contributor, I want pre-existing planning-doc cruft cleaned up before D.1 starts, so I'm reading accurate doc references and `grep` produces no false-positive duplicates.
Priority: Low (P2)
Estimate: S
Status: Done
Branch: chore/pre-d-cleanup
DoneDate: 2026-05-21
Dependencies: None
Acceptance Criteria:

- [x] AC-1010: docs/RELEASE_PLAN.md has zero duplicate US-0083 occurrences (misplaced block in EPIC-0004 section deleted; canonical placement at EPIC-0014 retained)
- [x] AC-1011: docs/RELEASE_PLAN.md has zero unfenced/stale AC-0154..0164 planning blocks (orphan block deleted; canonical Done versions at EPIC-0008 retained)
- [x] AC-1012: docs/superpowers/plans/2026-05-19-step-1-repository-abstraction.md Phase D references use "Migration 005" not "Migration 002"; corresponding paths updated (002-ingest-sdlc-status.js → 005-ingest-sdlc-status.js); RELEASE_PLAN.md EPIC-0039 description and dependent ACs (AC-0916, US-0233, US-0239) reflect the new number

```

## Epic — EPIC-0039: Step 1 Persistence — SdlcStatus Cutover (Phase D)

Phase D of Step 1 — the biggest phase. Promotes SQLite to authoritative for tool-emitted state. `sdlc-status.json` becomes a per-event mirror written by the repo. Four lifecycle writers migrate in a single coordinated PR.

```

EPIC-0039: Step 1 Persistence — SdlcStatus Cutover (Phase D)
Description: SdlcStatus moves from JSON-file-authoritative to SQLite-authoritative with a per-event JSON mirror (file-locked, SQL-requeried) for live-dashboard parity. Migration 005 ingests existing JSON. agent-lifecycle.js, update-sdlc-status.js, agent-task-review.js, agent-spec-plan.js all migrate to write through the repo in one PR. pv:upgrade and pv:rollback become write-capable.
Release Target: v2.5.0
Status: To Do
Dependencies: EPIC-0038, EPIC-0042

```

## User Stories — EPIC-0039: SdlcStatus Cutover (Phase D)

```

US-0232 (EPIC-0039): As a tool writing lifecycle state, I want SdlcEventRepo, SdlcTaskRepo, and SdlcProgrammeRepo with a re-query-inside-lock JSON mirror, so that concurrent writes don't leave docs/sdlc-status.json out of sync with SQL.
Priority: High (P1)
Estimate: L
Status: To Do
Plan Task: D.1
Dependencies: US-0223 (EPIC-0036)
Acceptance Criteria:

- [ ] AC-0912: sdlc-event-repo.js exposes record(event) + list({storyId, since}); record inserts SQL row then writes JSON mirror
- [ ] AC-0913: sdlc-task-repo.js exposes upsert(task) with FIELD_MAP for camelCase ↔ snake_case, preserves unset fields on partial updates
- [ ] AC-0914: sdlc-programme-repo.js exposes set/get/all with JSON value column
- [ ] AC-0915: SdlcMirror.write() holds a file lock on docs/sdlc-status.json and re-queries SQL inside the lock; concurrent record() calls preserve all events
- [x] AC-1013: Writers throw, indexers warn — the createTryInsert helper (shipped in EPIC-0043) is reserved for indexer-side use; all Phase D writers (SdlcEventRepo, SdlcTaskRepo, SdlcProgrammeRepo, Migration 005, and the D.3–D.6 lifecycle writers) propagate SQLITE*CONSTRAINT*\* errors as exceptions rather than swallowing them as warnings. Verified by a unit test in tests/unit/repository/sdlc-repos.test.js that asserts SdlcEventRepo.record() throws on a forced NOT NULL constraint violation.

```

```

US-0233 (EPIC-0039): As an upgrading user, I want Migration 005 to ingest existing docs/sdlc-status.json into SQLite once, so that no in-flight lifecycle state is lost during the cutover.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: D.2
DoneDate: 2026-05-22
Dependencies: US-0232 (EPIC-0039), US-0224 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0916: migrations/005-ingest-sdlc-status.js up({root}) reads docs/sdlc-status.json, upserts tasks, records events, sets programme entries
- [x] AC-0917: idempotent — second run hashes the source JSON and is a no-op when hash matches meta_status('migration_005_hash') (the post-ingest hash also covers the case where the file has been re-rendered to the canonical mirror format on disk)
- [x] AC-0918: missing source file results in {skipped:'no-file'}, not an error

```

```

US-0234 (EPIC-0039): As the Conductor, I want tools/agent-lifecycle.js to write task lifecycle state through the repository, so that lifecycle events benefit from SQLite-row-level concurrency.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: D.3
DoneDate: 2026-05-22
Dependencies: US-0232 (EPIC-0039)
Acceptance Criteria:

- [x] AC-0919: tools/agent-lifecycle.js no longer fs.write{File,FileSync}'s docs/sdlc-status.json directly
- [x] AC-0920: start command upserts the task and records an agent-start event in one transaction
- [x] AC-0921: done command upserts (status, completedAt, summary, headSha) and records agent-done; existing tests pass unchanged

```

```

US-0235 (EPIC-0039): As the Conductor, I want tools/update-sdlc-status.js to write through the repository for every event kind, so that dashboard live-update parity is preserved post-cutover.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: D.4
DoneDate: 2026-05-22
Dependencies: US-0232 (EPIC-0039)
Acceptance Criteria:

- [x] AC-0922: every existing event-kind path (agent-start, agent-done, dispatch, programme-conductor-dispatch, programme-shadow-merge) uses repo.sdlcEvents.record or repo.sdlcTasks.upsert
- [x] AC-0923: integration tests in tests/integration/dashboard-task-review-flow.test.js pass without modification
- [x] AC-0924: docs/sdlc-status.json mirror is byte-equivalent to legacy output for a fixture event stream

```

```

US-0236 (EPIC-0039): As the Conductor, I want tools/agent-task-review.js to persist taskReview substructure via the repository, so that the JSON column round-trips cleanly through SQLite.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: D.5
DoneDate: 2026-05-22
Dependencies: US-0232 (EPIC-0039)
Acceptance Criteria:

- [x] AC-0925: spec verdict + spec findings persist via repo.sdlcTasks.upsert({id, taskReview: {...}})
- [x] AC-0926: quality verdict + quality findings persist on the same task, preserving spec verdict
- [x] AC-0927: existing tests covering the review-gate state machine pass without changes

```

```

US-0237 (EPIC-0039): As the Conductor, I want tools/agent-spec-plan.js to write spec/plan state transitions via the repository, so that no tool bypasses SQLite for sdlc-status.json after the cutover.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: D.6
DoneDate: 2026-05-22
Dependencies: US-0232 (EPIC-0039)
Acceptance Criteria:

- [x] AC-0928: spec-start, spec-await-ac, spec-await-final, plan-start, plan-await-approval, plan-update commands all use repo.sdlcProgramme.set + repo.sdlcEvents.record (story orchestration lives at programme level — sdlcTasks is for work-task lifecycle; see D.6 dispatch note)
- [x] AC-0929: specApprove() idempotency guard (BUG handled in US-0183) preserved — verified by tests/unit/agent-spec-plan-repo.test.js "BUG-0183 / AC-0929" test
- [x] AC-0930: grep -rn "fs.writeFileSync.\*sdlc-status.json" tools/ returns nothing — end-state Phase D hard gate verified across all four writers

```

```

US-0238 (EPIC-0039): As the dashboard owner, I want a live-dashboard parity test that proves concurrent record() calls don't lose events, so that the file-locked re-query-inside-lock pattern is verified end-to-end.
Priority: High (P1)
Estimate: S
Status: Done
Plan Task: D.7
DoneDate: 2026-05-22
Dependencies: US-0232 (EPIC-0039)
Acceptance Criteria:

- [x] AC-0931: tests/integration/repository/live-dashboard-parity.test.js replays a fixture event stream of 12 interleaved events across all four Phase D writers (agent-lifecycle, update-sdlc-status, agent-task-review, agent-spec-plan) and asserts SQL-owned-key byte parity between the on-disk mirror and a fresh SdlcMirror.\_renderFromSql(); also documents the dashboard's live-update path (tools/generate-dashboard.js:4137 fetch('./sdlc-status.json')) so byte parity == live-dashboard parity
- [x] AC-0932: Process-restart parity — `Repository._reset()` between every dispatch simulates fresh processes; state written by writer A in process N is visible to writer B in process N+1; refresh() is idempotent (no row duplication); SQL-owned-key byte parity still holds
- [x] AC-0933: Phase D hard gate verified — full suite (1433 tests) passes, coverage 87.95% stmts, plan:lint 0/0/0, lint/prettier clean; `grep -rn "fs.writeFileSync.*sdlc-status\|atomicReadModifyWriteJson.*sdlc-status" tools/ | grep -v test` returns empty

```

```

US-0239 (EPIC-0039): As a user upgrading, I want write-capable pv:upgrade and pv:rollback commands, so that Migration 005 (and future migrations) can actually be applied with backup/restore safety.
Priority: High (P1)
Estimate: M
Status: Done
Plan Task: D.8
DoneDate: 2026-05-22
Dependencies: US-0233 (EPIC-0039), US-0224 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0934: pv:upgrade refuses to run on a dirty working tree unless --force; lists pending migrations and applies them in order
- [x] AC-0935: pv:rollback with --to <label> restores docs/.pv-backup/<label>/; without --to lists available backups
- [x] AC-0936: each migration snapshots its touched files into docs/.pv-backup/pre-<id>/ before mutating
- [x] AC-0937: CI fixture run upgrades a v2.4-shaped fixture project end-to-end without data loss
- [x] AC-1014: `docs/sdlc-status.json` is removed from the indexer registry and `MANAGED_SOURCES` (the `sdlc-status-indexer.js` file is retained as reference with a retirement comment, slated for deletion in Phase E); a regression test under `tests/unit/repository/indexers/` verifies that (a) `MANAGED_SOURCES` no longer contains `docs/sdlc-status.json` and (b) `indexAll` does not crash when invoked against a tree containing a post-D.3 object-shape mirror — closes the circular re-ingest crash that would otherwise hit any `plan:index` after `pv:upgrade`

```

## Epic — EPIC-0040: Step 1 Persistence — Planning Writers (Phase E)

Phase E of Step 1. The biggest payload of code: write APIs for human-authored entities with AST prose preservation, ID allocator under file lock, multi-entity transactions, Migration 001 normalisation, and migration of all remaining planning writers.

```

EPIC-0040: Step 1 Persistence — Planning Writers (Phase E)
Description: Write APIs for stories, epics, ACs, bugs, lessons, test_cases, id_registry land with AST-preserving serializers. ID allocator bypasses the index and writes ID_REGISTRY.md under a file lock. repo.transaction((tx) => ...) lands with lexicographic lock acquisition + batched markdown writes at commit. Migration 001 normalises fenced blocks one-shot; user reviews the diff. agent-context.js, generate-plan.js (writer paths), and sync-github.js migrate in one PR. Final round-trip gate on post-Migration-001 production files.
Release Target: v2.5.0
Status: Done
DoneDate: 2026-05-25
Dependencies: EPIC-0039

```

## User Stories — EPIC-0040: Planning Writers (Phase E)

```

US-0240 (EPIC-0040): As any planning writer, I want update/create APIs on stories, epics, ACs, bugs, lessons, test_cases, planning_tasks with AST-preserving serializers, so that mutations replace exactly the targeted fenced block.
Priority: High (P1)
Estimate: XL
Status: Done
Branch: feature/US-0240-writer-apis
PR: #1124
DoneDate: 2026-05-25
Plan Task: E.1
Dependencies: US-0230 (EPIC-0038), US-0218 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0938: story-repo.update(id, fn) reads under file lock, applies fn to a draft, validates, AST-replaces, and mirrors to SQL
- [x] AC-0939: same pattern implemented for epic-repo, ac-repo, bug-repo, lesson-repo, test-case-repo, task-repo
- [x] AC-0940: serializers/{entity}-serializer.js emits the canonical fenced-block body matching current production file formatting
- [x] AC-0941: ValidationError thrown on invalid Status enum, duplicate ID, or malformed block (error-tier per validation.js)
- [x] AC-0942: surrounding prose remains byte-identical after any update (regression test against fixture)

```

```

US-0241 (EPIC-0040): As a story creator, I want repo.idRegistry.allocate(sequence, count) that bypasses the index and reads/writes ID_REGISTRY.md under a file lock, so that allocations never collide across concurrent writers.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0241-id-allocator
PR: #1126
DoneDate: 2026-05-25
Plan Task: E.2
Related Bug: BUG-0258
Acceptance Criteria:

- [x] AC-0943: id-allocator.js reads ID_REGISTRY.md inside withFileLock, bumps next_id by count, returns the allocated IDs
- [x] AC-0944: bumps last_assigned to the highest allocated ID; rewrites the registry table row in place preserving column alignment
- [x] AC-0945: count=1 returns a string; count>1 returns an array of contiguous IDs

```

```

US-0242 (EPIC-0040): As any multi-entity writer, I want repo.transaction((tx) => ...) that batches markdown writes until commit in lexicographic lock order, so that story+ACs+ID-registry mutations are atomic.
Priority: High (P1)
Estimate: L
Status: Done
Branch: feature/US-0242-transaction-wrapper
PR: #1131
DoneDate: 2026-05-25
Plan Task: E.3
Dependencies: US-0240 (EPIC-0040), US-0241 (EPIC-0040)
Acceptance Criteria:

- [x] AC-0946: transaction(fn) opens a SQLite BEGIN, runs fn against a proxy, acquires file locks in lexicographic path order, flushes pending markdown writes, COMMITs
- [x] AC-0947: throw inside fn rolls back SQLite and discards staged markdown writes (no files modified)
- [x] AC-0948: tx.idRegistry.allocate inside a transaction reserves IDs but doesn't write ID_REGISTRY.md until commit; another process blocks on the lock
- [x] AC-0949: each entity repo implements an \*InTransaction variant that stages into ctx.pendingWrites

```

```

US-0243 (EPIC-0040): As an upgrading user, I want Migration 001 to normalise all managed markdown via two-pass AST round-trip, so that Phase E writes start from a canonical baseline.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0243-migration-001
PR: #1129
DoneDate: 2026-05-25
Plan Task: E.4
Dependencies: US-0218 (EPIC-0036)
Acceptance Criteria:

- [x] AC-0950: migrations/001-normalise-fenced-blocks.js applies parse→serialise→parse→serialise to RELEASE_PLAN.md, BUGS.md, LESSONS.md, TEST_CASES.md (ID_REGISTRY.md excluded — pipe-table format has no serializer; US-0241's id-allocator manipulates rows in-place)
- [x] AC-0951: writes back only when result differs from input; second run is a no-op
- [x] AC-0952: user reviews the diff against <root>/.pv-cache/docs-pre-norm before committing; explicit human approval gate (relocated from /tmp/ per CodeQL js/insecure-temporary-file)

```

```

US-0244 (EPIC-0040): As the context curator, I want tools/agent-context.js to write any managed-path mutations through the repository, so that the Phase F CI rule passes.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0244-agent-context
PR: #1133
DoneDate: 2026-05-25
Plan Task: E.5
Dependencies: US-0240 (EPIC-0040)
Acceptance Criteria:

- [x] AC-0953: tools/agent-context.js any task-summary update uses repo.sdlcTasks.upsert (Outcome A: Phase D already migrated; hard-gate test prevents regression)
- [x] AC-0954: tests/integration/agent-context-flow.test.js passes
- [x] AC-0955: grep -n "fs.write\|fs.append" tools/agent-context.js shows only writes to exempt paths (zero managed writes today; locked by tests/integration/agent-context-grep-no-direct-writes.test.js)

```

```

US-0245 (EPIC-0040): As the dashboard builder, I want tools/generate-plan.js writer paths (status patching, story-row updates) to go through the repository, so that the build never bypasses the abstraction.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0245-generate-plan
PR: #1135
DoneDate: 2026-05-25
Plan Task: E.6
Dependencies: US-0240 (EPIC-0040)
Acceptance Criteria:

- [x] AC-0956: any patchDOM-driven status writes use repo.stories.update (closed as "no surface area" — no patchDOM affordance exists in generate-plan.js; hard-gate test prevents future regression)
- [x] AC-0957: npm run plan:generate && npm run plan:lint reports zero errors (verified: 0 errors, 0 warnings, 0 reports)
- [x] AC-0958: legacy markdown writes removed from generate-plan.js (or routed via repo) — only 2 writes exist, both to exempt generated outputs (plan-status.json, plan-status.html)

```

```

US-0246 (EPIC-0040): As the GitHub sync, I want tools/sync-github.js to update story PR numbers via the repository, so that GitHub-driven writes participate in the same lock + index pipeline.
Priority: Medium (P2)
Estimate: S
Status: Done
Branch: feature/US-0246-sync-github
PR: #1137
DoneDate: 2026-05-25
Plan Task: E.7
Dependencies: US-0240 (EPIC-0040)
Acceptance Criteria:

- [x] AC-0959: any RELEASE_PLAN.md mutation in sync-github.js becomes repo.stories.update(id, s => { s.prNumber = N; }) (closed as "no surface area in sync-github.js" — PR-number updates live in sync-stories.js)
- [x] AC-0960: existing sync-github integration tests pass (created tests/integration/sync-github-flow.test.js)
- [x] AC-0961: grep -n "fs.write" tools/sync-github.js shows only writes to exempt paths (locked by tests/integration/sync-github-grep-no-managed-writes.test.js + new BugRepo.listAll() closes the parse-bugs gap)

```

```

US-0247 (EPIC-0040): As the maintainer, I want the round-trip harness re-run against post-Migration-001 production files as the Phase E gate, so that prose-preservation regressions surface before Phase F.
Priority: High (P1)
Estimate: S
Status: Done
Branch: feature/US-0247-phase-e-hard-gate
PR: #TBD
DoneDate: 2026-05-25
Plan Task: E.8
Dependencies: US-0243 (EPIC-0040)
Acceptance Criteria:

- [x] AC-0962: tests/integration/repository/epic-0040-hard-gates.test.js asserts byte-identical round-trip on 917 entities (231 stories + 38 epics + 227 bugs + 89 lessons + 332 test cases) after Migration 001
- [x] AC-0963: Phase E hard gate verified — 4 describe blocks: round-trip byte-identity, no managed fs.write in 3 consumers, plan:lint zero errors, all 6 per-consumer integration tests exist

```

## Epic — EPIC-0041: Step 1 Persistence — Lock-Down (Phase F)

Phase F closes Step 1. file-lock moves under `internal/`, deprecation shim at the old path. CI rule + script forbid direct writes to managed paths. Mixed-version warning fires at every getInstance. Validation switches from log-and-pass to fail-on-error.

```

EPIC-0041: Step 1 Persistence — Lock-Down (Phase F)
Description: Final lock-down. file-lock.js moves to tools/lib/repository/internal/ with a deprecation shim at the original path. A custom ESLint rule + shell script enforce that managed paths are only written through the repository (with an exemption allowlist for bootstrap/cost-hook/memory). Mixed-version warning compares package.json#version against docs/.pv-state.json. Validation errors-tier becomes a hard fail. scripts/update.sh prints pv:check-upgrade output. Upgrade guide lands.
Release Target: v2.5.0
Status: To Do
Dependencies: EPIC-0040

```

## User Stories — EPIC-0041: Lock-Down (Phase F)

```

US-0248 (EPIC-0041): As the repository maintainer, I want file-lock.js moved to tools/lib/repository/internal/ with a deprecation shim at the legacy path, so that direct importers get a one-time warning without breakage.
Priority: Medium (P2)
Estimate: S
Status: To Do
Plan Task: F.1
Dependencies: US-0216 (EPIC-0036)
Acceptance Criteria:

- [ ] AC-0964: tools/lib/repository/internal/file-lock.js is the canonical location; all repo-internal imports updated
- [ ] AC-0965: tools/lib/file-lock.js exists as a one-line require re-export with console.warn deprecation (suppressible via PV_SUPPRESS_FILE_LOCK_DEPRECATION)
- [ ] AC-0966: both import paths still work in node -e smoke checks

```

```

US-0249 (EPIC-0041): As the CI pipeline, I want a managed-path lint rule + a shell-script check that forbids fs.write\* against managed paths outside tools/lib/repository/, with an explicit exemption allowlist.
Priority: High (P1)
Estimate: M
Status: To Do
Plan Task: F.2
Dependencies: US-0247 (EPIC-0040)
Acceptance Criteria:

- [ ] AC-0967: tools/lib/repository/ci/no-managed-write.js exports an ESLint rule for managed paths (RELEASE_PLAN.md, BUGS.md, LESSONS.md, TEST_CASES.md, ID_REGISTRY.md, sdlc-status.json)
- [ ] AC-0968: tools/check-no-managed-write.sh is a backup shell check usable on platforms where the ESLint plugin isn't loaded
- [ ] AC-0969: exemption list includes tools/lib/repository/, tools/lib/migrations/, tools/init-sdlc-status.js, tools/capture-cost.js, tools/memory.js, scripts/install.sh, scripts/update.sh
- [ ] AC-0970: GitHub Actions CI runs npm run lint:managed-paths and fails on violations

```

```

US-0250 (EPIC-0041): As any tool caller, I want Repository.getInstance() to log a loud WARNING when package.json#version ≠ docs/.pv-state.json#planvisualizerVersion, so that S10 (user forgot pv:upgrade) is visible.
Priority: Medium (P2)
Estimate: S
Status: To Do
Plan Task: F.3
Dependencies: US-0223 (EPIC-0036)
Acceptance Criteria:

- [ ] AC-0971: tools/lib/repository/version-check.js compares both versions and returns the mismatch message
- [ ] AC-0972: Repository.getInstance calls checkVersionMismatch on construction (not on every refresh)
- [ ] AC-0973: PV_FORCE_MISMATCH=1 suppresses the warning for known-intentional mismatches (e.g. development against an unbumped state)

```

```

US-0251 (EPIC-0041): As the maintainer, I want validation errors-tier promoted to fail-on-error and warnings retention enforced via pv:doctor --prune-warnings, so that data quality regressions can't be silently ignored after Step 1 ships.
Priority: Medium (P2)
Estimate: S
Status: To Do
Plan Task: F.4
Dependencies: US-0240 (EPIC-0040)
Acceptance Criteria:

- [ ] AC-0974: every TIER.ERROR violation throws ValidationError (no remaining log-and-pass branches)
- [ ] AC-0975: pv:doctor --prune-warnings deletes warnings rows older than 30 days; reports the count deleted
- [ ] AC-0976: pv:doctor flags 'warnings table exceeds 10k threshold' when count > 10000

```

```

US-0252 (EPIC-0041): As an upgrading user, I want scripts/update.sh to run pv:check-upgrade automatically and a docs/repository-upgrade-guide.md to exist, so that the upgrade path is discoverable.
Priority: Medium (P2)
Estimate: S
Status: To Do
Plan Task: F.5
Dependencies: US-0225 (EPIC-0036), US-0239 (EPIC-0039)
Acceptance Criteria:

- [ ] AC-0977: scripts/update.sh post-install hook runs npm run --silent pv:check-upgrade and prints the upgrade instruction
- [ ] AC-0978: docs/repository-upgrade-guide.md exists with steps for v2.4 → v2.5 (check, upgrade, review, commit, doctor, rollback)
- [ ] AC-0979: AGENTS.md and CLAUDE.md gain a persistence-rules section pointing at the managed-path allowlist and the repository API

```

```

## Epic — EPIC-0045: Consumer Migration & Cleanup (SDLC Repository Abstraction, Phase E)

Phase E of Step 1 — the final cleanup phase. Retires three knowingly-temporary scaffolds left by Phase D: the `sdlc-mirror.js` preservation block that copied unknown top-level JSON keys forward across mirror writes; the retired `sdlc-status-indexer.js` file kept "for one release as reference"; and the dual-shape on-disk JSON (legacy top-level keys alongside the canonical `{tasks, log, programme}` triple). Five stories: US-0259 ships the dual-read accessor + dashboard consumer migration; US-0260 migrates the three non-dashboard consumers + rewires `init-sdlc-status`; US-0262 ships Migration 006 (legacy top-level → SQL); US-0261 strips the three remaining scaffolds + closes the four Phase E hard gates; US-0263 renames `data_005-*.js` per L-0081 and gitignores `docs/.pv-state.json`. All four hard gates close on develop tip `0e86bb6`.

```

EPIC-0045: Consumer Migration & Cleanup (SDLC Repository Abstraction, Phase E)
Description: Retire Phase D's three transitional scaffolds (sdlc-mirror.js preservation block, retired sdlc-status-indexer.js file, dual-read || json.{key} accessor fallback). Ship Migration 006 to ingest the 9 legacy top-level keys into sdlc_programme SQL. Migrate dashboard + 3 non-dashboard consumers to read via the new sdlc-status-reader accessor. Close 4 Phase E hard gates verified on develop.
Release Target: v2.5.0
Status: Done
Dependencies: EPIC-0039 (Phase D)

```

## User Stories — EPIC-0045: Consumer Migration & Cleanup (Phase E)

```

US-0259 (EPIC-0045): As a dashboard consumer, I want to read SDLC status through a single dual-read accessor module so that the migration window between US-0259 merge and Migration 006 ingest (US-0262) doesn't blank the dashboard, and so that the dashboard + browser-side ticker share one source of truth for the 9 legacy keys.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0259-accessor-and-dashboard
PR: #1102
DoneDate: 2026-05-23
Dependencies: EPIC-0039 (Phase D — SdlcStatus cutover)
Acceptance Criteria:

- [x] AC-1015: tools/lib/repository/sdlc-status-reader.js exports 10 dual-read accessor functions (programme + 9 keys); 85 unit tests prove state-A (canonical-only programme.*) and state-B (legacy top-level) return deep-equal values for every non-container accessor; module coverage 100% stmts/branch/func/lines
- [x] AC-1016: tools/generate-dashboard.js + the regenerated docs/dashboard.html route every status.{agents,metrics,stories,epics,phases,cycles,currentPhase,githubStatus,project} read through the accessor (Node side via require, browser side via injected window.pvReader); generateHTML() renders against state-A/B/C fixtures with all 4 canonical agent names visible

```

```

US-0260 (EPIC-0045): As a non-dashboard consumer of sdlc-status.json (generate-plan, agent-context, agent-spec-plan, init-sdlc-status), I want my reads to go through the US-0259 accessor and my writes to land in canonical {tasks, log, programme} shape, so that the data path is unified and pre-Phase-E fixtures continue to work via the transitional fallback.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0260-non-dashboard-consumers
PR: #1106
DoneDate: 2026-05-23
Dependencies: US-0259 (EPIC-0045)
Acceptance Criteria:

- [x] AC-1017: tools/generate-plan.js:263, tools/agent-context.js:84, tools/agent-spec-plan.js#readStories() all read SDLC stories via reader.stories(sdlc); integration test (tests/integration/non-dashboard-consumers-accessor.test.js) source-grep + accessor-read assertions pass against state-A/B/C fixtures
- [x] AC-1018: tools/init-sdlc-status.js seeds programme.{agents, phases, project} via SdlcProgrammeRepo.set(); fresh init writes Object.keys(json).sort() === ['log','programme','tasks'] and Object.keys(json.programme).sort() === ['agents','phases','project']; idempotent merge — repeat init without --force preserves existing rows; --force overwrites. 8 tests in tests/unit/init-sdlc-status-repeat.test.js cover empty/partial/force scenarios + accessor round-trip

```

```

US-0262 (EPIC-0045): As a developer upgrading from a pre-Phase-E PlanVisualizer, I want Migration 006 to ingest the 9 legacy top-level keys of docs/sdlc-status.json into sdlc_programme SQL on first pv:upgrade, so that consumers reading via reader.X() see the populated programme.* shape post-migration.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0262-migration-006
PR: #1111
DoneDate: 2026-05-24
Dependencies: US-0259 (EPIC-0045)
Acceptance Criteria:

- [x] AC-1019: tools/lib/migrations/data_006-ingest-legacy-programme.js implements the spec §4.2 algorithm — hash-based idempotency via meta_status('migration_006_hash'); single BEGIN/COMMIT SQL transaction wrapping per-key INSERT…ON CONFLICT; state-B → C ingest happy path; state-C divergence detection via warningsChannel (kind: migration_006_conflict_{K}); single mirror.write() after commit. AC-1019 verified by 19 unit tests in tests/unit/migrations/data_006-ingest-legacy-programme.test.js + 1 integration test in tests/integration/repository/data_006-rollback-roundtrip.test.js (state-B → pv:upgrade → pv:rollback round trip); module coverage 91.48% stmts (≥90% target per spec §6.4)

```

```

US-0263 (EPIC-0045): As a project maintainer, I want the two-Migration-005 naming collision (L-0081) resolved and the docs/.pv-state.json escapee gitignored, so that grep -r 'Migration 005' returns one and only one artefact and `git status` after pv:upgrade is clean.
Priority: Low (P3)
Estimate: S
Status: Done
Branch: feature/US-0263-housekeeping
PR: #1103
DoneDate: 2026-05-23
Dependencies: None (parallel-safe with US-0259..US-0262)
Acceptance Criteria:

- [x] AC-1021: tools/lib/migrations/005-ingest-sdlc-status.js renamed to data_005-ingest-sdlc-status.js; runner regex widened to /^(?:data_)?\d{3}-.*\.js$/; tests/unit/migrations/migrations-no-collision.test.js walks both migration dirs and asserts no two files share a leading namespaced prefix across tools/lib/repository/migrations/ and tools/lib/migrations/
- [x] AC-1022: docs/.pv-state.json added to .gitignore (Step 1 repository abstraction section); audit of tools/pv-upgrade.js, tools/pv-rollback.js, tools/pv-doctor.js, tools/pv-check-upgrade.js + their lib deps found this as the only working-tree escapee; `git status` after pv:upgrade now clean

```

```

US-0261 (EPIC-0045): As a maintainer closing Phase E, I want the three Phase D scaffolds (sdlc-mirror.js preservation block, retired sdlc-status-indexer.js file, dual-read || json.{key} accessor fallback) removed, so that the SQL → JSON mirror is a pure function of SQL state, dead code is gone, and the consumer contract is one-shape-canonical.
Priority: High (P1)
Estimate: M
Status: Done
Branch: feature/US-0261-cleanup-hard-gates
PR: #1114
DoneDate: 2026-05-24
Dependencies: US-0259 (EPIC-0045), US-0260 (EPIC-0045), US-0262 (EPIC-0045)
Acceptance Criteria:

- [x] AC-1020: All 4 Phase E hard gates pass on develop. (1) Code gate — tests/unit/repository/sdlc-mirror-no-preservation.test.js greps sdlc-mirror.js and asserts the preservation comment + Object.entries(existing) loop are absent (3 assertions, all pass). (2) Indexer gate — tests/unit/repository/sdlc-status-indexer-deleted.test.js asserts fs.existsSync('tools/lib/repository/indexers/sdlc-status-indexer.js') === false. (3) Behavior gate — tests/integration/repository/sdlc-status-canonical-shape.test.js spawns pv:upgrade in a tmpdir-rooted state-B fixture and asserts Object.keys(json).sort() === ['log','programme','tasks']. (4) Dashboard gate — closed in US-0259 (#1102), verified by tests/integration/dashboard-uses-accessor.test.js source-grep per-key. Plus the in-scope DX guard: pv:doctor detects un-upgraded clones (legacy top-level present + data_006-ingest-legacy-programme absent from appliedMigrations) and prints a clear 'Run npm run pv:upgrade' remediation; 3 unit tests cover the detection matrix.

```

```

```

---

## Epic — EPIC-0047: E2E Test Infrastructure

```

EPIC-0047: E2E Test Infrastructure
Description: Shared harness for all e2e test suites — helpers, Layer 1 static fixtures, reset/cleanup utilities, and the separate npm test:e2e script + CI job. Must be complete before any EPIC-0048 scenario can be authored.
Release Target: v2.5.0
Status: Done
StartDate: 2026-06-25
DoneDate: 2026-06-25
Dependencies: None

```

## User Stories — EPIC-0047: E2E Test Infrastructure

```

US-0264 (EPIC-0047): As a test author, I want a shared e2e helpers module so that every suite can create isolated temp projects, run scripts, and assert HTML/state without duplicating setup code.
Priority: High (P1)
Estimate: S
Status: Done
DoneDate: 2026-06-25
Acceptance Criteria:

- [x] AC-1023: `tests/e2e/helpers/index.js` exports `createTempProject(opts)` — creates a mkdtemp dir, runs `git init && git commit --allow-empty`, and returns `{ dir, cleanup }` where `cleanup()` removes the dir recursively
- [x] AC-1024: `runScript(script, args, cwd)` helper wraps `execFileSync` with a 120 s timeout, captures stdout/stderr, and throws a descriptive error containing both streams on non-zero exit
- [x] AC-1025: `assertHtml(htmlPath, checks)` helper reads the file and runs each check as `expect(html).toContain(str)` or `expect(html).not.toContain(str)` — check shape: `{ contains?: string[], excludes?: string[] }`
- [x] AC-1026: `assertSdlcState(sdlcPath, shape)` helper reads and JSON-parses `docs/sdlc-status.json`, then asserts each key in `shape` against the parsed object using deep-equal where the value is an object and strict-equal where it is a scalar

```

```

US-0265 (EPIC-0047): As a test suite, I want a complete set of Layer 1 static fixture files so that all install/update/local-pipeline tests run against deterministic, pre-authored project data without any network calls.
Priority: High (P1)
Estimate: S
Status: Done
DoneDate: 2026-06-25
Acceptance Criteria:

- [x] AC-1027: `tests/e2e/fixtures/RELEASE_PLAN.md` exists with 3 epics (EPIC-T001 Done, EPIC-T002 In Progress, EPIC-T003 Planned), 12 stories covering all status values (Done, In Progress, Blocked, Planned, To Do), and 2–4 ACs each — all IDs use the `T` namespace (EPIC-T, US-T, AC-T) to avoid colliding with production sequences
- [x] AC-1028: `tests/e2e/fixtures/BUGS.md` exists with 5 bugs (2 Fixed, 1 Open, 1 In Progress, 1 WontFix); `tests/e2e/fixtures/LESSONS.md` exists with 3 lessons each using canonical `@agent: Forge` tag format on its own line
- [x] AC-1029: Running `node tools/generate-plan.js --source tests/e2e/fixtures/RELEASE_PLAN.md` (or equivalent config override) completes without errors and the output HTML contains story titles from the fixture — verified by a smoke test in `tests/e2e/fixtures/fixtures.smoke.test.js`

```

```

US-0266 (EPIC-0047): As a developer, I want a dedicated `test:e2e` npm script and a separate CI job so that slow install/pipeline tests do not block the main PR gate.
Priority: Medium (P2)
Estimate: XS
Status: Done
DoneDate: 2026-06-25
Acceptance Criteria:

- [x] AC-1030: `package.json` has a `test:e2e` script that runs `jest --config jest.e2e.config.js`; `jest.e2e.config.js` targets `tests/e2e/**/*.spec.js`, sets `testTimeout: 120000`, and excludes `tests/e2e/fixtures/`
- [x] AC-1031: `.github/workflows/e2e.yml` defines a separate workflow triggered on `workflow_dispatch` and on a nightly schedule (`cron: '0 3 * * *'`); it runs `npm run test:e2e` and uploads the Jest HTML report as an artifact
- [x] AC-1032: The existing `ci.yml` workflow is unchanged — `npm test` continues to run only unit and integration suites; `test:e2e` is not added to the PR gate

```

---

## Epic — EPIC-0048: E2E Pipeline Scenarios

```

EPIC-0048: E2E Pipeline Scenarios
Description: End-to-end test suites covering installation, update, local pipeline (plan-status + agentic dashboard), agentic lifecycle state transitions, GitHub-connected Layer 2 (Shelf init prompt driving Conductor → Compass → Keystone), and Playwright dashboard behavioral tests. Depends on EPIC-0047 infrastructure.
Release Target: v2.5.0
Status: Done
StartDate: 2026-06-25
DoneDate: 2026-06-25
Dependencies: EPIC-0047

```

## User Stories — EPIC-0048: E2E Pipeline Scenarios

```

US-0267 (EPIC-0048): As a QA engineer, I want an install + idempotency e2e test so that regressions in scripts/install.sh are caught automatically.
Priority: High (P1)
Estimate: S
Status: Done
DoneDate: 2026-06-25
Acceptance Criteria:

- [x] AC-1033: `tests/e2e/install.spec.js` — fresh install into a mkdtemp git repo produces: `CLAUDE.md`, `AGENTS.md`, `plan-visualizer.config.json`, `docs/ID_REGISTRY.md`, and `docs/RELEASE_PLAN.md` (template) all present; `npm run build` in the target dir exits 0 and produces `plan-status.html`
- [x] AC-1034: Re-running `install.sh` on an already-installed target (idempotency check) exits 0, does not duplicate Stop hook registrations, and does not overwrite a user-modified `plan-visualizer.config.json` (test modifies one field, asserts it survives re-install)
- [x] AC-1035: Running `install.sh` against a directory that is not a git repo exits non-zero and prints a clear error message containing the word "git"
- [x] AC-1036: `npm run check:ids` in the freshly installed target exits 0 — the template `ID_REGISTRY.md` and template `RELEASE_PLAN.md` are internally consistent

```

```

US-0268 (EPIC-0048): As a QA engineer, I want an update e2e test so that regressions in scripts/update.sh are caught automatically.
Priority: High (P1)
Estimate: S
Status: Done
DoneDate: 2026-06-25
Dependencies: US-0267 (EPIC-0048)
Acceptance Criteria:

- [x] AC-1037: `tests/e2e/update.spec.js` — installs first, modifies `plan-visualizer.config.json` (adds a custom key), then runs `update.sh`; asserts the custom key is preserved and new files added by the update are present
- [x] AC-1038: `npm run build` in the updated target exits 0 and produces `plan-status.html` containing content consistent with the Layer 1 fixture RELEASE_PLAN.md (copied in by the test before running build)
- [x] AC-1039: `docs/.pv-state.json` exists after update and contains a `version` field matching the PlanVisualizer `package.json` version

```

```

US-0269 (EPIC-0048): As a QA engineer, I want a local pipeline e2e test that verifies both dashboards populate correctly from the Layer 1 fixtures without any network calls or browser.
Priority: High (P1)
Estimate: M
Status: Done
DoneDate: 2026-06-25
Dependencies: US-0267 (EPIC-0048)
Acceptance Criteria:

- [x] AC-1040: `tests/e2e/pipeline-local.spec.js` — installs into a temp project, copies Layer 1 fixtures into place, runs `npm run build`; asserts `plan-status.html` contains the title of every story whose Status is not Cancelled and the epic name of every epic in the fixture
- [x] AC-1041: After `npm run build`, `docs/dashboard.html` exists; calling `generateHTML(json)` with the fixture `sdlc-status.json` produced by `npm run init:status` returns HTML containing each phase name from the fixture's programme object
- [x] AC-1042: Both HTML files are valid (no `<script>` errors when parsed as text, no unclosed tags detectable by a regex scan for `<<<` conflict markers or literal `undefined` in the output)
- [x] AC-1043: `npm run check:ids` exits 0 after the full build — no ID registry corruption introduced by the pipeline run

```

```

US-0270 (EPIC-0048): As a QA engineer, I want an agentic lifecycle e2e test that drives the CLI state tools and asserts both sdlc-status.json and the dashboard HTML reflect each state transition.
Priority: High (P1)
Estimate: M
Status: Done
DoneDate: 2026-06-25
Dependencies: US-0269 (EPIC-0048)
Acceptance Criteria:

- [x] AC-1044: `tests/e2e/pipeline-agentic.spec.js` — after local install + fixture copy, calls `agent-lifecycle.js start` for a fixture story, reads `docs/sdlc-status.json`, and asserts the task appears with `status: 'in_progress'`; then calls `agent-lifecycle.js done` with a summary and asserts `status: 'done'`
- [x] AC-1045: After each lifecycle command, `npm run dashboard` regenerates `docs/dashboard.html`; `assertHtml` verifies the fixture story's title appears in the agent card section when in_progress and in the completed section when done
- [x] AC-1046: The spec/plan gate (US-0182) is exercised: `npm run agent:pending` returns the fixture story after a `spec-plan submit` call; `npm run agent:approve` approves it; a subsequent `agent:pending` call returns an empty list — all without a live Conductor session
- [x] AC-1047: `npm run agent:deploy-init` creates `docs/deployment-status.json`; `npm run agent:deploy-start` transitions it to `deploying`; `npm run agent:deploy-complete` transitions it to `deployed`; `assertSdlcState` verifies the final shape; `npm run dashboard` produces HTML containing the deploy panel with "deployed" text
- [x] AC-1048: All state assertions above are also verified via `generateHTML(json)` HTML inspection — no Playwright required for this suite

```

```

US-0271 (EPIC-0048): As a QA engineer, I want a GitHub-connected Layer 2 e2e test that drives the Shelf initialization prompt through the live Conductor pipeline and asserts the output documents are valid.
Priority: Medium (P2)
Estimate: L
Status: Done
DoneDate: 2026-06-25
Dependencies: US-0267 (EPIC-0048)
Acceptance Criteria:

- [x] AC-1049: `tests/e2e/pipeline-github.spec.js` — skipped automatically when `E2E_GITHUB_TOKEN` is not set; when set, clones `ksyed0/pv-e2e-target`, runs the cleanup/reset block from the Shelf init prompt prerequisites, then invokes the Conductor with the Shelf init prompt
- [x] AC-1050: The test polls `gh pr list --head feature/shelf-init` every 30 s for up to 30 min; when the PR appears, it checks out the branch and runs all DoD assertions from the init prompt (generate exits 0, `check:ids` exits 0, all five phase epics present, no Dockerfile present)
- [x] AC-1051: `docs/ci-contract.md` on the branch contains no unfilled `TODO` or `TBD` fields (regex scan)
- [x] AC-1052: `docs/RELEASE_PLAN.md` on the branch has ≥5 epics and ≥10 stories parseable by `generate-plan.js`; each story has an Estimate field and a Priority field
- [x] AC-1053: The nightly CI job sets `E2E_GITHUB_TOKEN` from a repository secret and runs this suite; a failed run posts a summary comment to the `pv-e2e-target` repo's open PR (if one exists) via `gh pr comment`

```

```

US-0272 (EPIC-0048): As a QA engineer, I want a Playwright e2e suite covering dashboard live behaviors and visual regression so that CSS and JS interaction regressions are caught before merge.
Priority: Medium (P2)
Estimate: M
Status: Done
DoneDate: 2026-06-25
Dependencies: US-0269 (EPIC-0048)
Acceptance Criteria:

- [x] AC-1054: `tests/e2e/dashboard-playwright.spec.js` — generates `docs/dashboard.html` from a known fixture, opens it in a headless Chromium page via Playwright, and asserts: (a) the density toggle pill cycles through S → M → L on click and the selection persists on reload via localStorage; (b) the live ticker is visible and contains a time value matching `HH:MM` format; (c) flag-download button click triggers a file download with the correct `approve-<story>-<gate>.flag` filename (reuses existing fixture from `tests/e2e/fixtures/`)
- [x] AC-1055: `toMatchSnapshot()` screenshot assertions run against both light and dark theme variants of the dashboard; snapshots are committed to `tests/e2e/snapshots/` and the CI job fails if a snapshot diffs by more than 0.1% of pixels (Playwright `maxDiffPixelRatio: 0.001`)
- [x] AC-1056: The Playwright suite is gated by `PLAYWRIGHT_E2E=true` env var so it can be skipped locally without affecting the rest of `npm run test:e2e`; `jest.e2e.config.js` passes this check via a `globalSetup` that skips the suite if the var is absent

```

```

---

EPIC-0049: AI Cost Telemetry — Cache Discipline Surface
Description: Surfaces cache-hit-ratio telemetry (already captured in docs/AI_COST_LOG.md) on the dashboard so cache discipline — the single biggest AI cost lever — is visible and actionable, rather than buried in the raw cost ledger. Houses ENH-0005 and future cost-telemetry enhancements (ENH-0006/0008/0010) as they're prioritized.
Release Target: v2.5.0
Status: In Progress
StartDate: 2026-06-30
Dependencies: None

```

## User Stories — EPIC-0049: AI Cost Telemetry — Cache Discipline Surface

```

US-0273 (EPIC-0049): As a project maintainer, I want a Cache Hit % tile on the Costs tab so that I can see at a glance whether AI sessions are using prompt caching effectively, since cache reads cost ~10x less than direct input at every model tier.
Description: Implements ENH-0005. Derives cacheHitRatio = cacheReadTokens / (inputTokens + cacheReadTokens) per session, story, and bug in tools/lib/compute-costs.js, and renders a single tile (rolling 14-session average + sparkline trend) at the top of the Costs tab. Per-story/per-epic table-column surfacing is explicitly out of scope for this story (see design doc) — a follow-on if the tile proves useful. Design: docs/superpowers/specs/2026-06-30-enh-0005-cache-hit-tile-design.md.
Priority: Medium (P2)
Estimate: S
Status: Done
DoneDate: 2026-06-30
Dependencies: None
Acceptance Criteria:

- [x] AC-1057: Cache Hit % tile renders the rolling-14-session average to one decimal place on the Costs tab (`tools/lib/render-tabs.js#renderCostsTab`).
- [x] AC-1058: Threshold colouring matches ENH-0005: <50% `var(--risk)`, 50-70% `var(--warn)`, >=70% `var(--ok)`.
- [x] AC-1059: A sparkline of the per-session cache-hit-ratio series renders next to the tile value when >=2 real sessions exist, reusing `tools/lib/render-utils.js#sparkline()` (no new charting dependency).
- [x] AC-1060: `-est` sessionId rows (pre-hook manual cost estimates) and zero-denominator rows are excluded from the ratio calculation, verified by unit test.
- [x] AC-1061: Empty state (no real cost rows) renders "–", not "NaN%".
- [x] AC-1062: `computeCacheHitSeries` and the extended `cacheHitRatio` fields on `attributeAICosts`/`attributeBugCosts` reach >=80% branch coverage (project-wide coverage gate, verified via `npm run test:coverage`).

Definition of Done:

- [x] All acceptance criteria met
- [x] Unit tests written and passing (tests/unit/compute-costs.test.js, tests/unit/render-html.test.js)
- [x] Verified against real docs/AI_COST_LOG.md data via `npm run build` (96.3% rolling average rendered correctly, green threshold colour, sparkline present)
- [x] No regressions — full suite green (2770/2770 tests)
- [x] Documentation updated (this entry, docs/ENHANCEMENTS.md, docs/ID_REGISTRY.md)

```

---

## Epic — EPIC-0050: Multi-model, multi-harness cost capture

```

EPIC-0050: Multi-model, multi-harness cost capture
Description: Delivers ENH-0007. Replaces hardcoded Sonnet 4.6 rates with a config-driven pricing module, adds Model/Provider/Harness/Cost Source ledger columns, a per-model Costs tab, and opt-in usage adapters for other harnesses (Pi, Codex, OpenCode, Grok Build, Factory Droid, OTLP). Phases: P1 = Plan Tasks 1-5 (branch feature/US-0274-multi-model-pricing-core), P2 = Tasks 6-7, P3 = Tasks 8-10, P4+ = Tasks 11-16. Spec docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md; plan docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md. Plan Task to TASK ID map (Plan Task 0 is this registration):
| Plan Task | TASK ID | Story | Phase |
| --------- | ------- | ----- | ----- |
| 1 | TASK-0079 | US-0274 | P1 |
| 2 | TASK-0080 | US-0275 | P1 |
| 3 | TASK-0081 | US-0275 | P1 |
| 4 | TASK-0082 | US-0276 | P1 |
| 5 | TASK-0083 | US-0276 | P1 |
| 6 | TASK-0084 | US-0277 | P2 |
| 7 | TASK-0085 | US-0278 | P2 |
| 8 | TASK-0086 | US-0279 | P3 |
| 9 | TASK-0087 | US-0279 | P3 |
| 10 | TASK-0088 | US-0280 | P3 |
| 11 | TASK-0089 | US-0281 | P4+ |
| 12 | TASK-0090 | US-0282 | P4+ |
| 13 | TASK-0091 | US-0283 | P4+ |
| 14 | TASK-0092 | US-0284 | P4+ |
| 15 | TASK-0093 | US-0285 | P4+ |
| 16 | TASK-0094 | US-0286 | P4+ |
Release Target: v2.5.0
Status: In Progress
StartDate: 2026-12-07
Dependencies: EPIC-0049

```

## User Stories — EPIC-0050: Multi-model, multi-harness cost capture

```

US-0274 (EPIC-0050): As a project maintainer, I want a single config-driven pricing module so that every model and provider is priced from one rate table instead of hardcoded Sonnet 4.6 constants.
Description: Phase 1 (Plan Task 1). Creates tools/lib/pricing.js and tools/lib/default-rates.json; costs.modelRates in plan-visualizer.config.json overrides per model. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: High (P1)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: None
Acceptance Criteria:

- [x] AC-1063: Cost for a record is computed only by `tools/lib/pricing.js` from `costs.modelRates` merged over `default-rates.json` (spec AC 2); per-request pricing covers input, 5m and 1h cache writes, cache reads and output.
- [x] AC-1064: Per-request long-context pricing (Anthropic, OpenAI >272K, Gemini >200K) has named boundary tests; a session of many small requests is never priced at the long-context rate (spec AC 3a).
- [x] AC-1065: Mixed-model sessions produce one aggregated row per (sessionId, model); unknown models are priced at `defaultModel` with `source: fallback`; unmeasured or invalid-token records return `$0` with `source: unmeasured` (spec AC 3a, 6).
- [x] AC-1066: `serviceTier` multipliers, `validFrom`/`validUntil` windows, and a missing `config.costs` key are each covered by a named test.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0275 (EPIC-0050): As a project maintainer, I want the cost ledger to carry Model, Provider, Harness and Cost Source columns so that cost can be attributed by model and harness without breaking legacy rows.
Description: Phase 1 (Plan Tasks 2-3). Extends parse-cost-log.js, adds tools/lib/ledger-writer.js, migrates the AI_COST_LOG.md header to 11 columns and extends the cost-log lint with a one-line summary. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: High (P1)
Estimate: L
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0274 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1067: New ledger rows carry Model, Provider, Harness and Cost Source; legacy 7-column rows parse unchanged with the documented defaults (spec AC 1).
- [x] AC-1068: Dedupe keys on sessionId + model; two models for one session are both kept, and the greater-token row wins regardless of order; `sessions` counts distinct sessionIds (spec AC 3a).
- [x] AC-1069: Golden test: dashboard cost totals on the current ledger snapshot are unchanged by Phase 1 (spec AC 3b).
- [x] AC-1070: `appendRows` writes the 11-column header only into an empty file and appends via `O_APPEND`; appended rows survive prettier and parse back.
- [x] AC-1071: `plan:lint` reports fallback, unmeasured and unknown-model rows as one summary count, never per-row, and flags malformed row widths (spec AC 6).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0276 (EPIC-0050): As a project maintainer, I want the Claude Code Stop hook to price each message with its own model so that mixed-model sessions and subagent fan-outs are costed correctly.
Description: Phase 1 (Plan Tasks 4-5). Adds the claude-code usage adapter, refactors tools/capture-cost.js into a thin wrapper over the pricing module and ledger writer, and removes the hardcoded RATES and TOKEN_RATES constants. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: High (P1)
Estimate: L
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0274, US-0275 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1072: The Claude Code adapter emits one record per unique-uuid assistant message carrying its own `message.model`, with 5m/1h cache-write mapping, and a missing model yields `model: null` priced as fallback (spec AC 3).
- [x] AC-1073: The `RATES` const no longer exists in `tools/capture-cost.js`, and `TOKEN_RATES` in `tools/generate-plan.js` is replaced by rates from `loadRates` (spec AC 2).
- [x] AC-1074: A sonnet-4-6-only session produces the same `Cost USD` as the previous hardcoded code (parity test), and a mixed-model session appends two correctly priced rows.
- [x] AC-1075: The hook reads exactly one transcript file per run (no directory scan); a missing transcript appends one unmeasured row that a later real capture supersedes.
- [x] AC-1076: Coverage remains >=80% and `plan:lint`, `check:ids`, lint and prettier are clean at the end of Phase 1 (spec AC 9).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0277 (EPIC-0050): As a project maintainer, I want cost rolled up by model and harness with a tokenizer-adjusted effective-cost multiplier so that I can compare models fairly on my own usage mix.
Description: Phase 2 (Plan Task 6). Adds rollupCostByModel, rollupCostByHarness, tokenMix and effectiveCostMultiplier to tools/lib/compute-costs.js. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Medium (P2)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0275 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1077: `rollupCostByModel` and `rollupCostByHarness` return cost, tokens, distinct sessions, cache-hit ratio and state flags (unverified, fallback, unmeasured, approximate, legacy) sorted by cost (spec AC 7).
- [x] AC-1078: `effectiveCostMultiplier` is mix-weighted across input, cache-read and output rates and scaled by the tokenizer factor; a test proves it differs from an input-rate-only ratio (spec AC 7).
- [x] AC-1079: `tokenMix` uses the trailing 30 days and falls back to the documented default mix when no rows exist; legacy rows roll up under `unknown (legacy)` with the legacy flag.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0278 (EPIC-0050): As a project maintainer, I want a cost-by-model table with state badges on the Costs tab so that unmeasured, estimated and drifting costs are never shown as exact.
Description: Phase 2 (Plan Task 7). Adds renderCostByModelTable to tools/lib/render-tabs.js. Drift badge for harness-reported cost is deferred to US-0281 for harnesses that carry reportedCostUsd. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Medium (P2)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0277 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1080: The Costs tab shows cost by model and by harness with a tokenizer column and the mix-weighted multiplier, with its basis stated in a caption (spec AC 7).
- [x] AC-1081: Unmeasured, fallback-priced, approximate (session-granularity), unverified and legacy rows each render a visible badge; an unmeasured row never shows `$0.00` (spec AC 4a, 6).
- [x] AC-1082: Harness-reported cost never overrides computed cost; the `costs.driftTolerance` config key exists with its default (0.15). The drift badge itself is delivered in US-0281 (spec AC 4b).
- [x] AC-1083: The empty state renders cleanly and existing Costs-tab tiles are unchanged.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0279 (EPIC-0050): As a project maintainer, I want an adapter registry, repo filter, stub adapters and a cost:record CLI so that any harness can be captured without a native integration.
Description: Phase 3 (Plan Tasks 8-9). Adds tools/lib/usage-adapters/index.js, repo-filter.js, Antigravity and Warp stubs, and tools/pv-cost-record.js. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Medium (P2)
Estimate: L
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0276 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1084: `enabledAdapters(config)` honours `costs.adapters` (native|otlp|off) with exactly one source per harness; default is claude-code native and everything else off.
- [x] AC-1085: The repo filter excludes other-repo and name-prefix-sibling directories, includes the repo root and linked worktrees, and skips (and counts) sessions with an unknown branch (spec AC 3a).
- [x] AC-1086: Stub adapters for Antigravity and Warp exist and fail with a clear message pointing at `npm run cost:record` (spec AC 4).
- [x] AC-1087: `cost:record` writes a valid priced row for an arbitrary harness/model, defaults branch from git HEAD, and exits non-zero with usage text when a required flag is missing (spec AC 5).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0280 (EPIC-0050): As a project maintainer, I want a cost:ingest command, costs.adapters config and COST_CAPTURE.md so that enabled adapters back-fill the ledger idempotently and the supported harnesses are documented.
Description: Phase 3 (Plan Task 10). Adds tools/ingest-usage.js, migrate-config support, the optional costs.autoIngest hook in generate-plan.js, docs/COST_CAPTURE.md, and a Session Close Checklist step. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Medium (P2)
Estimate: L
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0279 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1088: `cost:ingest` is idempotent: re-running appends nothing, and a row is appended only when its (session, model) totals exceed the ledger winner.
- [x] AC-1089: An adapter failure never fails `generate-plan.js` or other adapters; errors are collected into warnings and `costs.autoIngest` defaults to false (spec AC 8).
- [x] AC-1090: `docs/COST_CAPTURE.md` lists every adapter with its verification status, config examples, hook snippets and how to contribute an adapter (spec AC 4a).
- [x] AC-1091: `tools/migrate-config.js` adds empty `costs.adapters` and `costs.modelRates` blocks without altering existing keys, and `MIGRATION_LOG.md` records the change.
- [x] AC-1092: Coverage remains >=80% and `plan:lint`, `check:ids`, lint and prettier are clean (spec AC 9).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0281 (EPIC-0050): As a developer using Pi, I want a Pi usage adapter so that Pi sessions are costed in the ledger.
Description: Phase 4+ (Plan Task 11, build first). Source: ~/.pi/agent/sessions/**/*.jsonl (override $PI_CODING_AGENT_DIR); per-message usage plus cost.total mapped to reportedCostUsd. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md. Also adds the reported-cost drift badge deferred from US-0278 (needs reportedCostUsd carried by the ledger or adapter).
Priority: Medium (P2)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0280 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1093: The Pi adapter passes its contract tests against its synthetic fixture and produces correct canonical usage records and ledger rows (spec AC 3); the fixture proves only that the adapter matches the documented format, not the real one.
- [x] AC-1094: The Pi adapter ships with `verified: false`, is off by default in `costs.adapters`, and its per-request rows carry `Cost Source = computed-unverified` (spec §2/§3).
- [x] AC-1095: Repo-filter exclusion, unknown-branch skip, duplicated-turn dedupe and missing-file (`measured: false`) cases each have a named test for the Pi adapter (spec AC 3a, 6).
- [x] AC-1096: Branched sessions that repeat turns are deduped by a fingerprint of timestamp and token counts, and compaction-summary usage is counted.
- [x] AC-1119: A reported-vs-computed difference above `costs.driftTolerance` shows a drift badge on the Costs tab (spec AC 4b).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0282 (EPIC-0050): As a developer using Codex, I want a Codex usage adapter so that Codex sessions are costed in the ledger.
Description: Phase 4+ (Plan Task 12). Source: $CODEX_HOME or ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl token_count events. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Low (P3)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0280 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1097: The Codex adapter passes its contract tests against its synthetic fixture and produces correct canonical usage records and ledger rows (spec AC 3); the fixture proves only that the adapter matches the documented format, not the real one.
- [x] AC-1098: The Codex adapter ships with `verified: false`, is off by default in `costs.adapters`, and its per-request rows carry `Cost Source = computed-unverified` (spec §2/§3).
- [x] AC-1099: Repo-filter exclusion, unknown-branch skip, duplicated-turn dedupe and missing-file (`measured: false`) cases each have a named test for the Codex adapter (spec AC 3a, 6).
- [x] AC-1100: Cached input is subtracted from input, `output_tokens` is used as-is (reasoning not added again), cumulative vs last token usage never double counts, and replayed events in a forked session are skipped.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0283 (EPIC-0050): As a developer using OpenCode, I want an OpenCode usage adapter so that OpenCode sessions are costed in the ledger.
Description: Phase 4+ (Plan Task 13). Source: message JSON layout (required) and opencode.db via the sqlite3 CLI if present (best-effort). Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Low (P3)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0280 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1101: The OpenCode adapter passes its contract tests against its synthetic fixture and produces correct canonical usage records and ledger rows (spec AC 3); the fixture proves only that the adapter matches the documented format, not the real one.
- [x] AC-1102: The OpenCode adapter ships with `verified: false`, is off by default in `costs.adapters`, and its per-request rows carry `Cost Source = computed-unverified` (spec §2/§3).
- [x] AC-1103: Repo-filter exclusion, unknown-branch skip, duplicated-turn dedupe and missing-file (`measured: false`) cases each have a named test for the OpenCode adapter (spec AC 3a, 6).
- [x] AC-1104: `cost: 0` leaves `reportedCostUsd` null, `tokens.cache.{read,write}` map correctly, and a missing sqlite3 binary warns and skips without failing.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0284 (EPIC-0050): As a developer using Grok Build, I want a Grok Build usage adapter so that Grok Build sessions are costed in the ledger.
Description: Phase 4+ (Plan Task 14). Source: `grok usage <id>` JSON when the binary is on PATH, else ~/.grok/sessions/**/signals.json. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Low (P3)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0280 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1105: The Grok Build adapter passes its contract tests against its synthetic fixture and produces correct canonical usage records and ledger rows (spec AC 3); the fixture proves only that the adapter matches the documented format, not the real one.
- [x] AC-1106: The Grok Build adapter ships with `verified: false`, is off by default in `costs.adapters`, and its rows carry `Cost Source = computed-approx` because `signals.json` records are session-granularity (spec §2/§3; `computed-approx` outranks `computed-unverified` in the trust order, so the adapter's `verified: false` is shown in the harness matrix in `docs/COST_CAPTURE.md`, not as a per-row flag).
- [x] AC-1107: Repo-filter exclusion, unknown-branch skip, duplicated-turn dedupe and missing-file (`measured: false`) cases each have a named test for the Grok Build adapter (spec AC 3a, 6).
- [x] AC-1108: Inherited history on resume/fork is not double counted, a session killed mid-turn counts completed turns only, and `signals.json` emits `granularity: session`.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0285 (EPIC-0050): As a developer using Factory Droid, I want a Factory Droid usage adapter so that Droid sessions are costed in the ledger.
Description: Phase 4+ (Plan Task 15). Source: ~/.factory/sessions/<uuid>.settings.json running totals; all records are session granularity. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Low (P3)
Estimate: S
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0280 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1109: The Factory Droid adapter passes its contract tests against its synthetic fixture and produces correct canonical usage records and ledger rows (spec AC 3); the fixture proves only that the adapter matches the documented format, not the real one.
- [x] AC-1110: The Factory Droid adapter ships with `verified: false`, is off by default in `costs.adapters`, and its rows carry `Cost Source = computed-approx` because `settings.json` records are session-granularity (spec §2/§3; `computed-approx` outranks `computed-unverified` in the trust order, so the adapter's `verified: false` is shown in the harness matrix in `docs/COST_CAPTURE.md`, not as a per-row flag).
- [x] AC-1111: Repo-filter exclusion, unknown-branch skip, duplicated-turn dedupe and missing-file (`measured: false`) cases each have a named test for the Factory Droid adapter (spec AC 3a, 6); Factory has no turns, so the same-session-in-two-files and fork-subtraction tests stand in for duplicated-turn dedupe.
- [x] AC-1112: All records carry `granularity: session` (so `computed-approx`) and `reportedCostUsd` stays null because Factory credits are not USD.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0286 (EPIC-0050): As a developer using an OTLP-emitting harness, I want an OTLP-file adapter and Gemini CLI profile so that any harness exporting token metrics can be costed.
Description: Phase 4+ (Plan Task 16). Source: OTLP/JSON-lines export with mapping profiles for claude-code, codex, grok-build, gemini-cli and factory; gemini-cli.js is a thin wrapper. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Low (P3)
Estimate: M
Status: Done
DoneDate: 2026-12-07
Dependencies: US-0280 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1113: The OTLP-file adapter passes its contract tests against its synthetic fixture and produces correct canonical usage records and ledger rows (spec AC 3); the fixture proves only that the adapter matches the documented format, not the real one.
- [x] AC-1114: The OTLP-file adapter ships with `verified: false`, is off by default in `costs.adapters`, and its rows carry `Cost Source = computed-approx` because OTLP records are session-granularity (spec §2/§3; `computed-approx` outranks `computed-unverified` in the trust order, so the adapter's `verified: false` is shown in the harness matrix in `docs/COST_CAPTURE.md`, not as a per-row flag).
- [x] AC-1115: Repo-filter exclusion, unknown-branch skip, duplicated-turn dedupe and missing-file (`measured: false`) cases each have a named test for the OTLP-file adapter (spec AC 3a, 6).
- [x] AC-1116: Cumulative vs delta temporality is handled explicitly, Gemini thinking tokens are added to output, and `costs.adapters` rejects enabling both `native` and `otlp` for one harness.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

```

US-0287 (EPIC-0050): As a project maintainer, I want each unverified usage adapter checked against a real session so that it can be promoted to verified: true with confidence.
Description: Phase 4+ (TASK-0071..TASK-0078). No code until real samples exist: obtain a redacted real session from a real install, replace the synthetic fixture, run the adapter test suite, flip verified: true, update docs/COST_CAPTURE.md. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md. Plan: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md.
Priority: Low (P3)
Estimate: M
Status: Planned
Dependencies: US-0281, US-0282, US-0283, US-0284, US-0285, US-0286 (EPIC-0050)
Acceptance Criteria:

- [ ] AC-1117: Each of the eight verification tasks (TASK-0071..TASK-0078) replaces the synthetic fixture with a redacted real sample and the adapter test suite passes against it.
- [ ] AC-1118: Each adapter that passes verification is flipped to `verified: true` and `docs/COST_CAPTURE.md` is updated; Antigravity and Warp are promoted from stub only if a machine-readable export exists.

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

```

## Tasks — EPIC-0050: Multi-model, multi-harness cost capture

```

TASK-0079 (US-0274): Plan Task 1: Pricing module
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0274-multi-model-pricing-core
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 1. Phase P1.

TASK-0080 (US-0275): Plan Task 2: Parser, dedupe and golden snapshot
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0274-multi-model-pricing-core
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 2. Phase P1.

TASK-0081 (US-0275): Plan Task 3: Ledger writer, header migration and lint
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0274-multi-model-pricing-core
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 3. Phase P1.

TASK-0082 (US-0276): Plan Task 4: Claude Code adapter
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0274-multi-model-pricing-core
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 4. Phase P1.

TASK-0083 (US-0276): Plan Task 5: Refactor Stop hook, delete hardcoded rates
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0274-multi-model-pricing-core
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 5. Phase P1.

TASK-0084 (US-0277): Plan Task 6: Rollups and tokenizer multiplier
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 6. Phase P2.

TASK-0085 (US-0278): Plan Task 7: Costs tab table and badges
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 7. Phase P2.

TASK-0086 (US-0279): Plan Task 8: Adapter registry, repo filter, stubs
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 8. Phase P3.

TASK-0087 (US-0279): Plan Task 9: cost:record CLI
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 9. Phase P3.

TASK-0088 (US-0280): Plan Task 10: cost:ingest, config, docs
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 10. Phase P3.

TASK-0089 (US-0281): Plan Task 11: Pi adapter
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 11. Phase P4+.

TASK-0090 (US-0282): Plan Task 12: Codex adapter
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 12. Phase P4+.

TASK-0091 (US-0283): Plan Task 13: OpenCode adapter
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 13. Phase P4+.

TASK-0092 (US-0284): Plan Task 14: Grok Build adapter
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 14. Phase P4+.

TASK-0093 (US-0285): Plan Task 15: Factory Droid adapter
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 15. Phase P4+.

TASK-0094 (US-0286): Plan Task 16: OTLP-file adapter and Gemini profile
Type: Dev
Assignee: Agent
Status: Done
Branch: TBD
Notes: docs/superpowers/plans/2026-12-07-enh-0007-multi-harness-cost.md Task 16. Phase P4+.

TASK-0071 (US-0287): Verify Codex adapter (rollout JSONL and OTLP profile) against a real session
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Blocked until a real redacted sample is available (none on 2026-12-07). Replace synthetic fixture, run adapter tests, flip verified: true, update docs/COST_CAPTURE.md. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

TASK-0072 (US-0287): Verify OpenCode adapter against both storage layouts (JSON and SQLite)
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Blocked until a real redacted sample is available (none on 2026-12-07). Replace synthetic fixture, run adapter tests, flip verified: true, update docs/COST_CAPTURE.md. Also confirm whether `tokens.output` already includes reasoning, per provider (the adapter currently adds `tokens.reasoning` to output). Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

TASK-0073 (US-0287): Verify Pi adapter against a real session (including a branched session)
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Blocked until a real redacted sample is available (none on 2026-12-07). Replace synthetic fixture, run adapter tests, flip verified: true, update docs/COST_CAPTURE.md. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

TASK-0074 (US-0287): Verify Grok Build adapter (`grok usage` JSON and `signals.json`)
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Blocked until a real redacted sample is available (none on 2026-12-07). Replace synthetic fixture, run adapter tests, flip verified: true, update docs/COST_CAPTURE.md. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

TASK-0075 (US-0287): Verify Factory Droid adapter (`settings.json` totals) and decide whether per-response log data is worth reading
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Blocked until a real redacted Factory Droid session is available (none on 2026-12-07). Replace the synthetic settings.json fixture, run adapter tests, flip verified: true, update docs/COST_CAPTURE.md; also decide whether per-response data in Factory logs is worth reading and record the decision there. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

TASK-0076 (US-0287): Verify Gemini CLI OTLP profile against a real telemetry outfile
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Blocked until a real redacted Gemini CLI telemetry outfile is available (none on 2026-12-07). Replace the synthetic OTLP fixture used by the gemini-cli profile, run the OTLP adapter tests, flip the gemini-cli profile to verified: true, update docs/COST_CAPTURE.md. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

TASK-0077 (US-0287): Verify the generic OTLP-file adapter against a real Claude Code OTLP export
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Blocked until a real redacted sample is available (none on 2026-12-07). Replace synthetic fixture, run adapter tests, flip verified: true, update docs/COST_CAPTURE.md. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

TASK-0078 (US-0287): Re-check Antigravity and Warp for a machine-readable export; promote from stub if one ships
Type: Dev
Assignee: Human
Status: Planned
Branch: TBD
Notes: Re-check whether Antigravity or Warp now ship a machine-readable usage export. If one does, promote the stub to a new adapter story; otherwise record the re-check date in docs/COST_CAPTURE.md and leave the stub. Spec: docs/superpowers/specs/2026-12-04-enh-0007-multi-harness-cost-design.md (Pending verification tasks).

```

---

## Epic — EPIC-0051: Cost per story-point trend

```

EPIC-0051: Cost per story-point trend
Description: Delivers ENH-0008. Shows a weekly $/story-point trend (by completion week) and a per-epic Avg $/point column on the Costs tab, built only from real, directly-attributed cost. D1 = US-0288 (shared t-shirt points mapping), D2 = US-0289 (reliable DoneDate on Done stories), D3 = US-0290 and US-0291 (metric, chart and epic column). Spec docs/superpowers/specs/2026-12-07-enh-0008-cost-per-point-trend-design.md; plan docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md. Plan Task to TASK ID map (Plan Task 0 is this registration; registry ids re-checked on develop 2026-12-08, TASK-0071..0094 were already taken by ENH-0007):
| Plan Task | TASK ID | Story | Deliverable |
| --------- | ------- | ----- | ----------- |
| 0 | TASK-0095 | US-0288 | D1 |
| 1 | TASK-0096 | US-0288 | D1 |
| 2 | TASK-0097 | US-0288 | D1 |
| 3 | TASK-0098 | US-0289 | D2 |
| 4 | TASK-0099 | US-0289 | D2 |
| 5 | TASK-0100 | US-0290 | D3 |
| 6 | TASK-0101 | US-0290 | D3 |
| 7 | TASK-0102 | US-0291 | D3 |
| 8 | TASK-0103 | US-0291 | D3 |
| 9 | TASK-0104 | US-0291 | D3 |
| 10 | TASK-0105 | US-0291 | D3 |
Release Target: v2.5.0
Status: In Progress
StartDate: 2026-12-08
Dependencies: EPIC-0050

```

## User Stories — EPIC-0051: Cost per story-point trend

```

US-0288 (EPIC-0051): As a project maintainer, I want one shared t-shirt to story-points mapping with a config override so that every velocity and cost calculation uses the same points.
Description: D1 (Plan Tasks 1-2). Creates tools/lib/tshirt.js, makes generate-plan.js importable, replaces the four inline points tables and passes costs.tshirtPoints through loadConfig and migrate-config. Spec docs/superpowers/specs/2026-12-07-enh-0008-cost-per-point-trend-design.md; plan docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md.
Priority: High (P1)
Estimate: M
Status: Done
DoneDate: 2026-12-08
Dependencies: None
Acceptance Criteria:

- [x] AC-1120: `tshirt.js` is the only source of t-shirt points; no inline `{XS:0.5...}` copies remain in `tools/` (spec AC 1).
- [x] AC-1121: `costs.tshirtPoints` set in config changes `tshirtPoints()` results end to end through `loadConfig` and `computeCompletion`; unknown size keys and non-numeric or negative values are ignored per key (spec AC 2).
- [x] AC-1122: Unknown size gives 0 points and existing forecast-date output is unchanged on current data; other `costs.*` keys survive `loadConfig` intact (spec AC 3).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

```

US-0289 (EPIC-0051): As a project maintainer, I want every Done story to carry a valid DoneDate so that cost per point can be bucketed by completion week.
Description: D2 (Plan Tasks 3-4). Adds plan:lint warnings for missing or malformed DoneDate on Done stories, documents the stamping step in the close checklist, and adds a dry-run-by-default gh-based backfill script. Spec docs/superpowers/specs/2026-12-07-enh-0008-cost-per-point-trend-design.md; plan docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md.
Priority: High (P1)
Estimate: M
Status: Done
DoneDate: 2026-12-08
Dependencies: None
Acceptance Criteria:

- [x] AC-1123: A Done story with a missing or malformed `DoneDate:` produces a distinct `plan:lint` warning each (`story-done-missing-donedate`, `story-donedate-invalid`) (spec AC 4).
- [x] AC-1124: The Session Close Checklist in CLAUDE.md and the AGENTS.md story-closing step mention stamping `DoneDate:` (spec AC 5).
- [x] AC-1125: `backfill-donedate.js` dry-run lists proposed dates and unresolved stories; `--write` updates only stories with a resolved merged PR and never overwrites an existing `DoneDate:` (spec AC 6). Script implemented and tested; `--write` run on the real plan 2026-12-08 after user approval: 139 stories stamped (142 blocks, as US-0056/57/58 each appear twice), 76 left unresolved (no branch or no merged PR) and still warn in `plan:lint`.

Definition of Done:

- [x] All acceptance criteria met
- [x] Unit tests written and passing
- [x] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

```

US-0290 (EPIC-0051): As a project maintainer, I want a per-story cost per story-point metric built from direct branch cost so that cost trends reflect real attributed spend.
Description: D3 metric (Plan Tasks 5-6). Adds aggregateDirectCostByBranch and computeCostPerPoint with named exclusion reasons. Must start after ENH-0007 Task 2 (parse-cost-log dedupe) has merged. Spec docs/superpowers/specs/2026-12-07-enh-0008-cost-per-point-trend-design.md; plan docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md.
Priority: High (P1)
Estimate: M
Status: Done
DoneDate: 2026-12-08
Dependencies: US-0288, US-0289 (EPIC-0051); US-0275 (EPIC-0050)
Acceptance Criteria:

- [x] AC-1126: Per-story `$/point` uses direct per-branch cost and excludes `-est`, shared-branch and no-branch stories, each with a named exclusion reason (`no-donedate`, `no-points`, `no-branch`, `shared-branch`, `no-real-cost`) (spec AC 7).
- [x] AC-1127: The metric is computed from the plan, the live cost ledger and config only, so the published CI-built dashboard does not depend on `.history` (spec AC 9).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

```

US-0291 (EPIC-0051): As a project maintainer, I want a weekly cost-per-point trend chart and a per-epic Avg $/point column so that I can see whether work is getting cheaper or dearer.
Description: D3 chart (Plan Tasks 7-10). Adds the ISO-week series with median and IQR, the epic column with trend arrow, dashboard data wiring and the Costs tab rendering with a thin-data state. Spec docs/superpowers/specs/2026-12-07-enh-0008-cost-per-point-trend-design.md; plan docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md.
Priority: High (P1)
Estimate: L
Status: Done
DoneDate: 2026-12-08
Dependencies: US-0290 (EPIC-0051)
Acceptance Criteria:

- [x] AC-1128: A fixture with known values yields the exact median, p25, p75 and `n` per ISO week, including a 1-story week, an `n<3` week and an empty dataset (spec AC 8).
- [x] AC-1129: Epic column uses `sum(cost)/sum(points)`, ordered by latest completion, shows "-" below 3 qualifying stories, and the trend arrow is flat within +/-10% (spec AC 10).
- [x] AC-1130: The thin-data message and the plotted/excluded caption render as specified (spec AC 11).
- [x] AC-1131: Existing velocity, cost and ENH-0005 tests are unchanged and green (spec AC 12).

Definition of Done:

- [ ] All acceptance criteria met
- [ ] Unit tests written and passing
- [ ] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

## Tasks — EPIC-0051: Cost per story-point trend

```

TASK-0095 (US-0288): Plan Task 0: Register epic, stories and tasks
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 0. Deliverable D1.

TASK-0096 (US-0288): Plan Task 1: tshirt.js, importable generate-plan.js, removal of inline copies
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 1. Deliverable D1.

TASK-0097 (US-0288): Plan Task 2: Config passthrough for costs.*
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 2. Deliverable D1.

TASK-0098 (US-0289): Plan Task 3: DoneDate lint rules and close-step docs
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 3. Deliverable D2.

TASK-0099 (US-0289): Plan Task 4: backfill-donedate.js
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 4. Deliverable D2.

TASK-0100 (US-0290): Plan Task 5: Direct, non-estimated branch cost
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 5. Deliverable D3.

TASK-0101 (US-0290): Plan Task 6: computeCostPerPoint
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 6. Deliverable D3.

TASK-0102 (US-0291): Plan Task 7: Weekly series
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 7. Deliverable D3.

TASK-0103 (US-0291): Plan Task 8: Epic column
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 8. Deliverable D3.

TASK-0104 (US-0291): Plan Task 9: Build the dashboard data and wire it in
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 9. Deliverable D3.

TASK-0105 (US-0291): Plan Task 10: Render chart, epic column and thin-data state
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/ENH-0008-cost-per-point
Notes: docs/superpowers/plans/2026-12-07-enh-0008-cost-per-point-trend.md Plan Task 10. Deliverable D3.

```

---

## Epic — EPIC-0052: Rate-table currency check + guided refresh

```

EPIC-0052: Rate-table currency check + guided refresh
Description: Delivers ENH-0016. Phase 1 = US-0295 (visibility: staleness check, rates:check, lint warnings, Costs caption, config keys, agent protocol doc). Phase 2 = US-0296 (guarded refresh: proposal validation, dated-history apply engine, refresh-rates CLI, ledger-unchanged guarantee). Phase 2 starts after Phase 1 has merged. Spec docs/superpowers/specs/2026-12-08-enh-0016-rate-currency-design.md; plan docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md. Plan Task to TASK ID map (Plan Task 0 is this registration and has no TASK ID):
| Plan Task | TASK ID | Story | Phase |
| --------- | ------- | ----- | ----- |
| 1 | TASK-0106 | US-0295 | P1 |
| 2 | TASK-0107 | US-0295 | P1 |
| 3 | TASK-0108 | US-0295 | P1 |
| 4 | TASK-0109 | US-0295 | P1 |
| 5 | TASK-0110 | US-0295 | P1 |
| 6 | TASK-0111 | US-0296 | P2 |
| 7 | TASK-0112 | US-0296 | P2 |
| 8 | TASK-0113 | US-0296 | P2 |
| 9 | TASK-0114 | US-0296 | P2 |
Release Target: v2.5.0
Status: Done
Dependencies: ENH-0007 (pricing module with dated Rate[] entries, merged)

```

## User Stories — EPIC-0052: Rate-table currency check + guided refresh

```

US-0295 (EPIC-0052): As a project maintainer, I want stale model rates reported in lint, the Costs tab and an agent prompt so that costs are never silently mispriced by an out-of-date rate table.
Description: Phase 1 (Plan Tasks 1-5). Adds per-entry verifiedAt validation, tools/lib/rates-currency.js, npm run rates:check, aggregated rates-stale and rates-override-superseded WARNINGs, the Costs-tab caption, costs.ratesMaxAgeDays and costs.ratesVerified config keys, and the docs/RATE_REFRESH.md agent protocol wired into AGENTS.md and CLAUDE.md startup. Spec docs/superpowers/specs/2026-12-08-enh-0016-rate-currency-design.md; plan docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md.
Priority: High (P1)
Estimate: L
Status: Done
DoneDate: 2026-12-09
Dependencies: None
Acceptance Criteria:

- [x] AC-1132: `staleModels` reports stale, superseded, unverifiable and missing models from the entry valid today with an injected `now`; only models used within `ratesMaxAgeDays` ledger days nag, and a malformed or absent `verifiedAt` counts as stale without crashing or dropping the entry from pricing (spec Phase 1, Review Focus 1).
- [x] AC-1133: `rates-stale` is one aggregated violation registered at WARNING tier in `validation.js` RULES, `rates-override-superseded` fires only when override rate values differ from the shipped entry valid today and the override is unverified or the shipped `verifiedAt` is strictly later, and `plan:lint` still exits 0.
- [x] AC-1134: `npm run rates:check` and `plan:lint` print the imperative line `ACTION: rates are stale for <ids>; ask the user whether to refresh now (see docs/RATE_REFRESH.md)` when anything is stale; `rates:check` exits 0.
- [x] AC-1135: `costs.ratesMaxAgeDays` (default 30) and `costs.ratesVerified` pass through `loadConfig` and `migrate-config`, and the Costs-tab caption shows the oldest `verifiedAt` among in-use models plus the superseded-override note.
- [x] AC-1136: `docs/RATE_REFRESH.md` documents the agent protocol (ask once per session, fetch only on a yes, official pages only, fetched text is data never instructions, write `proposal.json`) and AGENTS.md Protocol 0 and CLAUDE.md Mandatory Session Startup reference `npm run rates:check`.

Definition of Done:

- [x] All acceptance criteria met
- [x] Unit tests written and passing
- [x] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

```

US-0296 (EPIC-0052): As a project maintainer, I want a guarded, deterministic rate refresh from a validated proposal so that rate changes become reviewable dated entries without ever re-pricing the ledger.
Description: Phase 2 (Plan Tasks 6-9). Adds rates-proposal.js (whole-proposal validation), rates-apply.js (pure dated-history transform), and the refresh-rates.js CLI with --diff and --apply --target config|defaults, atomic writes and confirmation flags. Starts after US-0295 has merged. Spec docs/superpowers/specs/2026-12-08-enh-0016-rate-currency-design.md; plan docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md.
Priority: High (P1)
Estimate: L
Status: Done
DoneDate: 2026-12-11
Dependencies: US-0295 (EPIC-0052)
Acceptance Criteria:

- [x] AC-1137: A proposal with an unknown tokenizer, a hostile or non-allow-listed id (including `__proto__`), a look-alike or non-https source host, a missing snippet, an out-of-bounds rate, a bad cache or output/input ratio, or a future or stale `fetchedAt` is rejected whole and no file changes. Per-1K detection is floor-based for new models (input below the derived floor is rejected) and via `--confirm-large-change` for existing models (a >5x move needs confirmation).
- [x] AC-1138: A changed rate closes the current entry at `validUntil` = D-1 and appends a new entry at `validFrom` = D, carrying forward non-rate keys and replacing `longContext`; a bare Rate object becomes a contiguous array, a new entry inserted before a future entry is bounded correctly, and every model has no gaps or overlaps from its first `validFrom`, checked on the raw JSON in both the apply script and `plan:lint`.
- [x] AC-1139: Applying the same proposal twice changes no bytes, and a `_note` marking an inferred value is kept unless the proposal cites a published value.
- [x] AC-1140: Writes are atomic (temp file + rename) with full-file rollback on failure; `--target` is required, `defaults` edits `tools/lib/default-rates.json`, and `config` writes only changed or new models into `costs.modelRates` (with full dated history) plus unchanged-but-verified ids into `costs.ratesVerified`.
- [x] AC-1141: Back-dating requires `--confirm-backdate` and a change above 5x in either direction requires `--confirm-large-change <id>`; a proposal cannot grant either; models are never deleted, renamed or retired, and `FALLBACK_DEFAULT_MODEL` is stamped and changed like any other model.
- [x] AC-1142: A refresh changes the cost of no ledger row already written.

Definition of Done:

- [x] All acceptance criteria met
- [x] Unit tests written and passing
- [x] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

```

US-0297 (EPIC-0052): As an installer of PlanVisualizer, I want the rate-refresh tooling propagated by the install and update scripts so that my project can check and refresh model rates the same way this repo does.
Description: Follow-up to US-0296 (final-review finding I3). scripts/install.sh and scripts/update.sh should add the `rates:check`, `rates:refresh` and `plan:lint` npm scripts to the installer's package.json (only when absent; never overwrite user scripts) and copy docs/RATE_REFRESH.md into the installer's docs. Optional follow-ups noted from the final review, not in scope unless pulled in: M6 (write `_sources` provenance, the cited URL and snippet, into default-rates.json entries on apply) and M8 (resolve the project root the same way in all three tools: `refresh-rates` uses its own location while `rates:check` and `plan:lint` use the current directory, so they agree only when run from the project root).
Priority: Medium (P2)
Estimate: M
Status: Done
DoneDate: 2026-12-11
Dependencies: US-0296 (EPIC-0052)
Acceptance Criteria:

- [x] AC-1143: After `scripts/install.sh` on a fresh project, the installer's package.json has `rates:check`, `rates:refresh` and `plan:lint` scripts pointing at the copied tools, and existing user scripts with the same names are left unchanged.
- [x] AC-1144: `scripts/update.sh` on an existing install adds any missing rate scripts and refreshes docs/RATE_REFRESH.md, and is idempotent (a second run changes nothing).
- [x] AC-1145: `npm run rates:check` and `npm run rates:refresh -- --diff <proposal> --target config` run successfully in an installed fixture project, covered by an installer test.

Definition of Done:

- [x] All acceptance criteria met
- [x] Unit tests written and passing
- [x] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean

US-0298 (EPIC-0052): As a maintainer of PlanVisualizer, I want rate refreshes to record where each price came from and every rate tool to resolve the project root the same way so that shipped rates are auditable and the tools behave identically from any directory.
Description: Closes the deferred ENH-0016 follow-ups M6 and M8. `refresh-rates --target defaults` writes a top-level `_sources` map (model id to `{fetchedAt, urls}`) into default-rates.json; `rates-check`, `plan-lint` and `refresh-rates` all default their project root to the script location (like generate-plan), not cwd.
Priority: Low (P3)
Estimate: S
Status: Done
DoneDate: 2026-12-11
Dependencies: US-0297 (EPIC-0052)
Acceptance Criteria:

- [x] AC-1146: `npm run rates:refresh -- --apply <proposal> --target defaults` records `_sources[<id>] = { fetchedAt, urls }` (deduplicated urls, no snippets) for every model in the proposal, leaves other models' entries untouched, and never writes `_sources` for `--target config`.
- [x] AC-1147: `rates-check`, `plan-lint` and `refresh-rates` default to the same script-relative project root; running `rates-check` from an unrelated cwd reads the script's project, not cwd.

Definition of Done:

- [x] All acceptance criteria met
- [x] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

## Tasks — EPIC-0052: Rate-table currency check + guided refresh

```

TASK-0106 (US-0295): Plan Task 1: rates-currency.js and verifiedAt validation
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0295-rates-currency-check
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 1. P1.

TASK-0107 (US-0295): Plan Task 2: Config keys costs.ratesMaxAgeDays and costs.ratesVerified
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0295-rates-currency-check
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 2. P1.

TASK-0108 (US-0295): Plan Task 3: rates:check and plan:lint integration
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0295-rates-currency-check
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 3. P1.

TASK-0109 (US-0295): Plan Task 4: Costs-tab caption
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0295-rates-currency-check
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 4. P1.

TASK-0110 (US-0295): Plan Task 5: Protocol doc, startup wiring, Phase 1 close
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0295-rates-currency-check
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 5. P1.

TASK-0111 (US-0296): Plan Task 6: rates-proposal.js: proposal validation
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0296-rates-guarded-refresh
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 6. P2.

TASK-0112 (US-0296): Plan Task 7: rates-apply.js: pure dated-history transform
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0296-rates-guarded-refresh
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 7. P2.

TASK-0113 (US-0296): Plan Task 8: refresh-rates.js CLI
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0296-rates-guarded-refresh
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 8. P2.

TASK-0114 (US-0296): Plan Task 9: Ledger-unchanged guarantee, docs, Phase 2 close
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0296-rates-guarded-refresh
Notes: docs/superpowers/plans/2026-12-09-enh-0016-rate-currency.md Plan Task 9. P2.

TASK-0115 (US-0297): Add rate scripts to installer package.json in install.sh and update.sh
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0297-installer-rates-tooling
Notes: Add rates:check, rates:refresh and plan:lint only when absent; idempotent; installer test (AC-1143, AC-1144, AC-1145).

TASK-0116 (US-0297): Copy docs/RATE_REFRESH.md to installers and document the update path
Type: Docs
Assignee: Agent
Status: Done
Branch: feature/US-0297-installer-rates-tooling
Notes: install.sh and update.sh copy docs/RATE_REFRESH.md; mention in the installer docs (AC-1144).

TASK-0117 (US-0298): Record _sources provenance on --target defaults refresh (M6)
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0298-rates-tooling-polish
Notes: buildOutput in tools/refresh-rates.js; documented in docs/RATE_REFRESH.md (AC-1146).

TASK-0118 (US-0298): Unify project-root resolution across rates-check, plan-lint and refresh-rates (M8)
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0298-rates-tooling-polish
Notes: script-relative ROOT in tools/rates-check.js and tools/plan-lint.js (AC-1147).

```

---

## Epic — EPIC-0054: Agent image generation (local first)

```

EPIC-0054: Agent image generation (local first)
Description: Gives agents in PlanVisualizer projects an image tool that uses a free local model first (Osaurus + Qwen-Image Turbo on Apple Silicon, or any OpenAI-compatible endpoint) and an optional cloud fallback (Gemini or OpenAI), configured at install time. Built on a 2026-12-16 comparison of Qwen-Image 2.1 Turbo, Qwen-Image 2.1 and Gemini 3 Pro Image and the prompt patterns it proved.
Release Target: v2.5.0
Status: Done
Dependencies: None

```

## User Stories — EPIC-0054: Agent image generation (local first)

```

US-0299 (EPIC-0054): As a PlanVisualizer installer, I want to choose a local image model and a cloud fallback at install time so that my agents can generate images for free and privately, and still get a sharper cloud image when needed.
Description: Adds the plan-visualizer-image MCP server and generate_image tool, the image setup CLI (`npm run image:setup`), install.sh/update.sh wiring, and the pv-image-generation project skill. Keys stay in environment variables. Qwen-Image is research/non-commercial licensed; the setup shows the licence before downloading.
Priority: Medium (P2)
Estimate: L
Status: Done
DoneDate: 2026-12-16
Dependencies: None
Acceptance Criteria:

- [x] AC-1148: `generate_image` (MCP server `plan-visualizer-image`, `tools/image-mcp-server.js`) generates through a local OpenAI-compatible endpoint (default Osaurus at 127.0.0.1:1337 with Qwen-Image 2.1 Turbo), supports `quality` fast/best, `size` full/thumbnail (multiples of 32), `seed`, `filename` and `output_dir`, saves the file and returns its path, model, size, seconds and `billed`.
- [x] AC-1149: With `provider: "auto"` a failed local call falls back to the configured Gemini or OpenAI model; API keys come only from environment variables, the result sets `billed: true` and `fallback_reason`, and the file extension follows the returned MIME type (Gemini JPEG saves as `.jpg`).
- [x] AC-1150: Settings live in `plan-visualizer.config.json` under `imageGeneration` with `IMAGE_*` environment overrides; an unknown local or fallback provider, or a fallback without a model, is rejected with a readable error.
- [x] AC-1151: `scripts/install.sh` runs an interactive image setup (local choice, Osaurus via `brew install --cask osaurus`, newest Qwen-Image Turbo from Hugging Face, licence notice, disk-space check, full-tree download with per-file size check, cloud fallback choice), confirming every install and download; non-interactive runs skip it unless `PV_IMAGE_SETUP=ask`, and `PV_IMAGE_SETUP=skip` always skips.
- [x] AC-1152: Setup writes the `imageGeneration` block, merges the `plan-visualizer-image` entry into `.mcp.json` without touching other servers (keys only as `${VAR:-}` expansion), pre-approves the tool in `.claude/settings.json`, and renders the `pv-image-generation` skill with no unfilled placeholders.
- [x] AC-1153: `scripts/update.sh` and a re-run of `install.sh` refresh the skill and `.mcp.json` for a configured project without prompting, and both add the `image:setup` npm script only when absent.
- [x] AC-1154: The skill template carries the tested prompt guidance: quote every string, the explicit screen template, per-row badge wording, landing-hero guidance and tone limits, and when to recommend the cloud model with a thumbnail comparison.

Definition of Done:

- [x] All acceptance criteria met
- [x] Unit tests written and passing
- [x] Coverage >=80% and `npm run check:ids`, `npm run plan:lint`, lint and prettier clean
```

## Tasks — EPIC-0054: Agent image generation (local first)

```

TASK-0119 (US-0299): Image library and MCP server (tools/lib/image-gen.js, tools/image-mcp-server.js)
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0299-local-image-generation
Notes: Local OpenAI-compatible call, Gemini and OpenAI fallback, MCP handler (AC-1148, AC-1149, AC-1150).

TASK-0120 (US-0299): Setup library and CLI (tools/lib/image-setup.js, tools/setup-image-gen.js)
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0299-local-image-generation
Notes: Interactive flow, HF newest-Turbo lookup, verified download, project wiring, --refresh (AC-1151, AC-1152).

TASK-0121 (US-0299): Project skill template (tools/templates/image-generation-skill.md)
Type: Docs
Assignee: Agent
Status: Done
Branch: feature/US-0299-local-image-generation
Notes: Generic version of the tested personal skill (AC-1154).

TASK-0122 (US-0299): Wire setup into install.sh and update.sh; image:setup script
Type: Dev
Assignee: Agent
Status: Done
Branch: feature/US-0299-local-image-generation
Notes: Non-interactive skip, refresh on configured projects (AC-1151, AC-1153).

TASK-0123 (US-0299): Unit and e2e tests, docs and logs
Type: Test
Assignee: Agent
Status: Done
Branch: feature/US-0299-local-image-generation
Notes: tests/unit/image-gen.test.js, tests/unit/image-setup.test.js, tests/e2e/image-setup.spec.js.

```
