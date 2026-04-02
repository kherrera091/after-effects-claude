import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";

export function registerScriptTools(server: McpServer): void {
  server.tool(
    "execute_script",
    "Execute raw ExtendScript code in After Effects. Use this for operations not covered by other tools. The script must be ES3-compatible (no let/const, arrow functions, or template literals). Return a result by assigning to a variable named 'result' or by returning from an IIFE.",
    {
      script: z.string().describe("ExtendScript code to execute in After Effects"),
      timeoutMs: z.number().default(30000).describe("Timeout in milliseconds"),
    },
    async ({ script, timeoutMs }) => {
      const res = await sendCommand(script, timeoutMs);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
