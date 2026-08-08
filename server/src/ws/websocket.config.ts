export const WS_HEARTBEAT_INTERVAL_MS = Number(
  process.env.WS_HEARTBEAT_INTERVAL_MS ?? 30_000
);

export const WS_RECONNECT_INITIAL_DELAY_MS = Number(
  process.env.WS_RECONNECT_INITIAL_DELAY_MS ?? 1_000
);

export const WS_RECONNECT_MAX_DELAY_MS = Number(
  process.env.WS_RECONNECT_MAX_DELAY_MS ?? 30_000
);

export const WS_RECONNECT_MAX_ATTEMPTS = Number(
  process.env.WS_RECONNECT_MAX_ATTEMPTS ?? 10
);

export const WS_RECONNECT_BACKOFF_MULTIPLIER = Number(
  process.env.WS_RECONNECT_BACKOFF_MULTIPLIER ?? 2
);
