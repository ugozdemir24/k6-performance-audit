import http from 'k6/http';
import { check, group, sleep, fail } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'https://test.k6.io';

const CONFIG = {
  maxResponseMs: Number(__ENV.MAX_RESPONSE_MS || 1000),
  minBodyLength: Number(__ENV.MIN_BODY_LENGTH || 20),
  enableDebug: (__ENV.DEBUG || 'false').toLowerCase() === 'true',
};

const pages = {
  home: {
    url: `${BASE_URL}/`,
    name: 'homepage',
    critical: true,
  },
  news: {
    url: `${BASE_URL}/news.php`,
    name: 'news',
    critical: true,
  },
  contacts: {
    url: `${BASE_URL}/contacts.php`,
    name: 'contacts',
    critical: false,
  },
};

export const options = {
  discardResponseBodies: false,
  maxRedirects: 3,

  scenarios: {
    baseline_load: {
      executor: 'ramping-vus',
      exec: 'baselineLoad',
      startVUs: 0,
      gracefulStop: '5s',
      stages: [
        { duration: '10s', target: 5 },
        { duration: '20s', target: 5 },
        { duration: '10s', target: 0 },
      ],
      tags: { scenario_type: 'baseline_load', workload: 'normal' },
    },

    spike_load: {
      executor: 'ramping-vus',
      exec: 'spikeLoad',
      startVUs: 0,
      gracefulStop: '5s',
      stages: [
        { duration: '5s', target: 5 },
        { duration: '5s', target: 25 },
        { duration: '10s', target: 25 },
        { duration: '5s', target: 0 },
      ],
      startTime: '45s',
      tags: { scenario_type: 'spike_load', workload: 'stress' },
    },

    soak_stability: {
      executor: 'constant-vus',
      exec: 'soakStability',
      vus: 10,
      duration: '40s',
      gracefulStop: '5s',
      startTime: '1m20s',
      tags: { scenario_type: 'soak_stability', workload: 'stability' },
    },

    burst_after_idle: {
      executor: 'ramping-vus',
      exec: 'burstAfterIdle',
      startVUs: 0,
      gracefulStop: '5s',
      stages: [
        { duration: '10s', target: 15 },
        { duration: '15s', target: 15 },
        { duration: '5s', target: 30 },
        { duration: '10s', target: 0 },
      ],
      startTime: '2m10s',
      tags: { scenario_type: 'burst_after_idle', workload: 'recovery' },
    },
  },

  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],

    business_success_rate: ['rate>0.99'],
    critical_page_success_rate: ['rate>0.995'],

    // This metric includes user think time, so it should not be as strict as raw HTTP latency.
    scenario_duration: ['p(95)<10000', 'p(99)<15000'],
    page_duration: ['p(95)<1000', 'p(99)<1800'],

    'http_req_duration{scenario_type:baseline_load}': ['p(95)<500', 'p(99)<900'],
    'http_req_duration{scenario_type:spike_load}': ['p(95)<800', 'p(99)<1500'],
    'http_req_duration{scenario_type:soak_stability}': ['p(95)<700', 'p(99)<1200'],
    'http_req_duration{scenario_type:burst_after_idle}': ['p(95)<900', 'p(99)<1600'],

    'http_req_duration{page:homepage}': ['p(95)<500'],
    'http_req_duration{page:news}': ['p(95)<700'],
    'http_req_duration{page:contacts}': ['p(95)<700'],
  },
};

const scenarioDuration = new Trend('scenario_duration', true);
const pageDuration = new Trend('page_duration', true);
const businessSuccessRate = new Rate('business_success_rate');
const criticalPageSuccessRate = new Rate('critical_page_success_rate');
const unexpectedStatusCount = new Counter('unexpected_status_count');

function randomThinkTime(baseSeconds, jitterRatio = 0.25) {
  const jitter = baseSeconds * jitterRatio;
  return Math.max(0.1, baseSeconds + (Math.random() * jitter * 2 - jitter));
}

function requestPage(page, requestName = page.name) {
  const response = http.get(page.url, {
    timeout: '10s',
    tags: {
      page: page.name,
      request_name: requestName,
      critical: String(page.critical),
    },
  });

  pageDuration.add(response.timings.duration, {
    page: page.name,
    request_name: requestName,
  });

  const passed = check(response, {
    [`${requestName} status is 200`]: (res) => res.status === 200,
    [`${requestName} body is meaningful`]: (res) =>
      Boolean(res.body) && res.body.length >= CONFIG.minBodyLength,
    [`${requestName} duration is acceptable`]: (res) =>
      res.timings.duration < CONFIG.maxResponseMs,
  });

  businessSuccessRate.add(passed, {
    page: page.name,
    request_name: requestName,
  });

  if (page.critical) {
    criticalPageSuccessRate.add(passed, {
      page: page.name,
      request_name: requestName,
    });
  }

  if (response.status !== 200) {
    unexpectedStatusCount.add(1, {
      page: page.name,
      status: String(response.status),
    });

    if (CONFIG.enableDebug) {
      console.error(
        `[${requestName}] status=${response.status}, url=${page.url}, duration=${response.timings.duration}ms`
      );
    }
  }

  return { response, passed };
}

function userJourney({ thinkTime = 1, repeatDetails = false } = {}) {
  const startTime = Date.now();

  group('01_open_homepage', () => {
    requestPage(pages.home);
  });

  sleep(randomThinkTime(thinkTime));

  group('02_browse_news_or_listing', () => {
    requestPage(pages.news);
  });

  sleep(randomThinkTime(thinkTime));

  group('03_open_contact_or_detail_page', () => {
    requestPage(pages.contacts);
  });

  if (repeatDetails) {
    sleep(randomThinkTime(0.3));

    group('04_repeat_detail_page_after_idle', () => {
      requestPage(pages.contacts, 'contacts_repeat');
    });
  }

  scenarioDuration.add(Date.now() - startTime);
}

export function setup() {
  const smoke = http.get(BASE_URL, {
    timeout: '10s',
    redirects: 3,
    tags: { page: 'preflight', request_name: 'preflight' },
  });

  if (smoke.status !== 200) {
    fail(`Preflight failed. BASE_URL=${BASE_URL}, status=${smoke.status}`);
  }

  return {
    baseUrl: BASE_URL,
    startedAt: new Date().toISOString(),
  };
}

export function baselineLoad() {
  userJourney({
    thinkTime: 1,
    repeatDetails: false,
  });
}

export function spikeLoad() {
  userJourney({
    thinkTime: 0.4,
    repeatDetails: false,
  });
}

export function soakStability() {
  userJourney({
    thinkTime: 1.5,
    repeatDetails: false,
  });
}

export function burstAfterIdle() {
  userJourney({
    thinkTime: 2,
    repeatDetails: true,
  });
}

export function handleSummary(data) {
  const dataReport = buildDataReport(data);
  const scenarioCsv = buildScenarioCsv(data);
  const pageCsv = buildPageCsv(data);
  const metricsJson = buildMetricsJson(data);
  const summary = buildExecutiveSummary(data);

  return {
    'summary.json': JSON.stringify(data, null, 2),
    'performance-summary.json': JSON.stringify(metricsJson, null, 2),
    'performance-data.md': dataReport,
    'scenario-metrics.csv': scenarioCsv,
    'page-metrics.csv': pageCsv,
    stdout: `
Performance test completed.

Base URL: ${summary.baseUrl}
Requests: ${summary.requests}
Failure rate: ${formatPercent(summary.failureRate)}
Business success rate: ${formatPercent(summary.businessSuccessRate)}
p95 duration: ${formatMs(summary.p95DurationMs)}
p99 duration: ${formatMs(summary.p99DurationMs)}

Data report: performance-data.md
Scenario CSV: scenario-metrics.csv
Page CSV: page-metrics.csv
`,
  };
}

function buildExecutiveSummary(data) {
  return {
    baseUrl: BASE_URL,
    requests: metricValue(data, 'http_reqs', 'count'),
    failureRate: metricValue(data, 'http_req_failed', 'rate'),
    businessSuccessRate: metricValue(data, 'business_success_rate', 'rate'),
    p95DurationMs: metricValue(data, 'http_req_duration', 'p(95)'),
    p99DurationMs: metricValue(data, 'http_req_duration', 'p(99)'),
  };
}

function buildDataReport(data) {
  const summary = buildExecutiveSummary(data);
  const generatedAt = new Date().toISOString();

  const globalRows = [
    ['Total requests', summary.requests, 'count'],
    ['HTTP failure rate', formatPercent(summary.failureRate), 'rate'],
    ['Business success rate', formatPercent(summary.businessSuccessRate), 'rate'],
    ['Critical page success rate', formatPercent(metricValue(data, 'critical_page_success_rate', 'rate')), 'rate'],
    ['HTTP avg', formatMs(metricValue(data, 'http_req_duration', 'avg')), 'ms'],
    ['HTTP min', formatMs(metricValue(data, 'http_req_duration', 'min')), 'ms'],
    ['HTTP med', formatMs(metricValue(data, 'http_req_duration', 'med')), 'ms'],
    ['HTTP p90', formatMs(metricValue(data, 'http_req_duration', 'p(90)')), 'ms'],
    ['HTTP p95', formatMs(summary.p95DurationMs), 'ms'],
    ['HTTP p99', formatMs(summary.p99DurationMs), 'ms'],
    ['HTTP max', formatMs(metricValue(data, 'http_req_duration', 'max')), 'ms'],
    ['Scenario avg', formatMs(metricValue(data, 'scenario_duration', 'avg')), 'ms'],
    ['Scenario p95', formatMs(metricValue(data, 'scenario_duration', 'p(95)')), 'ms'],
    ['Page avg', formatMs(metricValue(data, 'page_duration', 'avg')), 'ms'],
    ['Page p95', formatMs(metricValue(data, 'page_duration', 'p(95)')), 'ms'],
    ['Unexpected status count', metricValue(data, 'unexpected_status_count', 'count'), 'count'],
    ['Checks rate', formatPercent(metricValue(data, 'checks', 'rate')), 'rate'],
    ['Checks passed', metricValue(data, 'checks', 'passes'), 'count'],
    ['Checks failed', metricValue(data, 'checks', 'fails'), 'count'],
    ['Data received', metricValue(data, 'data_received', 'count'), 'bytes'],
    ['Data sent', metricValue(data, 'data_sent', 'count'), 'bytes'],
    ['Iterations', metricValue(data, 'iterations', 'count'), 'count'],
    ['VUs max', metricValue(data, 'vus_max', 'value'), 'count'],
  ];

  const scenarioRows = scenarioMetricRows(data);
  const pageRows = pageMetricRows(data);
  const thresholdRows = thresholdRowsFromData(data);

  return `# K6 Performance Data Report

## Run Metadata

- Target: ${BASE_URL}
- Generated at: ${generatedAt}
- Max response threshold: ${CONFIG.maxResponseMs} ms
- Minimum body length: ${CONFIG.minBodyLength} bytes

## Global Metrics

| Metric | Value | Unit |
| --- | ---: | --- |
${globalRows.map((row) => `| ${row[0]} | ${row[1] ?? 'n/a'} | ${row[2]} |`).join('\n')}

## Scenario Metrics

| Scenario | p95 | p99 | avg | min | med | max | SLO p95 | SLO p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${scenarioRows.join('\n')}

## Page Metrics

| Page | p95 | p99 | avg | min | med | max | SLO p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${pageRows.join('\n')}

## Threshold Results

| Metric | Threshold | Passed |
| --- | --- | ---: |
${thresholdRows.join('\n')}
`;
}

function scenarioMetricRows(data) {
  return [
    scenarioMetricRow(data, 'baseline_load', 500, 900),
    scenarioMetricRow(data, 'spike_load', 800, 1500),
    scenarioMetricRow(data, 'soak_stability', 700, 1200),
    scenarioMetricRow(data, 'burst_after_idle', 900, 1600),
  ];
}

function scenarioMetricRow(data, scenarioName, p95Slo, p99Slo) {
  const metricName = `http_req_duration{scenario_type:${scenarioName}}`;
  const p95 = metricValue(data, metricName, 'p(95)');
  const p99 = metricValue(data, metricName, 'p(99)');
  const avg = metricValue(data, metricName, 'avg');
  const min = metricValue(data, metricName, 'min');
  const med = metricValue(data, metricName, 'med');
  const max = metricValue(data, metricName, 'max');

  return `| ${scenarioName} | ${formatMs(p95)} | ${formatMs(p99)} | ${formatMs(avg)} | ${formatMs(min)} | ${formatMs(med)} | ${formatMs(max)} | ${p95Slo} ms | ${p99Slo} ms |`;
}

function pageMetricRows(data) {
  return [
    pageMetricRow(data, 'homepage', 500),
    pageMetricRow(data, 'news', 700),
    pageMetricRow(data, 'contacts', 700),
  ];
}

function pageMetricRow(data, pageName, p95Slo) {
  const metricName = `http_req_duration{page:${pageName}}`;
  const p95 = metricValue(data, metricName, 'p(95)');
  const p99 = metricValue(data, metricName, 'p(99)');
  const avg = metricValue(data, metricName, 'avg');
  const min = metricValue(data, metricName, 'min');
  const med = metricValue(data, metricName, 'med');
  const max = metricValue(data, metricName, 'max');

  return `| ${pageName} | ${formatMs(p95)} | ${formatMs(p99)} | ${formatMs(avg)} | ${formatMs(min)} | ${formatMs(med)} | ${formatMs(max)} | ${p95Slo} ms |`;
}

function thresholdRowsFromData(data) {
  const thresholds = [];

  Object.keys(data.metrics || {}).forEach((metricName) => {
    const metric = data.metrics[metricName];
    const metricThresholds = metric.thresholds || {};

    if (Array.isArray(metricThresholds)) {
      metricThresholds.forEach((threshold) => {
        thresholds.push(`| ${metricName} | ${threshold.threshold} | ${threshold.ok} |`);
      });
      return;
    }

    Object.keys(metricThresholds).forEach((thresholdName) => {
      thresholds.push(`| ${metricName} | ${thresholdName} | ${metricThresholds[thresholdName].ok} |`);
    });
  });

  return thresholds.length > 0 ? thresholds : ['| n/a | n/a | n/a |'];
}

function buildScenarioCsv(data) {
  const lines = ['scenario,p95_ms,p99_ms,avg_ms,min_ms,med_ms,max_ms,slo_p95_ms,slo_p99_ms'];
  [
    ['baseline_load', 500, 900],
    ['spike_load', 800, 1500],
    ['soak_stability', 700, 1200],
    ['burst_after_idle', 900, 1600],
  ].forEach(([scenarioName, p95Slo, p99Slo]) => {
    const metricName = `http_req_duration{scenario_type:${scenarioName}}`;
    lines.push([
      scenarioName,
      rawMetric(data, metricName, 'p(95)'),
      rawMetric(data, metricName, 'p(99)'),
      rawMetric(data, metricName, 'avg'),
      rawMetric(data, metricName, 'min'),
      rawMetric(data, metricName, 'med'),
      rawMetric(data, metricName, 'max'),
      p95Slo,
      p99Slo,
    ].join(','));
  });
  return `${lines.join('\n')}\n`;
}

function buildPageCsv(data) {
  const lines = ['page,p95_ms,p99_ms,avg_ms,min_ms,med_ms,max_ms,slo_p95_ms'];
  [
    ['homepage', 500],
    ['news', 700],
    ['contacts', 700],
  ].forEach(([pageName, p95Slo]) => {
    const metricName = `http_req_duration{page:${pageName}}`;
    lines.push([
      pageName,
      rawMetric(data, metricName, 'p(95)'),
      rawMetric(data, metricName, 'p(99)'),
      rawMetric(data, metricName, 'avg'),
      rawMetric(data, metricName, 'min'),
      rawMetric(data, metricName, 'med'),
      rawMetric(data, metricName, 'max'),
      p95Slo,
    ].join(','));
  });
  return `${lines.join('\n')}\n`;
}

function buildMetricsJson(data) {
  return {
    baseUrl: BASE_URL,
    generatedAt: new Date().toISOString(),
    global: buildExecutiveSummary(data),
    kpis: {
      http: metricValues(data, 'http_req_duration'),
      pageDuration: metricValues(data, 'page_duration'),
      scenarioDuration: metricValues(data, 'scenario_duration'),
      httpReqFailed: metricValues(data, 'http_req_failed'),
      checks: metricValues(data, 'checks'),
      businessSuccessRate: metricValues(data, 'business_success_rate'),
      criticalPageSuccessRate: metricValues(data, 'critical_page_success_rate'),
      unexpectedStatusCount: metricValues(data, 'unexpected_status_count'),
    },
    scenarios: {
      baseline_load: metricValues(data, 'http_req_duration{scenario_type:baseline_load}'),
      spike_load: metricValues(data, 'http_req_duration{scenario_type:spike_load}'),
      soak_stability: metricValues(data, 'http_req_duration{scenario_type:soak_stability}'),
      burst_after_idle: metricValues(data, 'http_req_duration{scenario_type:burst_after_idle}'),
    },
    pages: {
      homepage: metricValues(data, 'http_req_duration{page:homepage}'),
      news: metricValues(data, 'http_req_duration{page:news}'),
      contacts: metricValues(data, 'http_req_duration{page:contacts}'),
    },
  };
}

function metricValue(data, metricName, valueName) {
  const value = data.metrics?.[metricName]?.values?.[valueName];
  return typeof value === 'number' ? value : null;
}

function metricValues(data, metricName) {
  return data.metrics?.[metricName]?.values || null;
}

function rawMetric(data, metricName, valueName) {
  const value = metricValue(data, metricName, valueName);
  return typeof value === 'number' ? value : '';
}

function formatPercent(value) {
  if (typeof value !== 'number') return 'n/a';
  return `${(value * 100).toFixed(2)}%`;
}

function formatMs(value) {
  if (typeof value !== 'number') return 'n/a';
  return `${value.toFixed(2)} ms`;
}
