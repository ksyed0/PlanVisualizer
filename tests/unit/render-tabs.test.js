'use strict';
const {
  renderStakeholderTab,
  renderTrendsTab,
  renderStatusTab,
  renderHierarchyTab,
} = require('../../tools/lib/render-tabs');

// Minimal but complete data fixture for stakeholder tab tests
const mkData = (overrides = {}) => ({
  epics: [
    { id: 'EPIC-0001', title: 'Authentication', status: 'Done' },
    { id: 'EPIC-0002', title: 'Dashboard', status: 'In Progress' },
    { id: 'EPIC-0003', title: 'Retired Epic', status: 'Retired' },
  ],
  stories: [
    {
      id: 'US-0001',
      epicId: 'EPIC-0001',
      title: 'Login form',
      status: 'Done',
      acs: [{ id: 'AC-0001', text: 'User can log in with email', done: true }],
    },
    { id: 'US-0002', epicId: 'EPIC-0001', title: 'Session management', status: 'Done', acs: [] },
    {
      id: 'US-0003',
      epicId: 'EPIC-0002',
      title: 'Kanban board',
      status: 'In Progress',
      acs: [{ id: 'AC-0002', text: 'Board loads within 2s', done: false }],
    },
    { id: 'US-0004', epicId: 'EPIC-0002', title: 'Analytics view', status: 'Blocked', acs: [] },
    { id: 'US-0005', epicId: null, title: 'Ungrouped story', status: 'Planned', acs: [] },
    { id: 'US-0006', epicId: 'EPIC-0003', title: 'Retired story', status: 'Retired', acs: [] },
  ],
  bugs: [
    { id: 'BUG-0001', severity: 'Critical', status: 'Open', relatedStory: 'US-0003', epicId: 'EPIC-0002' },
    { id: 'BUG-0002', severity: 'Low', status: 'Open', relatedStory: 'US-0001', epicId: 'EPIC-0001' },
  ],
  costs: {
    'US-0001': { projectedUsd: 200, costUsd: 5.5 },
    'US-0002': { projectedUsd: 100, costUsd: 2.0 },
    'US-0003': { projectedUsd: 400, costUsd: 12.0 },
    _totals: { costUsd: 19.5 },
  },
  budget: {
    totalBudget: 1000,
    totalSpent: 19.5,
    totalProjected: 700,
    percentUsed: 2,
    burnRate: 0.065,
    daysRemaining: 150,
    hasBudget: true,
  },
  recentActivity: [{ date: '2026-04-01', summary: 'Setup', sessionNum: 1 }],
  ...overrides,
});

describe('renderStakeholderTab', () => {
  let html;
  beforeAll(() => {
    html = renderStakeholderTab(mkData());
  });

  // Test 1
  it('renders #tab-stakeholder container', () => {
    expect(html).toContain('id="tab-stakeholder"');
  });

  // Test 2 — hero section replaces summary bar; check hero card is rendered
  it('hero section — pv-hero card rendered instead of sh-summary-bar', () => {
    expect(html).toContain('pv-hero card');
    expect(html).not.toContain('sh-summary-bar');
  });

  // Test 3
  it('summary bar — budget tile shows Est. and AI spend in USD', () => {
    expect(html).toMatch(/Est\./);
    expect(html).toMatch(/AI spend/i);
    expect(html).toMatch(/USD/);
  });

  // Test 4 — decision widgets show top risks; critical bug and blocked story visible
  it('decision widgets — critical bug and blocked story appear in top risks', () => {
    // BUG-0001 Critical Open appears in pv-risk-list; US-0004 Blocked appears too
    expect(html).toContain('BUG-0001');
    expect(html).toMatch(/blocked/i);
  });

  // Test 5
  it('epic rows — one .epic-row per non-Retired epic', () => {
    const matches = html.match(/class="[^"]*epic-row[^"]*"/g) || [];
    // EPIC-0001 and EPIC-0002 (non-Retired). EPIC-0003 is Retired. Plus ungrouped = 3 total.
    // Actually ungrouped (US-0005) also gets a row. So 3 rows: EPIC-0001, EPIC-0002, No Epic.
    expect(matches.length).toBe(3);
  });

  // Test 6
  it('epic cost line — Est. and AI spend rendered when data.costs available', () => {
    // EPIC-0001 stories: US-0001 projected=$200, US-0002 projected=$100 => total $300
    // EPIC-0001 AI spend: US-0001 costUsd=5.50, US-0002 costUsd=2.00 => total $7.50
    expect(html).toMatch(/\$300/);
    expect(html).toMatch(/\$7\.50/);
  });

  // Test 7
  it('no cost elements when data.costs is null', () => {
    const noCostData = mkData({ costs: null });
    const noCostHtml = renderStakeholderTab(noCostData);
    expect(noCostHtml).toContain('id="tab-stakeholder"');
    expect(noCostHtml).not.toContain('epic-costs');
  });

  // Test 8
  it('plain language — In Progress renders as "Being Worked On"', () => {
    expect(html).toContain('Being Worked On');
    expect(html).not.toMatch(/chip[^"]*">[^<]*In Progress/);
  });

  // Test 9 — epic/story chips use plain language; "Needs Attention" appears in milestone section
  it('plain language — Blocked renders as "Needs Attention" in milestone chips', () => {
    expect(html).toContain('Needs Attention');
  });

  // Test 10
  it('story rows present inside expanded epic HTML structure', () => {
    expect(html).toContain('story-row');
    expect(html).toContain('US-0001');
    expect(html).toContain('US-0003');
  });

  // Test 11
  it('AC rows present inside story structure', () => {
    expect(html).toContain('AC-0001');
    expect(html).toContain('User can log in with email');
    expect(html).toContain('AC-0002');
  });

  // Test 12
  it('no technical fields — branch names and token counts absent', () => {
    expect(html).not.toMatch(/feature\/|bugfix\//);
    expect(html).not.toMatch(/inputTokens|outputTokens|token.count/i);
    expect(html).not.toMatch(/TC-\d{4}/);
    expect(html).not.toMatch(/LESSON-\d+/);
  });

  // Test 13
  it('export bar present with window.print() call', () => {
    expect(html).toContain('stakeholder-export-bar');
    expect(html).toContain('window.print()');
  });

  // Test 14
  it('retired epics produce no epic row', () => {
    expect(html).not.toContain('Retired Epic');
  });

  // Test 15
  it('"No Epic" group appears after all EPIC-* rows', () => {
    const epic1Pos = html.indexOf('EPIC-0001');
    const epic2Pos = html.indexOf('EPIC-0002');
    const ungroupedPos = html.indexOf('No Epic');
    expect(epic1Pos).toBeGreaterThan(-1);
    expect(epic2Pos).toBeGreaterThan(-1);
    expect(ungroupedPos).toBeGreaterThan(-1);
    expect(ungroupedPos).toBeGreaterThan(Math.max(epic1Pos, epic2Pos));
  });
});

function mkTrendsData(overrides = {}) {
  return {
    epics: [],
    stories: [],
    bugs: [],
    costs: {},
    budget: { hasBudget: false },
    recentActivity: [],
    coverage: { available: false },
    trends: {
      dates: ['2026-04-01T00:00:00Z', '2026-04-08T00:00:00Z'],
      doneCounts: [2, 4],
      totalStories: [5, 5],
      aiCosts: [1.0, 2.0],
      coverage: [80, 85],
      velocity: [5, 8],
      openBugs: [3, 2],
      atRisk: [1, 1],
      inputTokens: [1000, 2000],
      outputTokens: [500, 1000],
      avgRisk: [1.0, 0.8],
      velocityByWeek: {
        labels: ['2026-W14', '2026-W15'],
        points: [3, 5],
        rollingAvg: [3.0, 4.0],
      },
      ...(overrides.trends || {}),
    },
    ...overrides,
  };
}

describe('renderTrendsTab — US-0159 Weekly Velocity chart', () => {
  it('renders chart-velocity-weekly canvas in Trends tab', () => {
    const html = renderTrendsTab(mkTrendsData());
    expect(html).toContain('chart-velocity-weekly');
  });

  it('renders velWeeklyLabels, velWeeklyPoints, velWeeklyAvg JS vars', () => {
    const html = renderTrendsTab(mkTrendsData());
    expect(html).toContain('velWeeklyLabels');
    expect(html).toContain('velWeeklyPoints');
    expect(html).toContain('velWeeklyAvg');
  });

  it('renders empty-state placeholder when velocityByWeek has fewer than 2 labels', () => {
    const data = mkTrendsData({
      trends: { velocityByWeek: { labels: ['2026-W14'], points: [3], rollingAvg: [3] } },
    });
    const html = renderTrendsTab(data);
    expect(html).not.toContain('chart-velocity-weekly');
  });

  it('renders empty-state placeholder when velocityByWeek is absent', () => {
    const data = mkTrendsData({ trends: { velocityByWeek: null } });
    const html = renderTrendsTab(data);
    expect(html).not.toContain('chart-velocity-weekly');
  });

  it('uses pvChartColors.info and pvChartColors.warn — no hardcoded hex in chart JS', () => {
    const html = renderTrendsTab(mkTrendsData());
    const idx = html.indexOf('chart-velocity-weekly');
    const chartSection = idx >= 0 ? html.slice(idx, idx + 600) : '';
    expect(chartSection).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });
});

describe('renderTrendsTab — Burn Up chart', () => {
  it('uses line chart type with Completed and Total Scope datasets', () => {
    const html = renderTrendsTab(mkTrendsData());
    // Must be a line chart, not bar
    expect(html).toMatch(/chart-trends-velocity[\s\S]{0,300}type:'line'/);
    // Must have both dataset labels
    expect(html).toContain("label:'Completed'");
    expect(html).toContain("label:'Total Scope'");
  });
});

describe('renderStakeholderTab — epic dates', () => {
  function mkStakeholderData(epicOverrides = {}) {
    return {
      epics: [
        Object.assign(
          { id: 'EPIC-0001', title: 'Core', status: 'Done', startDate: '2026-03-05', doneDate: '2026-03-10' },
          epicOverrides,
        ),
        { id: 'EPIC-0002', title: 'Renderer', status: 'In Progress', startDate: '2026-03-11', doneDate: null },
        { id: 'EPIC-0003', title: 'No Dates', status: 'Planned', startDate: null, doneDate: null },
      ],
      stories: [],
      bugs: [],
      costs: null,
      budget: { hasBudget: false },
      recentActivity: [],
      coverage: { available: false },
      trends: null,
      risk: { byStory: new Map(), byEpic: new Map() },
    };
  }

  it('renders sh-epic-dates element for epic with both dates', () => {
    const html = renderStakeholderTab(mkStakeholderData());
    expect(html).toContain('sh-epic-dates');
  });

  it('contains formatted start date text', () => {
    const html = renderStakeholderTab(mkStakeholderData());
    expect(html).toContain('Mar 5, 2026');
  });

  it('contains formatted done date text', () => {
    const html = renderStakeholderTab(mkStakeholderData());
    expect(html).toContain('Mar 10, 2026');
  });

  it('shows "in progress" for epic with startDate but no doneDate', () => {
    const html = renderStakeholderTab(mkStakeholderData());
    expect(html).toContain('in progress');
  });

  it('omits date line for epics with no dates (only 2 date divs for 3 epics)', () => {
    const html = renderStakeholderTab(mkStakeholderData());
    const count = (html.match(/class="sh-epic-dates"/g) || []).length;
    expect(count).toBe(2);
  });
});

describe('renderStakeholderTab — hero section', () => {
  function mkFullData() {
    return {
      epics: [{ id: 'EPIC-0001', title: 'Core', status: 'Done', startDate: null, doneDate: null }],
      stories: [{ id: 'US-0001', epicId: 'EPIC-0001', title: 'T', status: 'Done', acs: [] }],
      bugs: [],
      costs: { _totals: { costUsd: 0, projectedUsd: 0 } },
      budget: {
        hasBudget: false,
        percentUsed: 0,
        totalBudget: 0,
        totalSpent: 0,
        totalProjected: 0,
        burnRate: 0,
        daysRemaining: null,
      },
      recentActivity: [],
      coverage: { available: false },
      trends: null,
      risk: { byStory: new Map(), byEpic: new Map() },
      sessionTimeline: [],
      atRisk: {},
      completion: null,
    };
  }

  it('renders pv-hero card in Stakeholder tab', () => {
    const html = renderStakeholderTab(mkFullData());
    expect(html).toContain('pv-hero card');
  });

  it('renders pv-widgets in Stakeholder tab', () => {
    const html = renderStakeholderTab(mkFullData());
    expect(html).toContain('pv-widgets');
  });

  it('does NOT render sh-summary-bar in Stakeholder tab', () => {
    const html = renderStakeholderTab(mkFullData());
    expect(html).not.toContain('sh-summary-bar');
  });

  it('export bar still renders', () => {
    const html = renderStakeholderTab(mkFullData());
    expect(html).toContain('stakeholder-export-bar');
  });

  it('renders Release Health eyebrow in Stakeholder tab', () => {
    const html = renderStakeholderTab(mkFullData());
    expect(html).toContain('Release Health');
  });

  it('renders sparkline viz row (pv-hero-vizrow) in Stakeholder tab', () => {
    const html = renderStakeholderTab(mkFullData());
    expect(html).toContain('pv-hero-vizrow');
  });

  it('renders h2 verdict in Stakeholder tab', () => {
    const html = renderStakeholderTab(mkFullData());
    expect(html).toMatch(/<h2[^>]*>(On track|At risk|Off track)<\/h2>/s);
  });

  it('does not count Rejected bugs as open in simplified hero', () => {
    const data = {
      epics: [{ id: 'EPIC-0001', title: 'Core', status: 'In Progress', startDate: null, doneDate: null }],
      stories: [{ id: 'US-0001', epicId: 'EPIC-0001', title: 'Auth', status: 'In Progress', acs: [] }],
      bugs: [{ id: 'BUG-X', title: 'Old', status: 'Rejected', severity: 'High', relatedStory: 'US-0001' }],
      costs: { _totals: { costUsd: 0, projectedUsd: 0 } },
      budget: {
        hasBudget: false,
        percentUsed: 0,
        totalBudget: 0,
        totalSpent: 0,
        totalProjected: 0,
        burnRate: 0,
        daysRemaining: null,
      },
      recentActivity: [],
      coverage: { available: false },
      trends: null,
      risk: { byStory: new Map(), byEpic: new Map() },
      sessionTimeline: [],
      atRisk: {},
      completion: null,
    };
    const html = renderStakeholderTab(data);
    expect(html).not.toMatch(/Off track/);
  });
});

describe('shEpicCompositeStatus — bug cross-reference via relatedStory', () => {
  it('marks epic Needs Attention when a High bug is linked via relatedStory', () => {
    const data = {
      epics: [{ id: 'EPIC-0001', title: 'Core', status: 'In Progress', startDate: null, doneDate: null }],
      stories: [{ id: 'US-0001', epicId: 'EPIC-0001', title: 'Auth', status: 'In Progress', acs: [] }],
      bugs: [{ id: 'BUG-0001', title: 'Critical failure', status: 'Open', severity: 'High', relatedStory: 'US-0001' }],
      costs: null,
      coverage: { available: false },
      trends: null,
      risk: { byStory: new Map(), byEpic: new Map() },
      recentActivity: [],
      sessionTimeline: [],
      atRisk: {},
      completion: null,
      budget: {
        hasBudget: false,
        percentUsed: 0,
        totalBudget: 0,
        totalSpent: 0,
        totalProjected: 0,
        burnRate: 0,
        daysRemaining: null,
      },
    };
    const html = renderStakeholderTab(data);
    expect(html).toContain('Needs Attention');
  });

  it('does NOT mark Needs Attention when bug is Fixed', () => {
    const data = {
      epics: [{ id: 'EPIC-0001', title: 'Core', status: 'In Progress', startDate: null, doneDate: null }],
      stories: [{ id: 'US-0001', epicId: 'EPIC-0001', title: 'Auth', status: 'In Progress', acs: [] }],
      bugs: [{ id: 'BUG-0001', title: 'Was critical', status: 'Fixed', severity: 'High', relatedStory: 'US-0001' }],
      costs: null,
      coverage: { available: false },
      trends: null,
      risk: { byStory: new Map(), byEpic: new Map() },
      recentActivity: [],
      sessionTimeline: [],
      atRisk: {},
      completion: null,
      budget: {
        hasBudget: false,
        percentUsed: 0,
        totalBudget: 0,
        totalSpent: 0,
        totalProjected: 0,
        burnRate: 0,
        daysRemaining: null,
      },
    };
    const html = renderStakeholderTab(data);
    expect(html).not.toContain('Needs Attention');
  });
});

// BUG-0223 regression tests for card-view epic group collapse
const { renderBugsTab } = require('../../tools/lib/render-tabs');

const mkBugsData = () => ({
  epics: [
    { id: 'EPIC-0001', title: 'Core', status: 'In Progress' },
    { id: 'EPIC-0002', title: 'UX', status: 'Planned' },
  ],
  stories: [
    { id: 'US-0001', epicId: 'EPIC-0001', title: 'Parser', status: 'Done', acs: [] },
    { id: 'US-0002', epicId: 'EPIC-0002', title: 'Nav', status: 'Planned', acs: [] },
  ],
  bugs: [
    { id: 'BUG-0001', title: 'Parser crash', severity: 'High', status: 'Open', relatedStory: 'US-0001', fixBranch: '' },
    { id: 'BUG-0002', title: 'Nav overflow', severity: 'Low', status: 'Open', relatedStory: 'US-0002', fixBranch: '' },
    {
      id: 'BUG-0003',
      title: 'Old bug',
      severity: 'Low',
      status: 'Fixed',
      relatedStory: 'US-0001',
      fixBranch: 'feature/fix',
    },
  ],
  costs: { _totals: { costUsd: 0 } },
  trends: null,
  lessons: [],
  snapshots: [],
  completion: null,
  coverage: null,
  risk: null,
});

describe('renderBugsTab — BUG-0223 regression', () => {
  let html;
  beforeAll(() => {
    html = renderBugsTab(mkBugsData());
  });

  test('BUG-0223: card-view epic group content is hidden by default', () => {
    expect(html).toMatch(/id="bugs-card-ep-EPIC-0001"[^>]*class="[^"]*hidden/);
  });

  test('BUG-0223: card-view epic group arrow shows ▶ not ▼', () => {
    expect(html).toContain('id="bugs-card-ep-EPIC-0001-arrow"');
    const arrowIdx = html.indexOf('id="bugs-card-ep-EPIC-0001-arrow"');
    const arrowSnippet = html.slice(arrowIdx, arrowIdx + 150);
    expect(arrowSnippet).toContain('▶');
    expect(arrowSnippet).not.toContain('▼');
  });
});

const mkStatusData = () => ({
  epics: [
    { id: 'EPIC-0001', title: 'Core', status: 'In Progress' },
    { id: 'EPIC-0002', title: 'UX', status: 'Planned' },
  ],
  stories: [
    { id: 'US-0001', epicId: 'EPIC-0001', title: 'Parser', status: 'Done', acs: [] },
    { id: 'US-0002', epicId: 'EPIC-0002', title: 'Nav', status: 'Planned', acs: [] },
  ],
  bugs: [
    {
      id: 'BUG-0001',
      title: 'Parser crash',
      severity: 'High',
      status: 'Open',
      relatedStory: 'US-0001',
      fixBranch: '',
    },
  ],
  costs: { _totals: { costUsd: 0 } },
  lessons: [],
  snapshots: [],
  completion: { likelyDate: '2026-05-28', rangeStart: '2026-05-21', rangeEnd: '2026-06-04', velocityWeeks: 4 },
  coverage: { overall: 93.0, available: true },
  trends: {
    dates: ['2026-04-01', '2026-04-08', '2026-04-15', '2026-04-22', '2026-04-29'],
    doneCounts: [2, 3, 4, 5, 6],
    totalStories: [10, 10, 10, 10, 10],
    coverage: [85, 88, 90, 92, 93],
    openBugs: [5, 4, 4, 3, 2],
    aiCosts: [10, 20, 35, 50, 65],
    velocity: [1, 2, 1, 2, 1],
    atRisk: [1, 1, 0, 0, 0],
  },
  risk: null,
  recentActivity: [],
});

describe('renderStatusTab — BUG-0184 palette regression', () => {
  let html;
  beforeAll(() => {
    html = renderStatusTab(mkStatusData());
  });

  test('BUG-0184: progress sparkline bars do not use var(--plan-accent)', () => {
    const colorMixes = html.match(/color-mix\(in oklab,[^)]+\)/g) || [];
    colorMixes.forEach((cm) => {
      expect(cm).not.toContain('plan-accent');
    });
  });

  test('BUG-0184: burn SVG stroke does not use var(--plan-accent)', () => {
    expect(html).not.toMatch(/stroke="var\(--plan-accent\)"/);
  });

  test('BUG-0184: burn SVG stop-color does not use var(--plan-accent)', () => {
    expect(html).not.toMatch(/stop-color="var\(--plan-accent\)"/);
  });

  test('BUG-0184: progress bars use oklch ok-green', () => {
    expect(html).toContain('oklch(66% 0.17 145)');
  });
});

describe('renderStatusTab — BUG-0183 hero prominence', () => {
  let html, htmlNoTrends;
  beforeAll(() => {
    html = renderStatusTab(mkStatusData());
    // sparse data: no trends, no completion forecast
    htmlNoTrends = renderStatusTab({ ...mkStatusData(), trends: null, completion: null });
  });

  test('BUG-0183: verdict uses 28px font-size', () => {
    expect(html).toContain('font-size:28px');
  });

  test('BUG-0183: "Release Health" eyebrow is present', () => {
    expect(html).toContain('Release Health');
  });

  test('BUG-0183: forecast banner appears before sparkline section', () => {
    const forecastIdx = html.indexOf('likely date');
    const sparklineIdx = html.indexOf('14 snapshots');
    expect(forecastIdx).toBeGreaterThan(-1);
    expect(sparklineIdx).toBeGreaterThan(-1);
    expect(forecastIdx).toBeLessThan(sparklineIdx);
  });

  test('BUG-0183: sparkline bar height uses 48 not 32', () => {
    // Bars are server-rendered — check computed pixel value, not formula string.
    // With doneCounts=[2,3,4,5,6] maxDone=6, tallest bar = Math.round(6/6*48)=48px.
    // Note: height:32px is also valid (Math.round(4/6*48)=32), so don't assert its absence.
    expect(html).toContain('height:48px');
  });

  test('BUG-0183: sparse-data fallback does not show "No history"', () => {
    expect(htmlNoTrends).not.toContain('No history');
    expect(htmlNoTrends).not.toContain('No data');
  });

  test('BUG-0183: forecast unavailable message shown when comp is null', () => {
    expect(htmlNoTrends).toContain('Forecast unavailable');
  });
});

describe('renderTrendsTab — US-0056 date-range filter', () => {
  const dates = [
    '2026-04-01T10:00:00Z',
    '2026-04-05T10:00:00Z',
    '2026-04-10T10:00:00Z',
    '2026-04-15T10:00:00Z',
    '2026-04-20T10:00:00Z',
  ];

  it('renders trends-date-from and trends-date-to inputs in filter bar', () => {
    const html = renderTrendsTab(makeData({ dates }));
    expect(html).toContain('id="trends-date-from"');
    expect(html).toContain('id="trends-date-to"');
  });

  it('date inputs are type="date"', () => {
    const html = renderTrendsTab(makeData({ dates }));
    const matches = html.match(/type="date"/g);
    expect(matches).toBeTruthy();
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });

  it('filter bar contains both preset buttons and date inputs', () => {
    const html = renderTrendsTab(makeData({ dates }));
    expect(html).toContain('trends-range-btn');
    expect(html).toContain('trends-date-from');
  });

  it('applyTrendsFilter JS function is emitted in the script block', () => {
    const html = renderTrendsTab(makeData({ dates }));
    expect(html).toContain('function applyTrendsFilter(');
  });

  it('setTrendsRange calls applyTrendsFilter in count mode', () => {
    const html = renderTrendsTab(makeData({ dates }));
    expect(html).toContain('applyTrendsFilter({');
    expect(html).toContain("mode:'count'");
  });

  it('date input oninput calls applyTrendsFilter in date mode', () => {
    const html = renderTrendsTab(makeData({ dates }));
    expect(html).toContain("mode:'date'");
  });

  it('chart-velocity-weekly is skipped in applyTrendsFilter', () => {
    const html = renderTrendsTab(makeData({ dates }));
    const fnStart = html.indexOf('function applyTrendsFilter(');
    const fnEnd = html.indexOf('\nfunction ', fnStart + 1);
    const fnBody = fnEnd > 0 ? html.slice(fnStart, fnEnd) : html.slice(fnStart);
    expect(fnBody).toContain('chart-velocity-weekly');
  });

  function makeData({ dates }) {
    const n = dates.length;
    return {
      trends: {
        dates,
        doneCounts: Array(n).fill(0),
        totalStories: Array(n).fill(0),
        aiCosts: Array(n).fill(0),
        coverage: Array(n).fill(0),
        velocity: Array(n).fill(0),
        openBugs: Array(n).fill(0),
        atRisk: Array(n).fill(0),
        inputTokens: Array(n).fill(0),
        outputTokens: Array(n).fill(0),
        avgRisk: Array(n).fill(0),
        velocityByWeek: {
          labels: ['2026-W14', '2026-W15'],
          points: [2, 3],
          rollingAvg: [2, 2.5],
        },
      },
    };
  }
});

describe('renderHierarchyTab — US-0169 risk UI', () => {
  function makeRiskData() {
    const byStory = new Map([
      ['US-0001', { score: 3.2, level: 'Critical' }],
      ['US-0002', { score: 1.5, level: 'Medium' }],
      ['US-0003', { score: 2.5, level: 'High' }],
    ]);
    const byEpic = new Map([
      ['EPIC-0001', { avgScore: 2.4, maxScore: 3.2, level: 'High', counts: {} }],
      ['EPIC-0002', { avgScore: 0.3, maxScore: 0.5, level: 'Low', counts: {} }],
    ]);
    return { byStory, byEpic };
  }

  function makeData() {
    return {
      epics: [
        { id: 'EPIC-0001', title: 'Alpha', status: 'In Progress', releaseTarget: 'R1', startDate: '', doneDate: '' },
        { id: 'EPIC-0002', title: 'Beta', status: 'In Progress', releaseTarget: 'R1', startDate: '', doneDate: '' },
      ],
      stories: [
        {
          id: 'US-0001',
          epicId: 'EPIC-0001',
          title: 'S1',
          status: 'In Progress',
          priority: 'P0',
          estimate: 'M',
          acs: [],
          description: '',
        },
        {
          id: 'US-0002',
          epicId: 'EPIC-0001',
          title: 'S2',
          status: 'Planned',
          priority: 'P1',
          estimate: 'S',
          acs: [],
          description: '',
        },
        {
          id: 'US-0003',
          epicId: 'EPIC-0002',
          title: 'S3',
          status: 'In Progress',
          priority: 'P0',
          estimate: 'L',
          acs: [],
          description: '',
        },
      ],
      testCases: [],
      atRisk: {},
      costs: {},
      risk: makeRiskData(),
      completion: null,
    };
  }

  it('AC-0601: story rows have data-risk-score attribute', () => {
    const html = renderHierarchyTab(makeData());
    expect(html).toContain('data-risk-score="3.2"');
    expect(html).toContain('data-risk-score="1.5"');
  });

  it('AC-0601: story rows have data-risk-level attribute', () => {
    const html = renderHierarchyTab(makeData());
    expect(html).toContain('data-risk-level="Critical"');
    expect(html).toContain('data-risk-level="Medium"');
  });

  it('AC-0601: sortHierarchyBy function exposed for global filter-bar sort dropdown', () => {
    const html = renderHierarchyTab(makeData());
    // BUG-0254: risk sort moved into the global filter-bar (fgrp-hier).
    // The Hierarchy tab keeps the implementation function and exposes it on window.
    expect(html).toContain('sortHierarchyBy');
    expect(html).toContain("case 'risk'");
  });

  it('AC-0603: epic block for EPIC-0001 shows risk badge with level and avgScore', () => {
    const html = renderHierarchyTab(makeData());
    expect(html).toContain('High');
    expect(html).toContain('2.4');
  });

  it('AC-0604: EPIC-0001 (avgScore 2.4) appears before EPIC-0002 (avgScore 0.3)', () => {
    const html = renderHierarchyTab(makeData());
    const pos1 = html.indexOf('EPIC-0001');
    const pos2 = html.indexOf('EPIC-0002');
    expect(pos1).toBeGreaterThan(-1);
    expect(pos2).toBeGreaterThan(-1);
    expect(pos1).toBeLessThan(pos2);
  });

  it('AC-0605: applyHierRiskFilter function exposed for global filter-bar risk-filter dropdown', () => {
    const html = renderHierarchyTab(makeData());
    // BUG-0254: risk filter moved into the global filter-bar (fgrp-hier).
    // The Hierarchy tab keeps the implementation function and exposes it on window.
    expect(html).toContain('applyHierRiskFilter');
  });

  it('AC-0605: epic blocks have data-epic-risk-level attribute', () => {
    const html = renderHierarchyTab(makeData());
    expect(html).toContain('data-epic-risk-level="High"');
    expect(html).toContain('data-epic-risk-level="Low"');
  });

  it('AC-0603: no risk badge for Done epics', () => {
    const data = makeData();
    data.epics[0].status = 'Done';
    const html = renderHierarchyTab(data);
    const ep1Start = html.indexOf('EPIC-0001');
    const ep2Start = html.indexOf('EPIC-0002');
    const ep1Section = html.slice(ep1Start, ep2Start > ep1Start ? ep2Start : html.length);
    expect(ep1Section).not.toContain('2.4');
  });

  it('AC-0601: story rows in column view have data-risk-score for client-side sort', () => {
    const html = renderHierarchyTab(makeData());
    // Each story row container should be targetable for sort — story rows need the attribute
    const matches = html.match(/data-risk-score="[^"]+"/g);
    expect(matches).toBeTruthy();
    expect(matches.length).toBeGreaterThanOrEqual(3); // 3 stories in makeData
  });

  it('AC-0601: sortHierarchyBy targets story rows within epic-stories containers', () => {
    const html = renderHierarchyTab(makeData());
    // JS function should reference epic-stories containers and .story-row
    expect(html).toContain('epic-stories-');
    expect(html).toContain('.story-row');
  });

  it('AC-0602: chart-trends-avg-risk has High threshold dataset with _isRefLine', () => {
    const trendsData = {
      dates: ['2026-04-01T00:00:00Z', '2026-04-02T00:00:00Z'],
      done: [0, 1],
      total: [2, 2],
      cost: [0, 0],
      coverage: [80, 85],
      velocity: [0, 1],
      bugs: [1, 0],
      atRisk: [0, 0],
      inputTokens: [0, 0],
      outputTokens: [0, 0],
      avgRisk: [1.5, 1.8],
    };
    const html = renderTrendsTab(trendsData);
    expect(html).toContain('High threshold');
    expect(html).toContain('_isRefLine:true');
  });
});

describe('US-0170: variable-length artefact IDs', () => {
  it('normalizeStoryRef handles 5-digit US IDs (US-10000)', () => {
    const { normalizeStoryRef } = require('../../tools/lib/render-utils');
    expect(normalizeStoryRef('US-10000')).toBe('US-10000');
    expect(normalizeStoryRef('US-10000 (some title)')).toBe('US-10000');
  });
});

describe('renderSettingsTab — US-0172', () => {
  const { renderSettingsTab } = require('../../tools/lib/render-tabs');

  const baseGithubConfig = {
    enabled: false,
    repo: 'owner/repo',
    syncBugs: true,
    syncStories: false,
    labelMap: { Critical: 'critical', High: 'high', Medium: 'medium', Low: 'low' },
    defaultLabels: ['planvisualizer'],
  };

  it('renders #tab-settings container', () => {
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: false, syncState: null });
    expect(html).toContain('id="tab-settings"');
  });

  it('renders GitHub Sync section heading', () => {
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: false, syncState: null });
    expect(html).toContain('GitHub Issues Sync');
  });

  it('renders repo field with current value', () => {
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: false, syncState: null });
    expect(html).toContain('owner/repo');
  });

  it('shows token NOT SET when githubTokenSet is false', () => {
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: false, syncState: null });
    expect(html).toContain('Not set');
  });

  it('shows token SET when githubTokenSet is true', () => {
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: true, syncState: null });
    expect(html).toContain('Set');
  });

  it('renders Copy config JSON button', () => {
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: false, syncState: null });
    expect(html).toContain('copyGithubConfig');
  });

  it('shows last sync summary when syncState provided', () => {
    const syncState = { lastSyncAt: '2026-05-03T14:32:00Z', summary: { created: 3, closed: 1 }, lastError: null };
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: true, syncState });
    expect(html).toContain('2026-05-03');
    expect(html).toContain('3');
  });

  it('shows warning badge when lastError is set', () => {
    const syncState = { lastSyncAt: '2026-05-03T14:32:00Z', summary: {}, lastError: 'API 401' };
    const html = renderSettingsTab({ githubConfig: baseGithubConfig, githubTokenSet: true, syncState });
    expect(html).toContain('API 401');
  });
});

describe('renderStatusTab GitHub surfaces', () => {
  const baseData = {
    epics: [{ id: 'EPIC-0001', title: 'Auth', status: 'In Progress' }],
    stories: [
      { id: 'US-0001', epicId: 'EPIC-0001', title: 'Login', status: 'Done', acs: [] },
      { id: 'US-0002', epicId: 'EPIC-0001', title: 'Session', status: 'In Progress', acs: [] },
    ],
    bugs: [],
    costs: { _totals: { costUsd: 0 } },
    coverage: { available: false },
    trends: null,
    completion: null,
    risk: null,
    githubStatus: {
      deployment: {
        environment: 'production',
        url: 'https://example.com',
        status: 'success',
        createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      },
      prs: [
        {
          storyId: 'US-0002',
          number: 994,
          url: 'https://github.com/owner/repo/pull/994',
          ciStatus: 'success',
          title: 'feat: test',
          reviewCount: 1,
          createdAt: new Date().toISOString(),
        },
        {
          storyId: 'US-0001',
          number: 41,
          url: 'https://github.com/owner/repo/pull/41',
          ciStatus: 'failure',
          title: 'fix: something',
          reviewCount: 0,
          createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        },
      ],
    },
  };

  it('renders deployment banner when githubStatus.deployment is present', () => {
    const html = renderStatusTab(baseData);
    expect(html).toContain('pv-gh-deploy-banner');
  });

  it('renders deployment env label in banner', () => {
    const html = renderStatusTab(baseData);
    expect(html).toContain('production');
  });

  it('renders deployment URL as link in banner', () => {
    const html = renderStatusTab(baseData);
    expect(html).toContain('https://example.com');
  });

  it('renders CI tile in the KPI grid when githubStatus is set', () => {
    const html = renderStatusTab(baseData);
    expect(html).toContain('CI Status');
  });

  it('renders open PRs details section', () => {
    const html = renderStatusTab(baseData);
    expect(html).toContain('pv-gh-pr-list');
  });

  it('open PRs list rendered when PRs present', () => {
    const html = renderStatusTab(baseData);
    expect(html).toContain('#994');
    expect(html).toContain('feat: test');
    expect(html).toContain('1</td>');
    // timeAgo of a just-created PR should be recent (contains "ago" or "just now" or "0m")
    expect(html).toMatch(/just now|0m ago|<1m/);
  });
});

describe('renderHierarchyTab GitHub badges', () => {
  const { renderHierarchyTab } = require('../../tools/lib/render-tabs');

  const baseData = () => ({
    projectName: 'Test',
    release: 'R1',
    stories: [
      {
        id: 'US-0001',
        status: 'In Progress',
        epicId: 'EPIC-0001',
        title: 'My story',
        acs: [],
        priority: 'P1',
        estimate: 'S',
      },
    ],
    epics: [{ id: 'EPIC-0001', title: 'Epic One', status: 'In Progress' }],
    bugs: [],
    testCases: [],
    lessons: [],
    coverage: { available: false },
    costs: { 'US-0001': { projectedUsd: 0 } },
    atRisk: { 'US-0001': { isAtRisk: false } },
    risk: { byStory: new Map(), byEpic: new Map() },
    githubStatus: null,
  });

  test('no badge when githubStatus is null', () => {
    const html = renderHierarchyTab(baseData());
    expect(html).not.toMatch(/#\d+&thinsp;→/);
  });

  test('renders CI badge and PR link for matched story', () => {
    const data = baseData();
    data.githubStatus = {
      prs: [
        {
          number: 994,
          ciStatus: 'success',
          storyId: 'US-0001',
          bugId: null,
          url: 'https://github.com/x/y/pull/994',
          title: 't',
          reviewCount: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      ciSummary: { total: 1, passing: 1, failing: 0, pending: 0 },
      fetchedAt: new Date().toISOString(),
    };
    const html = renderHierarchyTab(data);
    expect(html).toContain('#994');
    expect(html).toContain('chip ok');
  });

  test('no badge for unmatched story', () => {
    const data = baseData();
    data.githubStatus = {
      prs: [
        {
          number: 999,
          ciStatus: 'success',
          storyId: 'US-9999',
          bugId: null,
          url: 'u',
          title: 't',
          reviewCount: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      ciSummary: { total: 1, passing: 1, failing: 0, pending: 0 },
      fetchedAt: new Date().toISOString(),
    };
    const html = renderHierarchyTab(data);
    expect(html).not.toContain('#999');
  });
});

// ── ENH-0007 / US-0278: Costs tab cost-by-model table ───────────────────────
describe('renderCostByModelTable (US-0278)', () => {
  const { renderCostByModelTable } = require('../../tools/lib/render-tabs');
  const RATES = {
    'claude-sonnet-4-6': { input: 3, cacheRead: 0.3, output: 15, tokenizer: 'claude-4' },
    'claude-opus-4-7': { input: 15, cacheRead: 1.5, output: 75, tokenizer: 'claude-4' },
  };
  const basis = {
    baseline: 'claude-sonnet-4-6',
    mix: { input: 0.1, cacheRead: 0.7, output: 0.2 },
    rates: RATES,
    factors: { 'claude-4': 1, 'claude-5': 1.3 },
  };
  const noFlags = { unverified: false, fallback: false, unmeasured: false, approximate: false, legacy: false };
  const row = (o) => ({
    key: 'claude-opus-4-7',
    provider: 'anthropic',
    costUsd: 12.5,
    inputTokens: 1000,
    outputTokens: 2000,
    cacheReadTokens: 500,
    sessions: 2,
    cacheHitRatio: 0.333,
    tokenizer: 'claude-4',
    ...o,
    flags: { ...noFlags, ...(o && o.flags) },
  });

  describe('rate-currency caption (US-0295)', () => {
    const cap = (currency) => {
      const html = renderCostByModelTable([row()], basis, currency);
      const m = html.match(/<p id="rates-currency-caption"[^>]*>([\s\S]*?)<\/p>/);
      return m ? m[1] : null;
    };
    it('all unverified', () => {
      const t = cap({ oldestVerifiedAt: null, staleCount: 0, superseded: [] });
      expect(t).toContain('Rates not yet verified');
      expect(t).not.toContain('stale');
    });
    it('mixed dates shows the oldest, plus stale count', () => {
      const t = cap({ oldestVerifiedAt: '2026-10-01', staleCount: 2, superseded: [] });
      expect(t).toContain('Rates last verified 2026-10-01');
      expect(t).toContain('2 stale');
    });
    it('superseded list', () => {
      const t = cap({ oldestVerifiedAt: '2026-12-01', staleCount: 0, superseded: ['a', 'b'] });
      expect(t).toContain('shipped rates for a, b differ from your override');
    });
    it('no in-use models: no caption element', () => {
      expect(renderCostByModelTable([row()], basis, null)).not.toContain('rates-currency-caption');
      expect(renderCostByModelTable([row()], basis)).not.toContain('rates-currency-caption');
    });
    it('escapes hostile ids', () => {
      const html = renderCostByModelTable([row()], basis, {
        oldestVerifiedAt: null,
        staleCount: 0,
        superseded: ['<img onerror=x>'],
      });
      expect(html).not.toContain('<img onerror=x>');
      expect(html).toContain('&lt;img onerror=x&gt;');
    });
  });

  it('renders a drift badge with a tooltip only for a drifted row (AC-1119)', () => {
    const drift = { computedUsd: 1.5, reportedUsd: 1, drifted: true, sessions: 2, relDiff: 0.5 };
    const html = renderCostByModelTable([row({ drift })], basis);
    expect(html).toContain('data-flag="drift"');
    expect(html).toMatch(/title="[^"]*computed \$1\.50[^"]*reported \$1\.00/);
  });

  it('renders the drift badge on the harness table too, only when drifted', () => {
    const { renderCostByHarnessTable } = require('../../tools/lib/render-tabs');
    const hrow = (o) => ({
      key: 'pi',
      provider: 'openai',
      costUsd: 2,
      inputTokens: 1,
      outputTokens: 1,
      sessions: 1,
      flags: noFlags,
      ...o,
    });
    const drifted = { computedUsd: 2, reportedUsd: 1, drifted: true, sessions: 1, relDiff: 1 };
    const html = renderCostByHarnessTable([hrow({ drift: drifted })]);
    expect(html).toContain('data-flag="drift"');
    expect(renderCostByHarnessTable([hrow({ drift: { ...drifted, drifted: false } })])).not.toContain('drift');
    expect(renderCostByHarnessTable([hrow()])).not.toContain('drift');
  });

  it('renders no drift badge when within tolerance, absent, or for rows without reported values', () => {
    const ok = { computedUsd: 1, reportedUsd: 1, drifted: false, sessions: 1, relDiff: 0 };
    expect(renderCostByModelTable([row({ drift: ok })], basis)).not.toContain('data-flag="drift"');
    expect(renderCostByModelTable([row()], basis)).not.toContain('drift');
  });

  it('renders empty state when there are no rows', () => {
    expect(renderCostByModelTable([], basis)).toContain('No per-model cost data');
    expect(renderCostByModelTable(undefined, basis)).toContain('No per-model cost data');
  });

  it('renders columns, row values, caption and baseline name', () => {
    const html = renderCostByModelTable([row()], basis);
    for (const h of ['Model', 'Provider', 'Cost', 'Tokens (in / out)', 'Cache hit', 'Tokenizer', 'Multiplier']) {
      expect(html).toContain(h);
    }
    expect(html).toContain('claude-opus-4-7');
    expect(html).toContain('anthropic');
    expect(html).toContain('12.50');
    expect(html).toContain('33.3%');
    expect(html).toContain('claude-4');
    expect(html).toContain('weighted by your last-30-day token mix');
    expect(html).toContain('claude-sonnet-4-6');
    // opus vs sonnet, mix-weighted: 5x
    expect(html).toContain('5.00×');
  });

  it('shows an en dash multiplier for the baseline row and unknown-rate rows', () => {
    const html = renderCostByModelTable(
      [row({ key: 'claude-sonnet-4-6' }), row({ key: 'mystery-model', tokenizer: null })],
      basis,
    );
    expect(html).not.toContain('×</td>');
    expect((html.match(/data-col="multiplier">–</g) || []).length).toBe(2);
  });

  it('renders one badge per true flag', () => {
    const flags = { unverified: true, fallback: true, unmeasured: false, approximate: true, legacy: true };
    const html = renderCostByModelTable([row({ flags })], basis);
    for (const f of ['unverified', 'fallback', 'approximate', 'legacy']) {
      expect(html).toContain(`data-flag="${f}"`);
    }
    expect(html).not.toContain('data-flag="unmeasured"');
    expect((html.match(/data-flag=/g) || []).length).toBe(4);
  });

  it('shows "unmeasured" in place of cost and never $0.00', () => {
    const html = renderCostByModelTable(
      [row({ costUsd: 0, inputTokens: 0, outputTokens: 0, flags: { unmeasured: true } })],
      basis,
    );
    expect(html).toContain('data-flag="unmeasured"');
    expect(html).toContain('data-col="cost">unmeasured<');
    expect(html).not.toContain('0.00');
  });

  it('renders an all-legacy ledger as one legacy row with a dash multiplier', () => {
    const html = renderCostByModelTable(
      [row({ key: 'unknown (legacy)', provider: 'unknown', tokenizer: null, flags: { legacy: true } })],
      basis,
    );
    expect(html).toContain('unknown (legacy)');
    expect(html).toContain('data-flag="legacy"');
    expect(html).toContain('data-col="multiplier">–<');
  });

  it('escapes dynamic strings', () => {
    const html = renderCostByModelTable([row({ key: '<img src=x>', provider: '"><b>' })], {
      ...basis,
      baseline: '<script>',
    });
    expect(html).not.toContain('<img src=x>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('"><b>');
  });
});

describe('renderCostByModelTable — mixed/caption/harness (US-0278 fix)', () => {
  const { renderCostByModelTable, renderCostByHarnessTable } = require('../../tools/lib/render-tabs');
  const f = (o) => ({ unverified: false, fallback: false, unmeasured: false, approximate: false, legacy: false, ...o });
  const mk = (o) => ({
    key: 'm',
    provider: 'anthropic',
    costUsd: 4.2,
    inputTokens: 10,
    outputTokens: 20,
    sessions: 1,
    cacheHitRatio: null,
    tokenizer: null,
    ...o,
    flags: f(o && o.flags),
  });
  const basis = { baseline: 'b', mix: { input: 1, cacheRead: 0, output: 0 }, rates: {} };

  it('mixed measured + unmeasured shows the dollar figure and the badge', () => {
    const html = renderCostByModelTable([mk({ flags: { unmeasured: true } })], basis);
    expect(html).toContain('4.20');
    expect(html).toContain('data-flag="unmeasured"');
    expect(html).not.toContain('data-col="cost">unmeasured<');
  });

  it('caption states the default mix when mixSource is default, else last-30-day', () => {
    const d = renderCostByModelTable([mk()], { ...basis, mixSource: 'default' });
    expect(d).toContain('weighted by the default token mix (no usage in the last 30 days)');
    expect(d).not.toContain('last-30-day token mix');
    const l = renderCostByModelTable([mk()], { ...basis, mixSource: 'ledger' });
    expect(l).toContain('weighted by your last-30-day token mix');
  });

  it('harness table: columns, badges, unmeasured rule, escaping, empty omitted', () => {
    expect(renderCostByHarnessTable([])).toBe('');
    expect(renderCostByHarnessTable(undefined)).toBe('');
    const html = renderCostByHarnessTable([
      mk({ key: 'claude-code', sessions: 3, flags: { legacy: true } }),
      mk({ key: '<x>', costUsd: 0, inputTokens: 0, outputTokens: 0, flags: { unmeasured: true } }),
    ]);
    for (const h of ['Harness', 'Provider', 'Cost', 'Tokens (in / out)', 'Sessions']) expect(html).toContain(h);
    expect(html).toContain('claude-code');
    expect(html).toContain('data-flag="legacy"');
    expect(html).toContain('data-col="cost">unmeasured<');
    expect(html).not.toContain('<x>');
    expect(html).not.toContain('0.00');
  });

  it('renderCostsTab renders the harness table under the model table', () => {
    const { renderCostsTab } = require('../../tools/lib/render-tabs');
    const html = renderCostsTab({
      stories: [],
      bugs: [],
      epics: [],
      costs: { _totals: {}, _bugs: {} },
      costHistory: {},
      modelCost: { rollups: [mk()], byHarness: [mk({ key: 'claude-code' })], basis },
    });
    expect(html.indexOf('id="cost-by-model"')).toBeLessThan(html.indexOf('id="cost-by-harness"'));
  });
});

describe('renderCostsTab — US-0278 cost-by-model integration', () => {
  const { renderCostsTab } = require('../../tools/lib/render-tabs');
  const base = {
    stories: [],
    bugs: [],
    epics: [],
    costs: { _totals: { costUsd: 0, inputTokens: 0, outputTokens: 0 }, _bugs: {} },
    costHistory: {},
  };

  it('omits the table when data.modelCost is absent (existing output unchanged)', () => {
    const html = renderCostsTab(base);
    expect(html).not.toContain('cost-by-model');
    expect(html).toContain('Cache Hit %');
  });

  it('renders the table after the cache-hit tile when data.modelCost is present', () => {
    const modelCost = {
      rollups: [
        {
          key: 'unknown (legacy)',
          provider: 'unknown',
          costUsd: 1,
          inputTokens: 1,
          outputTokens: 1,
          cacheHitRatio: null,
          tokenizer: null,
          flags: { legacy: true },
        },
      ],
      basis: { baseline: 'claude-sonnet-4-6', mix: { input: 0.1, cacheRead: 0.7, output: 0.2 }, rates: {} },
    };
    const html = renderCostsTab({ ...base, modelCost });
    expect(html.indexOf('Cache Hit %')).toBeLessThan(html.indexOf('id="cost-by-model"'));
    expect(html).toContain('data-flag="legacy"');
    // Removing the section (from its opening tag up to the next top-level block) restores the old output.
    const start = html.indexOf('<div id="cost-by-model"');
    const end = html.indexOf('<div class="flex items-center justify-between mb-4 flex-shrink-0">');
    const stripped = html.slice(0, start) + html.slice(end);
    const squash = (h) => h.replace(/\s+/g, '');
    expect(squash(stripped)).toBe(squash(renderCostsTab(base)));
  });
});

describe('renderCostsTab — US-0291 cost-per-point section (TASK-0105)', () => {
  const { renderCostsTab, renderCostPerPointSection } = require('../../tools/lib/render-tabs');
  const { renderScripts } = require('../../tools/lib/render-scripts');
  const base = {
    stories: [],
    bugs: [],
    epics: [],
    costs: { _totals: { costUsd: 0, inputTokens: 0, outputTokens: 0 }, _bugs: {} },
    costHistory: {},
  };
  const zeroReasons = { 'no-donedate': 0, 'no-points': 0, 'no-branch': 0, 'shared-branch': 0, 'no-real-cost': 0 };
  const rich = {
    perStory: [],
    excluded: [],
    plottedWeeks: 2,
    weeks: [
      { week: '2026-W48', n: 4, median: 1.5, p25: 1.2, p75: 1.9, lowSample: false },
      { week: '2026-W49', n: 3, median: 2.5, p25: 2.0, p75: 3.0, lowSample: false },
      { week: '2026-W50', n: 1, median: 9.9, p25: 9.9, p75: 9.9, lowSample: true },
    ],
    epics: [
      { epicId: 'EPIC-1', title: 'A <b>', qualifying: 5, avgCostPerPoint: 1.0, trend: null },
      { epicId: 'EPIC-2', title: 'B', qualifying: 4, avgCostPerPoint: 1.5, trend: 'up' },
      { epicId: 'EPIC-3', title: 'C', qualifying: 4, avgCostPerPoint: 1.0, trend: 'down' },
      { epicId: 'EPIC-4', title: 'D', qualifying: 4, avgCostPerPoint: 1.02, trend: 'flat' },
      { epicId: 'EPIC-5', title: 'E', qualifying: 2, avgCostPerPoint: null, trend: null },
    ],
    totals: { done: 20, plotted: 8, excludedByReason: { ...zeroReasons, 'no-donedate': 12 } },
  };

  describe('emitted chart script (behavioural, stubbed Chart + DOM)', () => {
    const vm = require('vm');
    function run(html, theme) {
      const script = html.match(/<script>\s*var _cppData[\s\S]*?<\/script>/)[0].replace(/<\/?script>/g, '');
      const charts = [];
      const vars = {
        dark: { '--plan-accent': 'DARK-ACCENT', '--text-mute': 'DARK-MUTE', '--text-dim': 'DARK-TEXT' },
        light: { '--plan-accent': 'LIGHT-ACCENT', '--text-mute': 'LIGHT-MUTE', '--text-dim': 'LIGHT-TEXT' },
      };
      const state = { theme };
      class FakeChart {
        constructor(el, cfg) {
          this.el = el;
          this.data = cfg.data;
          this.options = cfg.options;
          this.updates = 0;
          charts.push(this);
        }
        update() {
          this.updates += 1;
        }
      }
      const ctx = {
        Chart: FakeChart,
        document: {
          getElementById: () => ({}),
          documentElement: { getAttribute: () => state.theme },
        },
        getComputedStyle: () => ({ getPropertyValue: (v) => vars[state.theme][v] || '' }),
      };
      vm.createContext(ctx);
      vm.runInContext(
        script + '\n;this.init = initCostPerPointChart; this.retheme = updateCostPerPointChartTheme;',
        ctx,
      );
      return { ctx, state, charts };
    }

    it('bridges the median across low-sample weeks but not the band', () => {
      const { ctx, charts } = run(renderCostsTab({ ...base, costPerPoint: rich }), 'light');
      ctx.init();
      const [, band, median, low] = charts[0].data.datasets;
      expect(median.spanGaps).toBe(true);
      expect(band.spanGaps).toBe(false);
      expect(low.showLine).toBe(false);
    });

    it('re-resolves colours and repaints when the theme changes', () => {
      const { ctx, state, charts } = run(renderCostsTab({ ...base, costPerPoint: rich }), 'light');
      ctx.init();
      const c = charts[0];
      expect(c.data.datasets[2].borderColor).toBe('LIGHT-ACCENT');
      state.theme = 'dark';
      ctx.retheme();
      expect(c.data.datasets[2].borderColor).toBe('DARK-ACCENT');
      expect(c.data.datasets[1].backgroundColor).toBe('DARK-ACCENT');
      expect(c.data.datasets[3].borderColor).toBe('DARK-MUTE');
      expect(c.options.scales.x.ticks.color).toBe('DARK-TEXT');
      expect(c.options.scales.y.title.color).toBe('DARK-TEXT');
      expect(c.options.scales.y.grid.color).toContain('0.07'); // dark grid
      expect(c.updates).toBe(1);
    });

    it('retheme before the chart exists is a no-op', () => {
      const { ctx } = run(renderCostsTab({ ...base, costPerPoint: rich }), 'light');
      expect(() => ctx.retheme()).not.toThrow();
    });
  });

  it('is omitted entirely without data.costPerPoint', () => {
    expect(renderCostsTab(base)).not.toContain('cost-per-point');
    expect(renderCostPerPointSection(undefined)).toBe('');
  });

  it('renders canvas, series and init script when >= 2 weeks plotted; band excluded for low-sample weeks', () => {
    const html = renderCostsTab({ ...base, costPerPoint: rich });
    expect(html).toContain('<canvas id="chart-cost-per-point">');
    expect(html).toContain('function initCostPerPointChart()');
    expect(html).toContain('"labels":["2026-W48","2026-W49","2026-W50"]');
    expect(html).toContain('"median":[1.5,2.5,null]');
    expect(html).toContain('"p25":[1.2,2,null]');
    expect(html).toContain('"p75":[1.9,3,null]');
    expect(html).toContain('"low":[null,null,9.9]');
    expect(html).not.toContain('the trend appears as more accumulate');
    expect(html).toContain('Plotted 8 of 20 Done stories');
    expect(html).toContain('no-donedate 12, no-points 0, no-branch 0, shared-branch 0, no-real-cost 0');
    expect(html).toContain("billed to the last row's branch");
    expect(html).toContain('cost dated after the completion week still counts toward the story');
  });

  it('renders epic table: dash below 3 stories, arrows, escaped titles', () => {
    const html = renderCostPerPointSection(rich);
    expect(html).toContain('A &lt;b&gt;');
    expect(html).not.toContain('A <b>');
    const row = (id) => html.match(new RegExp(`<tr data-epic="${id}">.*?</tr>`))[0];
    expect(row('EPIC-5')).toContain('>–<');
    expect(row('EPIC-2')).toContain('▲');
    expect(row('EPIC-3')).toContain('▼');
    expect(row('EPIC-4')).toContain('►');
    expect(row('EPIC-1')).toContain('$1.00');
    expect(row('EPIC-1')).not.toMatch(/[▲▼►]/);
  });

  it('thin-data: message with real numbers, no canvas, no script, caption present', () => {
    const thin = {
      ...rich,
      plottedWeeks: 1,
      epics: [],
      totals: {
        done: 238,
        plotted: 5,
        excludedByReason: { ...zeroReasons, 'no-donedate': 216, 'no-branch': 12, 'no-real-cost': 5 },
      },
    };
    const html = renderCostsTab({ ...base, costPerPoint: thin });
    expect(html).toContain(
      '5 of 238 Done stories have real attributed cost and a completion date; the trend appears as more accumulate.',
    );
    expect(html).not.toContain('<canvas id="chart-cost-per-point"');
    expect(html).not.toContain('initCostPerPointChart');
    expect(html).toContain('no-donedate 216, no-points 0, no-branch 12, shared-branch 0, no-real-cost 5');
  });

  it('zero-data and partial input render without throwing or NaN', () => {
    const html = renderCostPerPointSection({});
    expect(html).toContain('0 of 0 Done stories have real attributed cost');
    expect(html).not.toMatch(/NaN|undefined/);
    expect(() => renderCostPerPointSection({ weeks: null, epics: null, totals: null })).not.toThrow();
  });

  it('script-breaking text in week labels cannot close the script tag', () => {
    const evil = {
      ...rich,
      weeks: [{ week: '</script><x>', n: 4, median: 1, p25: 1, p75: 1, lowSample: false }, ...rich.weeks],
    };
    const html = renderCostPerPointSection(evil);
    expect(html).not.toContain('</script><x>');
    expect(html).toContain('\\u003c/script>');
  });

  it('switchTab initialises the chart when the costs tab opens', () => {
    const js = renderScripts({ epics: [], stories: [] });
    expect(js).toContain("name === 'costs' && typeof initCostPerPointChart === 'function'");
    expect(js).toContain("typeof updateCostPerPointChartTheme === 'function'"); // pvSetTheme repaints the chart
  });
});
