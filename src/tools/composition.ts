import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, escapeString } from "../helpers.js";

export function registerCompositionTools(server: McpServer): void {
  server.tool(
    "create_composition",
    "Create a new After Effects composition",
    {
      name: z.string().describe("Composition name"),
      width: z.number().default(1920).describe("Width in pixels"),
      height: z.number().default(1080).describe("Height in pixels"),
      duration: z.number().default(10).describe("Duration in seconds"),
      frameRate: z.number().default(30).describe("Frame rate (fps)"),
    },
    async ({ name, width, height, duration, frameRate }) => {
      const script = wrapScript(`
    var comp = app.project.items.addComp("${escapeString(name)}", ${width}, ${height}, 1, ${duration}, ${frameRate});
    var result = { name: comp.name, width: comp.width, height: comp.height, duration: comp.duration, frameRate: comp.frameRate };
      `, "Create Composition");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "list_compositions",
    "List all compositions in the current After Effects project",
    {},
    async () => {
      const script = wrapScript(`
    var comps = [];
    for (var i = 1; i <= app.project.numItems; i++) {
      var item = app.project.item(i);
      if (item instanceof CompItem) {
        comps.push({ name: item.name, width: item.width, height: item.height, duration: item.duration, frameRate: item.frameRate, numLayers: item.numLayers });
      }
    }
    var result = comps;
      `);

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "get_composition_info",
    "Get detailed information about a specific composition",
    {
      name: z.string().describe("Composition name"),
    },
    async ({ name }) => {
      const script = wrapScript(`
    ${findCompScript(name)}
    var layers = [];
    for (var i = 1; i <= comp.numLayers; i++) {
      var l = comp.layer(i);
      layers.push({ index: i, name: l.name, type: l instanceof TextLayer ? "text" : l instanceof ShapeLayer ? "shape" : l instanceof AVLayer ? "av" : l instanceof CameraLayer ? "camera" : l instanceof LightLayer ? "light" : "unknown", enabled: l.enabled, inPoint: l.inPoint, outPoint: l.outPoint });
    }
    var result = { name: comp.name, width: comp.width, height: comp.height, duration: comp.duration, frameRate: comp.frameRate, numLayers: comp.numLayers, workAreaStart: comp.workAreaStart, workAreaDuration: comp.workAreaDuration, layers: layers };
      `, "Get Comp Info");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
