import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

const BASE_URL = __ENV.K6_BASE_URL || "http://localhost:8080";
const SUBMIT_RATIO = Number(__ENV.K6_SUBMIT_RATIO || 0.4);
const STATUS_RATIO = 1 - SUBMIT_RATIO;

const submitDuration = new Trend("submit_duration_ms", true);
const statusDuration = new Trend("status_duration_ms", true);
const submitRequests = new Counter("submit_requests");
const statusRequests = new Counter("status_requests");
const failedRequests = new Counter("failed_requests");

export const options = {
  scenarios: {
    mixed_traffic: {
      executor: "constant-vus",
      vus: Number(__ENV.K6_VUS || 100),
      duration: __ENV.K6_DURATION || "5m",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.05"],
    http_req_duration: ["p(95)<5000"],
    submit_duration_ms: ["p(95)<3000"],
    status_duration_ms: ["p(95)<1000"],
  },
};

export function setup() {
  const health = http.get(`${BASE_URL}/api/metrics/runtime`);
  check(health, {
    "metrics endpoint reachable": (response) => response.status === 200,
  });
}

export default function () {
  if (Math.random() < SUBMIT_RATIO || submissionIds.length === 0) {
    submitNewSubmission(submissionIds);
  } else {
    pollSubmissionStatus(submissionIds);
  }

  sleep(Number(__ENV.K6_SLEEP_SECONDS || 1));
}

function submitNewSubmission(submissionIds) {
  const payload = JSON.stringify({
    language: "python",
    code: `print(${__VU}-${__ITER}-${Date.now()})`,
    stdin: "",
  });

  const response = http.post(`${BASE_URL}/api/submit`, payload, {
    headers: {
      "Content-Type": "application/json",
      "X-Correlation-Id": `k6-vu${__VU}-iter${__ITER}`,
    },
    tags: { endpoint: "submit" },
  });

  submitDuration.add(response.timings.duration);
  submitRequests.add(1);

  const ok = check(response, {
    "submit status is 200": (res) => res.status === 200,
    "submit returns submissionId": (res) => {
      try {
        const body = res.json();
        return typeof body.submissionId === "string" && body.submissionId.length > 0;
      } catch {
        return false;
      }
    },
  });

  if (!ok) {
    failedRequests.add(1);
    return;
  }

  const body = response.json();
  submissionIds.push(body.submissionId);

  if (submissionIds.length > 25) {
    submissionIds.shift();
  }
}

function pollSubmissionStatus(submissionIds) {
  const submissionId =
    submissionIds[Math.floor(Math.random() * submissionIds.length)];

  const response = http.get(`${BASE_URL}/api/submission/${submissionId}`, {
    headers: {
      "X-Correlation-Id": `k6-vu${__VU}-status-${__ITER}`,
    },
    tags: { endpoint: "status" },
  });

  statusDuration.add(response.timings.duration);
  statusRequests.add(1);

  const ok = check(response, {
    "status request succeeds": (res) => res.status === 200 || res.status === 404,
  });

  if (!ok) {
    failedRequests.add(1);
  }
}

// Per-VU submission cache for mixed status polling.
const submissionIds = [];

export function handleSummary(data) {
  const submitCount = data.metrics.submit_requests?.values.count ?? 0;
  const statusCount = data.metrics.status_requests?.values.count ?? 0;
  const durationSeconds = data.state.testRunDurationMs / 1000;
  const totalRequests = submitCount + statusCount;
  const summary = {
    totalRequests,
    throughputRps: totalRequests / durationSeconds,
    httpP95Ms: data.metrics.http_req_duration.values["p(95)"],
    submitP95Ms: data.metrics.submit_duration_ms?.values["p(95)"] ?? 0,
    statusP95Ms: data.metrics.status_duration_ms?.values["p(95)"] ?? 0,
    failedRate: data.metrics.http_req_failed.values.rate,
  };

  return {
    stdout: [
      "",
      "k6 mixed traffic summary",
      "========================",
      `Base URL: ${BASE_URL}`,
      `Virtual users: ${options.scenarios.mixed_traffic.vus}`,
      `Duration: ${options.scenarios.mixed_traffic.duration}`,
      `Submit/Status mix: ${Math.round(SUBMIT_RATIO * 100)}% / ${Math.round(STATUS_RATIO * 100)}%`,
      `Total requests: ${totalRequests}`,
      `Throughput: ${summary.throughputRps.toFixed(2)} req/s`,
      `Submit throughput: ${(submitCount / durationSeconds).toFixed(2)} req/s`,
      `Status throughput: ${(statusCount / durationSeconds).toFixed(2)} req/s`,
      `HTTP p95 latency: ${summary.httpP95Ms.toFixed(2)} ms`,
      `Submit p95 latency: ${summary.submitP95Ms.toFixed(2)} ms`,
      `Status p95 latency: ${summary.statusP95Ms.toFixed(2)} ms`,
      `Failed request rate: ${(summary.failedRate * 100).toFixed(2)}%`,
      "",
    ].join("\n"),
    "load-tests/results/k6-summary.json": JSON.stringify(summary, null, 2),
  };
}
