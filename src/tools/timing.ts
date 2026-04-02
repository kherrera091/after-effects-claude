import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, resolvePropertyScript } from "../helpers.js";

export function registerTimingTools(server: McpServer): void {
  server.tool(
    "set_easing",
    "Set easing on a keyframe (linear, ease_in, ease_out, ease_in_out, or custom bezier)",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      property: z.string().describe("Dot-separated property path (e.g. 'Transform.Position')"),
      keyframeIndex: z.number().describe("Keyframe index (1-based)"),
      easingType: z.enum(["linear", "ease_in", "ease_out", "ease_in_out", "bezier"]).describe("Easing type"),
      params: z.object({
        inSpeed: z.number().default(0),
        inInfluence: z.number().default(33.33),
        outSpeed: z.number().default(0),
        outInfluence: z.number().default(33.33),
      }).optional().describe("Custom bezier params (only for 'bezier' type)"),
    },
    async ({ compName, layerIndex, property, keyframeIndex, easingType, params }) => {
      let easingBody = "";

      if (easingType === "bezier" && params) {
        easingBody = `
    var easeIn = new KeyframeEase(${params.inSpeed}, ${params.inInfluence});
    var easeOut = new KeyframeEase(${params.outSpeed}, ${params.outInfluence});`;
      } else {
        const presets: Record<string, [number, number, number, number]> = {
          linear: [0, 100, 0, 100],
          ease_in: [0, 33.33, 0, 100],
          ease_out: [0, 100, 0, 33.33],
          ease_in_out: [0, 33.33, 0, 33.33],
        };
        const [inSpd, inInf, outSpd, outInf] = presets[easingType] || presets.ease_in_out;
        easingBody = `
    var easeIn = new KeyframeEase(${inSpd}, ${inInf});
    var easeOut = new KeyframeEase(${outSpd}, ${outInf});`;
      }

      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    ${resolvePropertyScript(property)}
    if (${keyframeIndex} < 1 || ${keyframeIndex} > prop.numKeys) throw new Error("Keyframe index out of range");
    ${easingBody}
    // Apply easing - need array of KeyframeEase matching property dimensions
    var dim = prop.value instanceof Array ? prop.value.length : 1;
    var easeInArr = [];
    var easeOutArr = [];
    for (var d = 0; d < dim; d++) {
      easeInArr.push(new KeyframeEase(easeIn.speed, easeIn.influence));
      easeOutArr.push(new KeyframeEase(easeOut.speed, easeOut.influence));
    }
    prop.setTemporalEaseAtKey(${keyframeIndex}, easeInArr, easeOutArr);
    var result = { layer: layer.name, property: "${property}", keyframeIndex: ${keyframeIndex}, easing: "${easingType}" };
      `, "Set Easing");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "enable_time_remap",
    "Enable time remapping on a layer",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
    },
    async ({ compName, layerIndex }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    layer.timeRemapEnabled = true;
    var result = { layer: layer.name, timeRemapEnabled: true };
      `, "Enable Time Remap");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "set_time_remap_keyframe",
    "Set a time remap keyframe (at 'time' in the comp, show the layer's frame from 'mapToTime')",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      time: z.number().describe("Time in the composition (seconds)"),
      mapToTime: z.number().describe("Time in the source layer to display (seconds)"),
    },
    async ({ compName, layerIndex, time, mapToTime }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true;
    var tr = layer.property("Time Remap");
    tr.setValueAtTime(${time}, ${mapToTime});
    var result = { layer: layer.name, time: ${time}, mapToTime: ${mapToTime} };
      `, "Set Time Remap Keyframe");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "set_playback_speed",
    "Set the playback speed of a layer using time remapping (e.g., 0.5 = half speed, 2.0 = double speed)",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      speed: z.number().describe("Speed multiplier (0.5 = half, 2.0 = double)"),
      startTime: z.number().default(0).describe("Start time in the comp"),
    },
    async ({ compName, layerIndex, speed, startTime }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    if (!layer.timeRemapEnabled) layer.timeRemapEnabled = true;
    var tr = layer.property("Time Remap");

    // Remove existing keyframes
    for (var k = tr.numKeys; k >= 1; k--) tr.removeKey(k);

    // Set new speed keyframes
    var layerDuration = layer.source ? layer.source.duration : comp.duration;
    var remappedDuration = layerDuration / ${speed};

    tr.setValueAtTime(${startTime}, 0);
    tr.setValueAtTime(${startTime} + remappedDuration, layerDuration);

    // Adjust layer out point
    layer.outPoint = ${startTime} + remappedDuration;

    var result = { layer: layer.name, speed: ${speed}, newDuration: remappedDuration };
      `, "Set Playback Speed");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
