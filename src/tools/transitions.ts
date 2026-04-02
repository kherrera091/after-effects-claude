import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript } from "../helpers.js";

export function registerTransitionTools(server: McpServer): void {
  server.tool(
    "transition_between_screens",
    "Apply a transition animation between two screen layers (fade, zoom_in, zoom_out, slide, push, wipe)",
    {
      compName: z.string().describe("Composition name"),
      fromLayerIndex: z.number().describe("Outgoing layer index (1-based)"),
      toLayerIndex: z.number().describe("Incoming layer index (1-based)"),
      startTime: z.number().describe("Transition start time in seconds"),
      duration: z.number().default(0.5).describe("Transition duration in seconds"),
      type: z.enum([
        "fade", "zoom_in", "zoom_out",
        "slide_left", "slide_right", "slide_up", "slide_down",
        "push", "wipe_left", "wipe_right"
      ]).describe("Transition type"),
    },
    async ({ compName, fromLayerIndex, toLayerIndex, startTime, duration, type }) => {
      let transitionBody = "";

      switch (type) {
        case "fade":
          transitionBody = `
    // Crossfade
    var fromOp = fromLayer.property("Transform").property("Opacity");
    fromOp.setValueAtTime(startTime, 100);
    fromOp.setValueAtTime(endTime, 0);
    var toOp = toLayer.property("Transform").property("Opacity");
    toOp.setValueAtTime(startTime, 0);
    toOp.setValueAtTime(endTime, 100);`;
          break;

        case "zoom_in":
          transitionBody = `
    // Zoom in: fromLayer scales up and fades, toLayer fades in
    var fromScale = fromLayer.property("Transform").property("Scale");
    fromScale.setValueAtTime(startTime, fromScale.value);
    fromScale.setValueAtTime(endTime, [150, 150]);
    var fromOp = fromLayer.property("Transform").property("Opacity");
    fromOp.setValueAtTime(startTime, 100);
    fromOp.setValueAtTime(endTime, 0);
    var toOp = toLayer.property("Transform").property("Opacity");
    toOp.setValueAtTime(startTime, 0);
    toOp.setValueAtTime(startTime + dur * 0.3, 100);`;
          break;

        case "zoom_out":
          transitionBody = `
    // Zoom out: fromLayer shrinks and fades, toLayer fades in
    var fromScale = fromLayer.property("Transform").property("Scale");
    fromScale.setValueAtTime(startTime, fromScale.value);
    fromScale.setValueAtTime(endTime, [50, 50]);
    var fromOp = fromLayer.property("Transform").property("Opacity");
    fromOp.setValueAtTime(startTime, 100);
    fromOp.setValueAtTime(endTime, 0);
    var toOp = toLayer.property("Transform").property("Opacity");
    toOp.setValueAtTime(startTime, 0);
    toOp.setValueAtTime(startTime + dur * 0.3, 100);`;
          break;

        case "slide_left":
          transitionBody = `
    var fromPos = fromLayer.property("Transform").property("Position");
    fromPos.setValueAtTime(startTime, fromPos.value);
    fromPos.setValueAtTime(endTime, [fromPos.value[0] - comp.width, fromPos.value[1]]);
    var toPos = toLayer.property("Transform").property("Position");
    toPos.setValueAtTime(startTime, [toPos.value[0] + comp.width, toPos.value[1]]);
    toPos.setValueAtTime(endTime, toPos.value);`;
          break;

        case "slide_right":
          transitionBody = `
    var fromPos = fromLayer.property("Transform").property("Position");
    fromPos.setValueAtTime(startTime, fromPos.value);
    fromPos.setValueAtTime(endTime, [fromPos.value[0] + comp.width, fromPos.value[1]]);
    var toPos = toLayer.property("Transform").property("Position");
    toPos.setValueAtTime(startTime, [toPos.value[0] - comp.width, toPos.value[1]]);
    toPos.setValueAtTime(endTime, toPos.value);`;
          break;

        case "slide_up":
          transitionBody = `
    var fromPos = fromLayer.property("Transform").property("Position");
    fromPos.setValueAtTime(startTime, fromPos.value);
    fromPos.setValueAtTime(endTime, [fromPos.value[0], fromPos.value[1] - comp.height]);
    var toPos = toLayer.property("Transform").property("Position");
    toPos.setValueAtTime(startTime, [toPos.value[0], toPos.value[1] + comp.height]);
    toPos.setValueAtTime(endTime, toPos.value);`;
          break;

        case "slide_down":
          transitionBody = `
    var fromPos = fromLayer.property("Transform").property("Position");
    fromPos.setValueAtTime(startTime, fromPos.value);
    fromPos.setValueAtTime(endTime, [fromPos.value[0], fromPos.value[1] + comp.height]);
    var toPos = toLayer.property("Transform").property("Position");
    toPos.setValueAtTime(startTime, [toPos.value[0], toPos.value[1] - comp.height]);
    toPos.setValueAtTime(endTime, toPos.value);`;
          break;

        case "push":
          transitionBody = `
    // Push: both layers move together to the left
    var fromPos = fromLayer.property("Transform").property("Position");
    fromPos.setValueAtTime(startTime, fromPos.value);
    fromPos.setValueAtTime(endTime, [fromPos.value[0] - comp.width, fromPos.value[1]]);
    var toPos = toLayer.property("Transform").property("Position");
    toPos.setValueAtTime(startTime, [toPos.value[0] + comp.width, toPos.value[1]]);
    toPos.setValueAtTime(endTime, toPos.value);`;
          break;

        case "wipe_left":
        case "wipe_right":
          const wipeDir = type === "wipe_left" ? -1 : 1;
          transitionBody = `
    // Wipe using position offset with a mask
    var fromPos = fromLayer.property("Transform").property("Position");
    fromPos.setValueAtTime(startTime, fromPos.value);
    fromPos.setValueAtTime(endTime, [fromPos.value[0] + (${wipeDir} * comp.width), fromPos.value[1]]);
    var toOp = toLayer.property("Transform").property("Opacity");
    toOp.setValueAtTime(startTime, 0);
    toOp.setValueAtTime(startTime + dur * 0.1, 100);`;
          break;
      }

      const script = wrapScript(`
    ${findCompScript(compName)}
    if (${fromLayerIndex} < 1 || ${fromLayerIndex} > comp.numLayers) throw new Error("fromLayerIndex out of range");
    if (${toLayerIndex} < 1 || ${toLayerIndex} > comp.numLayers) throw new Error("toLayerIndex out of range");
    var fromLayer = comp.layer(${fromLayerIndex});
    var toLayer = comp.layer(${toLayerIndex});
    var startTime = ${startTime};
    var dur = ${duration};
    var endTime = startTime + dur;

    // Ensure toLayer is visible during transition
    if (toLayer.inPoint > startTime) toLayer.inPoint = startTime;

    ${transitionBody}

    var result = { type: "${type}", from: fromLayer.name, to: toLayer.name, startTime: startTime, endTime: endTime };
      `, "Screen Transition");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "fade_in_layer",
    "Fade in a layer (opacity 0 to 100)",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      startTime: z.number().describe("Start time in seconds"),
      duration: z.number().default(0.5).describe("Fade duration"),
    },
    async ({ compName, layerIndex, startTime, duration }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    if (${layerIndex} < 1 || ${layerIndex} > comp.numLayers) throw new Error("Layer index out of range");
    var layer = comp.layer(${layerIndex});
    var op = layer.property("Transform").property("Opacity");
    op.setValueAtTime(${startTime}, 0);
    op.setValueAtTime(${startTime} + ${duration}, 100);
    var result = { layer: layer.name, fadeIn: true, startTime: ${startTime}, endTime: ${startTime} + ${duration} };
      `, "Fade In");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "fade_out_layer",
    "Fade out a layer (opacity 100 to 0)",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      startTime: z.number().describe("Start time in seconds"),
      duration: z.number().default(0.5).describe("Fade duration"),
    },
    async ({ compName, layerIndex, startTime, duration }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    if (${layerIndex} < 1 || ${layerIndex} > comp.numLayers) throw new Error("Layer index out of range");
    var layer = comp.layer(${layerIndex});
    var op = layer.property("Transform").property("Opacity");
    op.setValueAtTime(${startTime}, 100);
    op.setValueAtTime(${startTime} + ${duration}, 0);
    var result = { layer: layer.name, fadeOut: true, startTime: ${startTime}, endTime: ${startTime} + ${duration} };
      `, "Fade Out");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
