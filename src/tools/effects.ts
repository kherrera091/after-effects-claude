import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, escapeString, toExtendScriptValue } from "../helpers.js";

export function registerEffectTools(server: McpServer): void {
  server.tool(
    "apply_effect",
    "Apply an effect to a layer by match name (e.g. 'ADBE Gaussian Blur 2', 'ADBE Fill', 'ADBE Drop Shadow')",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      effectMatchName: z.string().describe("Effect match name (e.g. 'ADBE Gaussian Blur 2')"),
    },
    async ({ compName, layerIndex, effectMatchName }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    var fx = layer.Effects.addProperty("${escapeString(effectMatchName)}");
    var result = { layer: layer.name, effect: fx.name, matchName: fx.matchName, index: fx.propertyIndex };
      `, "Apply Effect");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "set_effect_property",
    "Set a property value on an effect",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      effectIndex: z.number().describe("Effect index (1-based)"),
      propertyName: z.string().describe("Property name within the effect"),
      value: z.any().describe("Value to set"),
    },
    async ({ compName, layerIndex, effectIndex, propertyName, value }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    var fx = layer.Effects.property(${effectIndex});
    if (!fx) throw new Error("Effect not found at index ${effectIndex}");
    var prop = fx.property("${escapeString(propertyName)}");
    if (!prop) throw new Error("Property not found: ${escapeString(propertyName)}");
    prop.setValue(${toExtendScriptValue(value)});
    var result = { effect: fx.name, property: "${escapeString(propertyName)}", value: prop.value };
      `, "Set Effect Property");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "remove_effect",
    "Remove an effect from a layer",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      effectIndex: z.number().describe("Effect index (1-based)"),
    },
    async ({ compName, layerIndex, effectIndex }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    var fx = layer.Effects.property(${effectIndex});
    if (!fx) throw new Error("Effect not found at index ${effectIndex}");
    var fxName = fx.name;
    fx.remove();
    var result = { removed: fxName };
      `, "Remove Effect");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "list_effects",
    "List all effects on a layer",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
    },
    async ({ compName, layerIndex }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    var effects = [];
    var fxGroup = layer.Effects;
    for (var i = 1; i <= fxGroup.numProperties; i++) {
      var fx = fxGroup.property(i);
      var props = [];
      for (var j = 1; j <= fx.numProperties; j++) {
        var p = fx.property(j);
        props.push({ name: p.name, matchName: p.matchName });
      }
      effects.push({ index: i, name: fx.name, matchName: fx.matchName, properties: props });
    }
    var result = effects;
      `);

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
