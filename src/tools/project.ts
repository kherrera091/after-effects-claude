import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, escapeString } from "../helpers.js";

export function registerProjectTools(server: McpServer): void {
  server.tool(
    "save_project",
    "Save the current After Effects project",
    {
      path: z.string().optional().describe("Save path (optional, uses current path if omitted)"),
    },
    async ({ path }) => {
      const saveScript = path
        ? `app.project.save(new File("${escapeString(path)}"));`
        : `app.project.save();`;

      const script = wrapScript(`
    ${saveScript}
    var result = { saved: true, path: app.project.file ? app.project.file.fsName : "untitled" };
      `, "Save Project");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "get_project_info",
    "Get information about the current After Effects project",
    {},
    async () => {
      const script = wrapScript(`
    var items = [];
    for (var i = 1; i <= app.project.numItems; i++) {
      var item = app.project.item(i);
      var info = { index: i, name: item.name };
      if (item instanceof CompItem) info.type = "composition";
      else if (item instanceof FolderItem) info.type = "folder";
      else if (item instanceof FootageItem) info.type = "footage";
      else info.type = "unknown";
      items.push(info);
    }
    var result = { name: app.project.file ? app.project.file.name : "Untitled", path: app.project.file ? app.project.file.fsName : null, numItems: app.project.numItems, items: items };
      `);

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "import_file",
    "Import a file (image, video, audio) into the After Effects project",
    {
      filePath: z.string().describe("Absolute file path to import"),
    },
    async ({ filePath }) => {
      const script = wrapScript(`
    var importFile = new File("${escapeString(filePath)}");
    if (!importFile.exists) throw new Error("File not found: ${escapeString(filePath)}");
    var io = new ImportOptions(importFile);
    var item = app.project.importFile(io);
    var result = { name: item.name, type: item instanceof CompItem ? "composition" : "footage", width: item.width || null, height: item.height || null };
      `, "Import File");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
