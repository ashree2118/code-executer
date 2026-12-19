import Docker from "dockerode";
import { pack } from "tar-stream";
import type { RuntimeConfig } from "../language-config.js";
import { logger } from "../lib/logger.js";

export const docker = new Docker();

const STDIN_FILE = "stdin.txt";

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function buildCommand(config: RuntimeConfig, stdin?: string): string {
  const command = config.command.map(shellQuote).join(" ");
  if (stdin && stdin.length > 0) {
    return `${command} < /app/${STDIN_FILE}`;
  }
  return command;
}

export function createExecutionArchive(
  config: RuntimeConfig,
  code: string,
  stdin = ""
): Promise<Buffer> {
  const files: Record<string, string> = {
    [config.filename]: code,
  };

  if (stdin.length > 0) {
    files[STDIN_FILE] = stdin;
  }

  return new Promise((resolve, reject) => {
    const archive = pack();
    const chunks: Buffer[] = [];

    archive.on("data", (chunk: unknown) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
    });
    archive.on("end", () => resolve(Buffer.concat(chunks)));
    archive.on("error", reject);

    for (const [name, content] of Object.entries(files)) {
      archive.entry({ name, size: Buffer.byteLength(content), mode: 0o644 }, content);
    }

    archive.finalize();
  });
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
  code,
  stdin = "",
}: {
  config: RuntimeConfig;
  code: string;
  stdin?: string;
}): Promise<Docker.Container> {
  const container = await docker.createContainer({
    Image: config.image,
    Entrypoint: ["/bin/sh", "-c"],
    Cmd: [buildCommand(config, stdin)],
    WorkingDir: "/app",
    User: "runner",
    HostConfig: {
      Memory: 128 * 1024 * 1024,
      // Same value as Memory disables swap, so the 128 MB cap is a hard cap.
      MemorySwap: 128 * 1024 * 1024,
      NanoCpus: 500000000,
      // Caps process/thread count so fork bombs can't exhaust host PIDs.
      // Generous enough for javac/JVM thread usage.
      PidsLimit: 128,
      NetworkMode: "none",
      CapDrop: ["ALL"],
      SecurityOpt: ["no-new-privileges"],
      AutoRemove: false,
    },
  });

  const archive = await createExecutionArchive(config, code, stdin);
  await container.putArchive(archive, { path: "/app" });

  return container;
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
