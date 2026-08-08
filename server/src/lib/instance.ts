import { randomUUID } from "node:crypto";

/**
 * Stable identifier for this API process.
 * Used for observability when multiple instances subscribe to the same
 * Redis Pub/Sub channel but only one owns a given WebSocket connection.
 */
export const instanceId =
  process.env.INSTANCE_ID ?? process.env.HOSTNAME ?? randomUUID();
