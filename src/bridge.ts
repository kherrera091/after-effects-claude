import { randomUUID } from "crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

const COMMANDS_DIR = join(homedir(), "Documents", "ae-mcp-commands");
const POLL_INTERVAL_MS = 200;
const DEFAULT_TIMEOUT_MS = 30_000;

export interface CommandResult {
  success: boolean;
  data?: unknown;
  error?: string;
}

function ensureCommandsDir(): void {
  if (!existsSync(COMMANDS_DIR)) {
    mkdirSync(COMMANDS_DIR, { recursive: true });
  }
}

export function getCommandsDir(): string {
  ensureCommandsDir();
  return COMMANDS_DIR;
}

export async function sendCommand(
  script: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<CommandResult> {
  ensureCommandsDir();

  const id = randomUUID();
  const commandFile = join(COMMANDS_DIR, `${id}.command.json`);
  const responseFile = join(COMMANDS_DIR, `${id}.response.json`);

  const command = { id, script };
  writeFileSync(commandFile, JSON.stringify(command, null, 2), "utf-8");

  const startTime = Date.now();

  return new Promise<CommandResult>((resolve, reject) => {
    const poll = setInterval(() => {
      if (existsSync(responseFile)) {
        clearInterval(poll);
        try {
          const raw = readFileSync(responseFile, "utf-8");
          const result: CommandResult = JSON.parse(raw);

          // Clean up
          try { unlinkSync(commandFile); } catch {}
          try { unlinkSync(responseFile); } catch {}

          resolve(result);
        } catch (e) {
          reject(new Error(`Failed to parse response: ${e}`));
        }
        return;
      }

      if (Date.now() - startTime > timeoutMs) {
        clearInterval(poll);
        // Clean up command file
        try { unlinkSync(commandFile); } catch {}
        reject(
          new Error(
            `Timed out after ${timeoutMs}ms waiting for After Effects response. ` +
            `Make sure AE is running and the Claude Bridge extension is active ` +
            `(Window > Extensions > AE Claude Bridge).`
          )
        );
      }
    }, POLL_INTERVAL_MS);
  });
}

export function cleanupOldCommands(): void {
  ensureCommandsDir();
  try {
    const files = readdirSync(COMMANDS_DIR);
    for (const file of files) {
      if (file.endsWith(".command.json") || file.endsWith(".response.json")) {
        try { unlinkSync(join(COMMANDS_DIR, file)); } catch {}
      }
    }
  } catch {}
}
