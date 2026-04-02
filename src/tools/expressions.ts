import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, resolvePropertyScript, escapeString } from "../helpers.js";

export function registerExpressionTools(server: McpServer): void {
  server.tool(
    "set_expression",
    "Set an expression on a layer property",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      property: z.string().describe("Dot-separated property path (e.g. 'Transform.Position')"),
      expression: z.string().describe("Expression code"),
    },
    async ({ compName, layerIndex, property, expression }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    ${resolvePropertyScript(property)}
    prop.expression = "${escapeString(expression)}";
    var result = { layer: layer.name, property: "${property}", expression: prop.expression };
      `, "Set Expression");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "remove_expression",
    "Remove an expression from a layer property",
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
    prop.expression = "";
    var result = { layer: layer.name, property: "${property}", expressionRemoved: true };
      `, "Remove Expression");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
