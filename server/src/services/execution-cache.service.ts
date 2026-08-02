import { config } from "../config.js";
import {
  findExecutionResultByHash,
  upsertExecutionResult,
} from "../repositories/execution-result.repository.js";
import type { ExecutionResultRecord } from "../types/execution-result.js";
import { cacheService, type CachedExecutionResult } from "./cache.service.js";

const RESULT_CACHE_TTL_SECONDS = 3600;

export type ResolvedExecutionResult = {
  result: CachedExecutionResult;
  source: "redis" | "database";
};

function recordToCachedResult(
  record: ExecutionResultRecord
): CachedExecutionResult {
  const cached: CachedExecutionResult = {
    stdout: record.stdout ?? "",
    stderr: record.stderr ?? "",
    exitCode: 0,
  };

  if (record.executionTime != null) {
    cached.executionTime = record.executionTime;
  }

  return cached;
}

function toCachedResult(result: {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTime: number;
}): CachedExecutionResult {
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
    executionTime: result.executionTime,
  };
}

/**
 * Resolve a cached execution result from Redis, then execution_results.
 * On a database hit, Redis is warmed when caching is enabled.
 */
export async function lookupExecutionResult(
  language: string,
  code: string,
  stdin = ""
): Promise<ResolvedExecutionResult | null> {
  const hash = cacheService.generateHash(language, code, stdin);
  const cacheKey = cacheService.generateKey(language, code, stdin);

  if (config.cacheEnabled) {
    console.log("5. Checking Redis cache");
    const cached = await cacheService.get<CachedExecutionResult>(cacheKey);
    console.log("6. Redis lookup finished");

    if (cached) {
      return { result: cached, source: "redis" };
    }
  }

  console.log("7. Checking execution_results");
  const stored = await findExecutionResultByHash(hash);
  console.log("8. execution_results lookup finished");

  if (!stored) {
    return null;
  }

  const result = recordToCachedResult(stored);

  if (config.cacheEnabled) {
    console.log("9. Populating Redis from execution_results");
    await cacheService.set(cacheKey, result, RESULT_CACHE_TTL_SECONDS);
  }

  return { result, source: "database" };
}

/**
 * Persist a successful execution to execution_results and Redis.
 */
export async function persistExecutionResult(params: {
  language: string;
  code: string;
  stdin?: string;
  stdout: string;
  stderr: string;
  verdict: string;
  executionTime: number;
  exitCode: number;
}): Promise<void> {
  const stdin = params.stdin ?? "";
  const hash = cacheService.generateHash(params.language, params.code, stdin);
  const cacheKey = cacheService.generateKey(params.language, params.code, stdin);
  const cachedResult = toCachedResult(params);

  console.log("10. Persisting execution result");
  await upsertExecutionResult({
    hash,
    language: params.language,
    code: params.code,
    stdout: params.stdout,
    stderr: params.stderr,
    verdict: params.verdict,
    executionTime: params.executionTime,
  });

  if (config.cacheEnabled) {
    console.log("11. Populating Redis");
    await cacheService.set(cacheKey, cachedResult, RESULT_CACHE_TTL_SECONDS);
  }
}
