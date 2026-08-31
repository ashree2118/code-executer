import pino from "pino";

import { config } from "../config.js";

export const logger = pino({
  level: config.logLevel,
  base: {
    service: "code-executer",
  },
});

export function createLogger(bindings: Record<string, unknown>) {
  return logger.child(bindings);
}
