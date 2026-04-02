import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, toExtendScriptValue } from "../helpers.js";

export function registerTransformTools(server: McpServer): void {
  server.tool(
    "set_transform",
    "Set a transform property (position, scale, rotation, opacity, anchorPoint) on a layer",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      property: z.enum(["position", "scale", "rotation", "opacity", "anchorPoint"]).describe("Transform property"),
      value: z.union([z.number(), z.array(z.number())]).describe("Value to set (number or array)"),
    },
    async ({ compName, layerIndex, property, value }) => {
      const propMap: Record<string, string> = {
        position: "Position",
        scale: "Scale",
        rotation: "Rotation",
        opacity: "Opacity",
        anchorPoint: "Anchor Point",
      };
      const aeProp = propMap[property];

      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    var prop = layer.property("Transform").property("${aeProp}");
    prop.setValue(${toExtendScriptValue(value)});
    var result = { layer: layer.name, property: "${aeProp}", value: prop.value };
      `, "Set Transform");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
