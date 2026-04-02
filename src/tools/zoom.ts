import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, easingScript } from "../helpers.js";

export function registerZoomTools(server: McpServer): void {
  server.tool(
    "zoom_to_area",
    "Animate a zoom into a specific rectangular area of a layer (e.g., zoom into a button on a UI screenshot)",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      x: z.number().describe("X coordinate of the zoom target area (top-left)"),
      y: z.number().describe("Y coordinate of the zoom target area (top-left)"),
      width: z.number().describe("Width of the zoom target area"),
      height: z.number().describe("Height of the zoom target area"),
      startTime: z.number().describe("Start time in seconds"),
      duration: z.number().default(0.5).describe("Duration of the zoom animation in seconds"),
      easing: z.enum(["linear", "ease_in", "ease_out", "ease_in_out"]).default("ease_in_out").describe("Easing type"),
    },
    async ({ compName, layerIndex, x, y, width, height, startTime, duration, easing }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}

    var scaleProp = layer.property("Transform").property("Scale");
    var posProp = layer.property("Transform").property("Position");

    // Calculate zoom scale: how much to scale up so the target area fills the comp
    var scaleX = comp.width / ${width} * 100;
    var scaleY = comp.height / ${height} * 100;
    var zoomScale = Math.min(scaleX, scaleY);

    // Calculate the position offset to center the target area
    // Target center in layer coordinates
    var targetCenterX = ${x} + ${width} / 2;
    var targetCenterY = ${y} + ${height} / 2;

    // Current position (before zoom)
    var startPos = posProp.value;
    var startScale = scaleProp.value;

    // After zooming, we need to offset position so target center is at comp center
    var endScale = [zoomScale, zoomScale];
    var scaleFactor = zoomScale / startScale[0];
    var endPosX = comp.width / 2 - (targetCenterX - startPos[0]) * scaleFactor;
    var endPosY = comp.height / 2 - (targetCenterY - startPos[1]) * scaleFactor;

    // Set keyframes for Scale
    scaleProp.setValueAtTime(${startTime}, startScale);
    scaleProp.setValueAtTime(${startTime} + ${duration}, endScale);

    // Set keyframes for Position
    posProp.setValueAtTime(${startTime}, startPos);
    posProp.setValueAtTime(${startTime} + ${duration}, [endPosX, endPosY]);

    // Apply easing
    var sK1 = scaleProp.nearestKeyIndex(${startTime});
    var sK2 = scaleProp.nearestKeyIndex(${startTime} + ${duration});
    ${easingScript("scaleProp", "sK1", easing)}
    ${easingScript("scaleProp", "sK2", easing)}

    var pK1 = posProp.nearestKeyIndex(${startTime});
    var pK2 = posProp.nearestKeyIndex(${startTime} + ${duration});
    ${easingScript("posProp", "pK1", easing)}
    ${easingScript("posProp", "pK2", easing)}

    var result = { layer: layer.name, zoomScale: zoomScale, targetCenter: [targetCenterX, targetCenterY] };
      `, "Zoom to Area");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
