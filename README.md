k6-performance-audit
Project Overview
This repository contains a performance engineering study evaluating the reliability and scalability of the test.k6.io web infrastructure. This project serves as a personal practice for load testing, performance analysis, and reliability-oriented reporting.

Purpose and Scope
The objective is to evaluate how the system handles different traffic patterns. The scope of this study includes:

Scenario-based simulation: Testing the system under Baseline, Spike, Soak, and Burst load profiles.

Tail latency analysis: Monitoring p95/p99 values to detect performance outliers.

Bottleneck detection: Assessing infrastructure stability and request-handling efficiency under concurrency.

Project Structure and Workflow
This project relies on a clear separation between the execution script and the analytical output:

performance-test.js: The core k6 script used to execute the load scenarios against the target system.

output-analysis.txt (or performance-data.md): This file represents the core of the study. It contains the comprehensive analysis, detailed metric breakdowns, and engineering observations derived from the test results. All numerical data and performance conclusions are documented here.

How to Run
To execute the test on your local machine, use the following command in the project directory:

k6 run performance-test.js
