import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, resolvePropertyScript, toExtendScriptValue } from "../helpers.js";

export function registerKeyframeTools(server: McpServer): void {
  server.tool(
    "add_keyframe",
    "Add a keyframe to a layer property at a specific time",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      property: z.string().describe("Dot-separated property path (e.g. 'Transform.Opacity', 'Transform.Position')"),
      time: z.number().describe("Time in seconds"),
      value: z.union([z.number(), z.array(z.number())]).describe("Keyframe value"),
    },
    async ({ compName, layerIndex, property, time, value }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    ${resolvePropertyScript(property)}
    prop.setValueAtTime(${time}, ${toExtendScriptValue(value)});
    var kIdx = prop.nearestKeyIndex(${time});
    var result = { layer: layer.name, property: "${property}", time: ${time}, keyframeIndex: kIdx };
      `, "Add Keyframe");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "remove_keyframes",
    "Remove all keyframes from a layer property",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      property: z.string().describe("Dot-separated property path"),
    },
    async ({ compName, layerIndex, property }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    ${resolvePropertyScript(property)}
    var count = prop.numKeys;
    for (var k = count; k >= 1; k--) {
      prop.removeKey(k);
    }
    var result = { layer: layer.name, property: "${property}", removedCount: count };
      `, "Remove Keyframes");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "list_keyframes",
    "List all keyframes on a layer property",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      property: z.string().describe("Dot-separated property path"),
    },
    async ({ compName, layerIndex, property }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    ${resolvePropertyScript(property)}
    var keyframes = [];
    for (var k = 1; k <= prop.numKeys; k++) {
      keyframes.push({ index: k, time: prop.keyTime(k), value: prop.keyValue(k) });
    }
    var result = { layer: layer.name, property: "${property}", keyframes: keyframes };
      `);

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
