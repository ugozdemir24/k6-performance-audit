# K6 Performance Data Report

## Run Metadata

- Target: https://test.k6.io
- Generated at: 2026-06-04T23:10:34.036Z
- Max response threshold: 1000 ms
- Minimum body length: 20 bytes

## Global Metrics

| Metric | Value | Unit |
| --- | ---: | --- |
| Total requests | 3544 | count |
| HTTP failure rate | 0.00% | rate |
| Business success rate | 99.94% | rate |
| Critical page success rate | 99.91% | rate |
| HTTP avg | 125.03 ms | ms |
| HTTP min | 53.03 ms | ms |
| HTTP med | 161.34 ms | ms |
| HTTP p90 | 177.76 ms | ms |
| HTTP p95 | 218.66 ms | ms |
| HTTP p99 | n/a | ms |
| HTTP max | 1488.35 ms | ms |
| Scenario avg | 3008.59 ms | ms |
| Scenario p95 | 5741.80 ms | ms |
| Page avg | 178.26 ms | ms |
| Page p95 | 253.35 ms | ms |
| Unexpected status count | n/a | count |
| Checks rate | 99.98% | rate |
| Checks passed | 5312 | count |
| Checks failed | 1 | count |
| Data received | 4465812 | bytes |
| Data sent | 573558 | bytes |
| Iterations | 549 | count |
| VUs max | 30 | count |

## Scenario Metrics

| Scenario | p95 | p99 | avg | min | med | max | SLO p95 | SLO p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| baseline_load | 199.93 ms | n/a | 122.48 ms | 53.55 ms | 163.65 ms | 300.08 ms | 500 ms | 900 ms |
| spike_load | 252.19 ms | n/a | 131.10 ms | 53.03 ms | 162.55 ms | 1488.35 ms | 800 ms | 1500 ms |
| soak_stability | 194.63 ms | n/a | 120.97 ms | 53.54 ms | 162.94 ms | 314.58 ms | 700 ms | 1200 ms |
| burst_after_idle | 186.04 ms | n/a | 119.35 ms | 53.81 ms | 159.18 ms | 436.00 ms | 900 ms | 1600 ms |

## Page Metrics

| Page | p95 | p99 | avg | min | med | max | SLO p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| homepage | 223.99 ms | n/a | 126.43 ms | 53.03 ms | 161.95 ms | 1488.35 ms | 500 ms |
| news | 213.47 ms | n/a | 124.99 ms | 53.78 ms | 162.29 ms | 500.58 ms | 700 ms |
| contacts | 218.66 ms | n/a | 123.95 ms | 53.81 ms | 160.23 ms | 333.37 ms | 700 ms |

## Threshold Results

| Metric | Threshold | Passed |
| --- | --- | ---: |
| http_req_duration{scenario_type:baseline_load} | p(95)<500 | true |
| http_req_duration{scenario_type:baseline_load} | p(99)<900 | true |
| checks | rate>0.99 | true |
| http_req_duration{page:contacts} | p(95)<700 | true |
| http_req_duration{page:news} | p(95)<700 | true |
| http_req_failed | rate<0.01 | true |
| http_req_duration{scenario_type:burst_after_idle} | p(95)<900 | true |
| http_req_duration{scenario_type:burst_after_idle} | p(99)<1600 | true |
| critical_page_success_rate | rate>0.995 | true |
| scenario_duration | p(99)<15000 | true |
| scenario_duration | p(95)<10000 | true |
| http_req_duration{scenario_type:soak_stability} | p(95)<700 | true |
| http_req_duration{scenario_type:soak_stability} | p(99)<1200 | true |
| http_req_duration{page:homepage} | p(95)<500 | true |
| http_req_duration{scenario_type:spike_load} | p(95)<800 | true |
| http_req_duration{scenario_type:spike_load} | p(99)<1500 | true |
| page_duration | p(95)<1000 | true |
| page_duration | p(99)<1800 | true |
| business_success_rate | rate>0.99 | true |
