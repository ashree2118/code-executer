import Docker from "dockerode";
import type { RuntimeConfig } from "../language-config.js";
import { logger } from "../lib/logger.js";

export const docker = new Docker();

const STDIN_FILE = "/app/stdin.txt";

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function buildCommand(config: RuntimeConfig): string {
  const command = config.command.map(shellQuote).join(" ");
  return `${command} < ${STDIN_FILE}`;
}

/**
 * Demux Docker's multiplexed log buffer into separate stdout/stderr strings.
 * Each frame is: 1-byte stream type, 3 bytes unused, 4-byte big-endian size, then payload.
 * Stream type 1 = stdout, 2 = stderr.
 */
export function demuxDockerLogs(buffer: Buffer): { stdout: string; stderr: string } {
  const stdoutChunks: Buffer[] = [];
  const stderrChunks: Buffer[] = [];
  let offset = 0;

  while (offset + 8 <= buffer.length) {
    const streamType = buffer.readUInt8(offset);
    const size = buffer.readUInt32BE(offset + 4);
    offset += 8;

    if (offset + size > buffer.length) {
      break;
    }

    const chunk = buffer.subarray(offset, offset + size);
    offset += size;

    if (streamType === 1) {
      stdoutChunks.push(chunk);
    } else if (streamType === 2) {
      stderrChunks.push(chunk);
    }
  }

  return {
    stdout: Buffer.concat(stdoutChunks).toString("utf8"),
    stderr: Buffer.concat(stderrChunks).toString("utf8"),
  };
}

export async function createContainer({
  config,
  tempDir,
}: {
  config: RuntimeConfig;
  tempDir: string;
}): Promise<Docker.Container> {
  return docker.createContainer({
    Image: config.image,
    // Override image ENTRYPOINT so stdin can be supplied via file redirection
    // (batch execution — no attach/streaming).
    Entrypoint: ["/bin/sh", "-c"],
    Cmd: [buildCommand(config)],
    WorkingDir: "/app",
    User: "runner",
    HostConfig: {
      Binds: [`${tempDir}:/app`],
      Memory: 128 * 1024 * 1024,
      NanoCpus: 500000000,
      NetworkMode: "none",
      ReadonlyRootfs: true,
      // Keep container after exit so logs can be collected deterministically.
      AutoRemove: false,
    },
  });
}

export async function startContainer(container: Docker.Container): Promise<void> {
  await container.start();
}

export async function waitForContainer(container: Docker.Container): Promise<number> {
  const result = await container.wait();
  return result.StatusCode ?? 0;
}

/**
 * Collect the complete stdout/stderr captured by Docker after the container has exited.
 */
export async function getContainerLogs(
  container: Docker.Container
): Promise<{ stdout: string; stderr: string }> {
  const buffer = await container.logs({
    stdout: true,
    stderr: true,
    follow: false,
  });

  return demuxDockerLogs(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
}

export async function killContainer(container: Docker.Container | null): Promise<void> {
  if (!container) {
    return;
  }

  try {
    await container.kill();
  } catch (error) {
    logger.warn(
      {
        err: error instanceof Error ? error : undefined,
        containerId: container.id,
      },
      "failed to kill container"
    );
  }
}

export async function removeContainer(container: Docker.Container | null): Promise<void> {
  if (!container) {
    return;
  }

  try {
    await container.remove({ force: true });
  } catch (error) {
    logger.warn(
      {
        err: error instanceof Error ? error : undefined,
        containerId: container.id,
      },
      "failed to remove container"
    );
  }
}
