import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "../..");
const k6Script = path.join(serverRoot, "load-tests/k6/mixed-traffic.js");

const BASE_URL = process.env.LOAD_TEST_BASE_URL ?? "http://localhost:8080";
const DURATION_MS = Number(process.env.LOAD_TEST_DURATION_MS ?? 5 * 60 * 1000);

function runProcess(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: serverRoot,
      env: { ...process.env, ...env },
      stdio: "inherit",
      shell: process.platform === "win32",
    });

    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  console.log("Starting Week 8.2 k6 load test with runtime metrics collection");
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Duration: ${DURATION_MS / 1000}s, VUs: ${process.env.K6_VUS ?? 100}`);

  const metricsEnv = {
    LOAD_TEST_BASE_URL: BASE_URL,
    LOAD_TEST_DURATION_MS: String(DURATION_MS + 15_000),
    LOAD_TEST_METRICS_INTERVAL_MS: process.env.LOAD_TEST_METRICS_INTERVAL_MS ?? "5000",
  };

  const metricsPromise = runProcess(
    "npx",
    ["tsx", "src/load-tests/collect-metrics.ts"],
    metricsEnv
  );

  await new Promise((resolve) => setTimeout(resolve, 2000));

  const k6ExitCode = await runProcess(
    "k6",
    ["run", k6Script],
    {
      K6_BASE_URL: BASE_URL,
      K6_VUS: process.env.K6_VUS ?? "100",
      K6_DURATION: process.env.K6_DURATION ?? "5m",
      K6_SUBMIT_RATIO: process.env.K6_SUBMIT_RATIO ?? "0.4",
      K6_SLEEP_SECONDS: process.env.K6_SLEEP_SECONDS ?? "1",
    }
  );

  const metricsExitCode = await metricsPromise;

  if (k6ExitCode !== 0) {
    process.exitCode = k6ExitCode;
  } else if (metricsExitCode !== 0) {
    process.exitCode = metricsExitCode;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
