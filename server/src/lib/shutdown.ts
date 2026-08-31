import { config } from "../config.js";
import { logger } from "./logger.js";

let shuttingDown = false;

export function isShuttingDown(): boolean {
  return shuttingDown;
}

export function registerGracefulShutdown(
  service: string,
  shutdown: () => Promise<void>
): void {
  let shutdownPromise: Promise<void> | null = null;

  const run = (signal: NodeJS.Signals) => {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    shuttingDown = true;
    logger.info({ signal, service }, "graceful shutdown started");

    shutdownPromise = (async () => {
      try {
        await Promise.race([
          shutdown(),
          new Promise<never>((_, reject) => {
            setTimeout(() => {
              reject(
                new Error(
                  `graceful shutdown timed out after ${config.shutdownTimeoutMs}ms`
                )
              );
            }, config.shutdownTimeoutMs);
          }),
        ]);

        logger.info({ signal, service }, "graceful shutdown completed");
        process.exit(0);
      } catch (error) {
        logger.error(
          { err: error, signal, service },
          "graceful shutdown failed, forcing exit"
        );
        process.exit(1);
      }
    })();

    return shutdownPromise;
  };

  process.once("SIGTERM", () => void run("SIGTERM"));
  process.once("SIGINT", () => void run("SIGINT"));
}
