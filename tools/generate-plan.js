#!/usr/bin/env node
'use strict';

/**
 * Plan Visualizer
 * Run: node tools/generate-plan.js
 * Output: <docs.outputDir>/plan-status.html + <docs.outputDir>/plan-status.json
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const { parseReleasePlan } = require('./lib/parse-release-plan');
const { parseTestCases } = require('./lib/parse-test-cases');
const { parseBugs } = require('./lib/parse-bugs');
const { parseCostLog, aggregateCostByBranch } = require('./lib/parse-cost-log');
const { parseCoverage } = require('./lib/parse-coverage');
const { parseRecentActivity } = require('./lib/parse-progress');
const { parseLessons } = require('./lib/parse-lessons');
const {
  computeProjectedCost,
  attributeAICosts,
  buildCostPerPoint,
  attributeBugCosts,
  computeCacheHitSeries,
  buildSessionTimeline,
  buildCostHistory,
  computeDeltaSpend,
  defaultModelTokenRates,
} = require('./lib/compute-costs');
const { detectAtRisk } = require('./lib/detect-at-risk');
const { computeAllRisk } = require('./lib/compute-risk');
const { tshirtPoints } = require('./lib/tshirt');
const { isIsoDate } = require('./lib/pricing');
const { saveSnapshot, loadSnapshots, dedupeSnapshots, extractTrends, velocityByWeek } = require('./lib/snapshot');
const { buildModelCost } = require('./lib/model-cost');
const { loadReported, DEFAULT_REPORTED_PATH } = require('./lib/reported-cost');
const { computeBudgetMetrics, generateBudgetCSV } = require('./lib/budget');
const { renderHtml } = require('./lib/render-html');
const { backfillHistory, calculateAvgTokensPerEstimate, estimateStoryCost } = require('./lib/historical-sim');
const { fetchGitHubStatus } = require('./lib/fetch-github-status');
const { compactMemory } = require('./lib/memory-index');
const { archiveStaleMemory } = require('./lib/memory-archiver');
const reader = require('./lib/repository/sdlc-status-reader');
const { maybeAutoIngest } = require('./ingest-usage');

function applyPendingApprovals() {
  try {
    const { dispatch } = require('./agent-spec-plan');
    dispatch({ cmd: 'apply-pending' }, {});
  } catch (e) {
    console.warn(`[generate-plan] apply-pending skipped: ${e.message}`);
  }
}

const ROOT = path.join(__dirname, '..');

// Load agents config (agents.config.json) — used by About modal + Agent Workload widget.
let AGENTS_CONFIG = {};
try {
  const agentsCfgPath = path.join(ROOT, 'agents.config.json');
  if (fs.existsSync(agentsCfgPath)) AGENTS_CONFIG = JSON.parse(fs.readFileSync(agentsCfgPath, 'utf8'));
} catch (e) {
  console.warn('[generate-plan] Could not load agents.config.json:', e.message);
}

const DEFAULTS = {
  project: { name: 'NomadCode', tagline: 'Code from anywhere.' },
  docs: {
    releasePlan: 'docs/RELEASE_PLAN.md',
    testCases: 'docs/TEST_CASES.md',
    bugs: 'docs/BUGS.md',
    costLog: 'docs/AI_COST_LOG.md',
    lessons: 'docs/LESSONS.md',
    outputDir: 'docs',
  },
  coverage: { summaryPath: 'docs/coverage/coverage-summary.json' },
  progress: { path: 'progress.md' },
  costs: {
    hourlyRate: 100,
    tshirtHours: { XS: 2, S: 4, M: 8, L: 16, XL: 32 },
    tshirtPoints: {},
    ratesMaxAgeDays: 30,
    ratesVerified: {},
  },
  budget: { totalUsd: null, byEpic: {}, thresholds: [50, 75, 90, 100] },
};

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function loadConfig(root = ROOT) {
  const cfgPath = path.join(root, 'plan-visualizer.config.json');
  if (!fs.existsSync(cfgPath)) return DEFAULTS;
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const KNOWN_KEYS = [
      'project',
      'docs',
      'coverage',
      'progress',
      'costs',
      'budget',
      'github',
      'memory',
      'orchestration',
    ];
    Object.keys(raw).forEach((k) => {
      if (!KNOWN_KEYS.includes(k)) console.warn(`[generate-plan] Unknown config key: "${k}" — ignored`);
    });
    return {
      project: { ...DEFAULTS.project, ...raw.project },
      docs: { ...DEFAULTS.docs, ...raw.docs },
      coverage: { ...DEFAULTS.coverage, ...raw.coverage },
      progress: { ...DEFAULTS.progress, ...raw.progress },
      costs: {
        // Spread first so any costs.* key not named below passes through intact.
        ...raw.costs,
        hourlyRate: raw.costs?.hourlyRate ?? DEFAULTS.costs.hourlyRate,
        defaultModel: raw.costs?.defaultModel,
        modelRates: raw.costs?.modelRates,
        serviceTierMultipliers: raw.costs?.serviceTierMultipliers,
        adapters: raw.costs?.adapters,
        autoIngest: raw.costs?.autoIngest ?? false,
        driftTolerance: raw.costs?.driftTolerance ?? 0.1,
        ingestSinceDays: raw.costs?.ingestSinceDays,
        reportedPath: raw.costs?.reportedPath,
        tshirtHours: {
          ...DEFAULTS.costs.tshirtHours,
          ...raw.costs?.tshirtHours,
        },
        tshirtPoints: isPlainObject(raw.costs?.tshirtPoints) ? { ...raw.costs.tshirtPoints } : {},
        // ENH-0016: rate-table currency check. Overridden explicitly because ...raw.costs spreads first.
        ratesMaxAgeDays:
          typeof raw.costs?.ratesMaxAgeDays === 'number' &&
          Number.isFinite(raw.costs.ratesMaxAgeDays) &&
          raw.costs.ratesMaxAgeDays > 0
            ? raw.costs.ratesMaxAgeDays
            : DEFAULTS.costs.ratesMaxAgeDays,
        ratesVerified: isPlainObject(raw.costs?.ratesVerified)
          ? Object.fromEntries(Object.entries(raw.costs.ratesVerified).filter(([, v]) => isIsoDate(v)))
          : {},
      },
      budget: {
        totalUsd: raw.budget?.totalUsd ?? DEFAULTS.budget.totalUsd,
        byEpic: { ...DEFAULTS.budget.byEpic, ...raw.budget?.byEpic },
        thresholds: raw.budget?.thresholds ?? DEFAULTS.budget.thresholds,
      },
    };
  } catch (e) {
    console.warn('[generate-plan] Failed to parse plan-visualizer.config.json; using defaults.', e.message);
    return DEFAULTS;
  }
}

function readFile(relPath) {
  const full = path.join(ROOT, relPath);
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
}

function readJson(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    return null;
  }
}

function getCommitSha() {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function getBuildNumber() {
  try {
    return execSync('git rev-list --count HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return '0';
  }
}

function getCurrentBranch() {
  try {
    return execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function getAppVersion() {
  // Read PlanVisualizer tool's own package.json (one level up from tools/)
  try {
    const appPkgPath = path.join(__dirname, '..', 'package.json');
    const appPkg = JSON.parse(fs.readFileSync(appPkgPath, 'utf8'));
    return { name: appPkg.name || 'plan-visualizer', version: appPkg.version || '0.0.0' };
  } catch {
    return { name: 'plan-visualizer', version: '0.0.0' };
  }
}

function computeCompletion(stories, trends, config) {
  if (!trends || !trends.dates || trends.dates.length < 2) return null;
  const pts = (s) => tshirtPoints(s.estimate, config);
  const done = stories.filter((s) => s.status === 'Done');
  if (done.length < 2) return null;
  const completedPts = done.reduce((sum, s) => sum + pts(s), 0);
  const remainingPts = stories
    .filter((s) => s.status !== 'Done' && s.status !== 'Retired')
    .reduce((sum, s) => sum + pts(s), 0);
  if (remainingPts === 0) return null;
  const firstDate = new Date(trends.dates[0]);
  const lastDate = new Date(trends.dates[trends.dates.length - 1]);
  const weeksElapsed = (lastDate - firstDate) / (7 * 24 * 60 * 60 * 1000);
  if (weeksElapsed < 1) return null;
  const ptsPerWeek = completedPts / weeksElapsed;
  if (ptsPerWeek <= 0) return null;
  const weeksRemaining = remainingPts / ptsPerWeek;
  const likelyMs = lastDate.getTime() + weeksRemaining * 7 * 24 * 60 * 60 * 1000;
  const rangeMs = weeksRemaining * 0.2 * 7 * 24 * 60 * 60 * 1000;
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmt = (d) => `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
  const storiesPerWeek = done.length / weeksElapsed;
  return {
    likelyDate: fmt(new Date(likelyMs)),
    rangeStart: fmt(new Date(likelyMs - rangeMs)),
    rangeEnd: fmt(new Date(likelyMs + rangeMs)),
    velocityWeeks: Math.round(weeksElapsed),
    storiesPerWeek: Number(storiesPerWeek.toFixed(1)),
    pointsPerWeek: Number(ptsPerWeek.toFixed(1)),
  };
}

async function main() {
  applyPendingApprovals();
  const config = loadConfig();
  try {
    compactMemory({ root: ROOT });
  } catch (e) {
    console.warn('[generate-plan] memory:compact skipped:', e.message);
  }
  if (config.memory && config.memory.autoArchive) {
    archiveStaleMemory({ root: ROOT, days: config.memory.staleDays || 90 });
  }
  const HOURS = config.costs.tshirtHours;
  const RATE = config.costs.hourlyRate;

  console.log('[generate-plan] Reading source files...');

  // Phase C.2 (US-0231, flag-guarded): when PV_DASHBOARD_VIA_REPO=1, populate
  // the SQLite index BEFORE the legacy parse so the dashboard read path can
  // pull structural fields from `repo.*`. Phase B's indexer is non-destructive
  // and safe to run before HTML/JSON emission; the unconditional move from
  // post-render (lines ~470) to pre-parse is fine. If it fails, we fall back
  // to the legacy parse only — the flag path silently degrades.
  let repoForDashboard = null;
  if (process.env.PV_DASHBOARD_VIA_REPO !== '0') {
    try {
      const { Repository } = require('./lib/repository');
      const { indexAll } = require('./lib/repository/indexers');
      const repo = Repository.getInstance({ root: ROOT });
      indexAll({ index: repo.index, markdown: repo.markdown, warningsChannel: repo.warningsChannel });
      repoForDashboard = repo;
    } catch (e) {
      console.warn('[generate-plan] PV_DASHBOARD_VIA_REPO: index emit skipped (non-fatal):', e.message);
    }
  }

  let { epics, stories, tasks } = parseReleasePlan(readFile(config.docs.releasePlan));

  if (repoForDashboard) {
    try {
      const { mergeRepoData } = require('./lib/dashboard-repo-reader');
      const repoData = {
        epics: repoForDashboard.epics.list(),
        stories: repoForDashboard.stories.list(),
        acs: repoForDashboard.acs.list(),
      };
      console.log('[generate-plan] dashboard reads via repo:', {
        epics: repoData.epics.length,
        stories: repoData.stories.length,
        acs: repoData.acs.length,
      });
      const merged = mergeRepoData({ epics, stories, tasks }, repoData);
      epics = merged.epics;
      stories = merged.stories;
      tasks = merged.tasks;
    } catch (e) {
      console.warn('[generate-plan] PV_DASHBOARD_VIA_REPO: repo merge skipped (non-fatal):', e.message);
    }
  }

  // US-0181: merge orchestration state (specPhase/planPhase) from sdlc-status.json
  // into each story so the Pending Approvals widget can read it.
  try {
    const sdlcPath = path.join(ROOT, 'docs/sdlc-status.json');
    if (fs.existsSync(sdlcPath)) {
      const sdlc = JSON.parse(fs.readFileSync(sdlcPath, 'utf8'));
      // US-0260: dual-read via accessor — reads programme.stories then falls
      // back to legacy top-level stories. Fallback removed in US-0261.
      const sdlcStories = reader.stories(sdlc);
      for (const story of stories) {
        const o = sdlcStories[story.id];
        if (o && o.specPhase) story.specPhase = o.specPhase;
        if (o && o.planPhase) story.planPhase = o.planPhase;
        if (o && o.phaseHistory) story.phaseHistory = o.phaseHistory;
      }
    }
  } catch (e) {
    console.warn(`[generate-plan] could not merge orchestration state: ${e.message}`);
  }
  const testCases = parseTestCases(readFile(config.docs.testCases));
  const bugs = parseBugs(readFile(config.docs.bugs));
  await maybeAutoIngest(config); // opt-in (costs.autoIngest); non-fatal
  const costRows = parseCostLog(readFile(config.docs.costLog));
  const costByBranch = aggregateCostByBranch(costRows);
  const coverageJson = readJson(config.coverage.summaryPath);
  const coverage = coverageJson
    ? parseCoverage(coverageJson)
    : {
        lines: 0,
        statements: 0,
        functions: 0,
        branches: 0,
        overall: 0,
        meetsTarget: false,
        available: false,
      };
  const recentActivity = parseRecentActivity(readFile(config.progress.path), 5);
  const lessons = parseLessons(readFile(config.docs.lessons));

  // Back-fill lessonEncoded on bugs using LESSONS.md **Bugs:** as source of truth.
  // parse-bugs reads this field from docs/BUGS.md which has no Lesson Encoded entries,
  // so we derive it here from the inverse mapping in LESSONS.md.
  const bugToLesson = {};
  for (const lesson of lessons) {
    for (const bugId of lesson.bugIds || []) {
      if (!bugToLesson[bugId]) bugToLesson[bugId] = lesson.id;
    }
  }
  for (const bug of bugs) {
    if (!bug.lessonEncoded && bugToLesson[bug.id]) {
      bug.lessonEncoded = `Yes — ${bugToLesson[bug.id]}`;
    }
  }

  const aiAttribution = attributeAICosts(stories, costByBranch);
  const avgTokens = calculateAvgTokensPerEstimate(
    {
      stories,
      costs: aiAttribution,
    },
    config,
  );
  const hasRealCosts = Object.values(aiAttribution).some((c) => c && c.costUsd > 0);

  const tokenRates = defaultModelTokenRates(config);
  const costs = {};
  for (const story of stories) {
    let projectedUsd;
    if (story.status === 'Done' || story.status === 'In Progress') {
      projectedUsd = computeProjectedCost(story.estimate, HOURS, RATE);
    } else if (hasRealCosts && avgTokens && Object.keys(avgTokens).length > 0) {
      projectedUsd = estimateStoryCost(story.estimate, avgTokens, tokenRates.input, tokenRates.output);
    } else {
      projectedUsd = computeProjectedCost(story.estimate, HOURS, RATE);
    }

    costs[story.id] = {
      projectedUsd: projectedUsd,
      costUsd: aiAttribution[story.id] ? aiAttribution[story.id].costUsd : 0,
      inputTokens: aiAttribution[story.id] ? aiAttribution[story.id].inputTokens : 0,
      outputTokens: aiAttribution[story.id] ? aiAttribution[story.id].outputTokens : 0,
    };
  }
  costs._totals = aiAttribution._totals || {
    costUsd: 0,
    inputTokens: 0,
    outputTokens: 0,
  };
  costs._bugs = attributeBugCosts(bugs, costByBranch);

  const SEVERITY_SIZE = { Critical: 'L', High: 'M', Medium: 'S', Low: 'S' };
  for (const bug of bugs) {
    if (costs._bugs[bug.id]) {
      const size = SEVERITY_SIZE[bug.severity] || 'S';
      costs._bugs[bug.id].projectedUsd = computeProjectedCost(size, HOURS, RATE);
    }
  }

  const atRisk = detectAtRisk(stories, testCases, bugs);
  const risk = computeAllRisk(stories, bugs);
  const generatedAt = new Date().toISOString();
  const commitSha = getCommitSha();
  const buildNumber = getBuildNumber();
  const branch = getCurrentBranch();
  const app = getAppVersion();
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  } catch (err) {
    let msg = 'Failed to read package.json';
    if (err instanceof Error) msg += ': ' + err.message;
    throw new Error(msg, { cause: err });
  }

  // One entry per session (mixed-model sessions have several ledger rows).
  const sessionTimeline = buildSessionTimeline(costRows);
  // Group per-session cost by branch for sparklines (US-0105)
  const costHistory = buildCostHistory(costRows);
  // Delta spend: cost of most recent session vs previous (US-0105)
  const deltaSpend = computeDeltaSpend(sessionTimeline);

  // ENH-0005: cache-hit-ratio trend for the Costs tab tile.
  const cacheHit = computeCacheHitSeries(costRows);

  // ENH-0008: $/story-point trend from direct, non-estimated ledger cost.
  const costPerPoint = buildCostPerPoint({ stories, epics, costRows, config });

  const reportedCost = loadReported(path.join(ROOT, config.costs.reportedPath || DEFAULT_REPORTED_PATH));
  const modelCost = buildModelCost(costRows, config, new Date(), reportedCost);

  const data = {
    epics,
    stories,
    tasks,
    testCases,
    bugs,
    costs,
    atRisk,
    risk,
    coverage,
    recentActivity,
    lessons,
    generatedAt,
    commitSha,
    buildNumber,
    branch,
    sessionTimeline,
    costHistory,
    deltaSpend,
    cacheHit,
    costPerPoint,
    modelCost,
    projectName: config.project.name,
    tagline: config.project.tagline,
    version: pkg.version,
    appName: app.name,
    appVersion: app.version,
    githubUrl: config.project.githubUrl ?? '',
    agents: AGENTS_CONFIG.agents || {},
  };

  console.log('[generate-plan] Saving snapshot...');
  const snapshotData = {
    epics,
    stories,
    bugs,
    costs,
    coverage,
    lessons,
    testCases,
  };
  saveSnapshot(snapshotData, { root: ROOT, commit: commitSha });

  console.log('[generate-plan] Loading historical snapshots...');
  let snapshots = loadSnapshots({ root: ROOT });

  if (snapshots.length < 2) {
    console.log('[generate-plan] Less than 2 snapshots found, attempting historical backfill...');
    const backfillResult = backfillHistory({ root: ROOT, days: 30 });
    if (!backfillResult.skipped) {
      console.log('[generate-plan] Reloading snapshots after backfill...');
      snapshots = loadSnapshots({ root: ROOT });
    }
  }

  // BUG-0257: collapse near-in-time snapshots (default 30-min window) so trend
  // charts don't render dense bursts as flat segments + sudden jumps.
  const dedupedSnapshots = dedupeSnapshots(snapshots);
  if (dedupedSnapshots.length !== snapshots.length) {
    console.log(
      `[generate-plan] Snapshot dedup: ${snapshots.length} → ${dedupedSnapshots.length} (collapsed ${snapshots.length - dedupedSnapshots.length} near-in-time duplicates)`,
    );
  }
  const trends = extractTrends(dedupedSnapshots, config);

  console.log('[generate-plan] Computing budget metrics...');
  const budgetMetrics = computeBudgetMetrics(data, config, snapshots);
  const budgetCSV = generateBudgetCSV(data, budgetMetrics, snapshots);

  data.budget = budgetMetrics;
  data.completion = computeCompletion(data.stories, trends, config);
  data.trends = trends;
  if (data.trends) {
    data.trends.velocityByWeek = velocityByWeek(snapshots, config);
  }

  const outputDir = path.join(ROOT, config.docs.outputDir);
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const jsonPath = path.join(outputDir, 'plan-status.json');
  fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
  console.log(`[generate-plan] Written ${jsonPath}`);

  // GitHub Settings tab data
  data.githubConfig = config.github || null;
  data.githubTokenSet = !!process.env.GITHUB_TOKEN;
  data.memoryConfig = config.memory || { staleDays: 90, autoArchive: false };
  try {
    data.syncState = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/github-sync-state.json'), 'utf8'));
  } catch {
    data.syncState = null;
  }

  // GitHub status monitoring (read-only — fetches PR/CI/deployment state)
  if (config.github && config.github.enabled && process.env.GITHUB_TOKEN) {
    try {
      data.githubStatus = await fetchGitHubStatus(config.github, process.env.GITHUB_TOKEN);
      console.log(
        '[generate-plan] GitHub status fetched:',
        data.githubStatus ? `${data.githubStatus.prs.length} PRs` : 'null',
      );
    } catch (e) {
      console.warn('[generate-plan] GitHub status fetch failed:', e.message);
      data.githubStatus = null;
    }
  } else {
    data.githubStatus = null;
  }

  const html = renderHtml(data, { trends, budgetCSV });
  const htmlPath = path.join(outputDir, 'plan-status.html');
  fs.writeFileSync(htmlPath, html, 'utf8');
  console.log(`[generate-plan] Written ${htmlPath}`);
  console.log(
    `[generate-plan] Done. ${epics.length} epics, ${stories.length} stories, ${testCases.length} TCs, ${bugs.length} bugs, ${lessons.length} lessons.`,
  );

  // Phase B: emit SQLite index alongside HTML/JSON (best-effort, never blocks the build)
  // Skip when PV_DASHBOARD_VIA_REPO=0 — the flag-on path already ran indexAll above.
  if (process.env.PV_DASHBOARD_VIA_REPO === '0') {
    try {
      const { Repository } = require('./lib/repository');
      const { indexAll } = require('./lib/repository/indexers');
      const repo = Repository.getInstance({ root: ROOT });
      const result = indexAll({ index: repo.index, markdown: repo.markdown, warningsChannel: repo.warningsChannel });
      console.log('[generate-plan] index emitted:', result.counts);
    } catch (e) {
      console.warn('[generate-plan] index emit skipped (non-fatal):', e.message);
    }
  }

  if (config.github && config.github.enabled) {
    try {
      require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'sync-github.js')], {
        env: process.env,
        stdio: 'inherit',
      });
    } catch (e) {
      console.warn('[generate-plan] GitHub sync failed (non-fatal):', e.message);
    }
  }
}

function watch(config) {
  const watchFiles = [
    config.docs.releasePlan,
    config.docs.testCases,
    config.docs.bugs,
    config.docs.costLog,
    config.docs.lessons,
    config.progress.path,
  ].map((f) => path.join(ROOT, f));

  console.log('[generate-plan] Watching for changes...');
  let debounce = null;
  for (const file of watchFiles) {
    if (!fs.existsSync(file)) continue;
    fs.watch(file, () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        console.log(`[generate-plan] Change detected, regenerating...`);
        try {
          main();
        } catch (e) {
          console.error('[generate-plan] Error:', e.message);
        }
      }, 1000);
    });
  }
}

module.exports = { loadConfig, computeCompletion };

if (require.main === module) {
  main()
    .then(() => {
      if (process.argv.includes('--watch')) {
        watch(loadConfig());
      }
    })
    .catch((e) => {
      console.error('[generate-plan] Fatal:', e.message);
      console.error('[generate-plan] Stack:', e.stack);
      process.exit(1);
    });
}
