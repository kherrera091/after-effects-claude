import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, easingScript } from "../helpers.js";

export function registerScrollTools(server: McpServer): void {
  server.tool(
    "scroll_layer",
    "Animate scrolling through a tall/wide screenshot (e.g., scroll down a full-page UI capture)",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      direction: z.enum(["up", "down", "left", "right"]).default("up").describe("Scroll direction ('up' = content moves up, simulating scroll down)"),
      startTime: z.number().describe("Start time in seconds"),
      duration: z.number().describe("Duration of scroll animation in seconds"),
      scrollAmount: z.number().optional().describe("Pixels to scroll (defaults to layer height minus comp height)"),
      easing: z.enum(["linear", "ease_in", "ease_out", "ease_in_out"]).default("ease_in_out").describe("Easing type"),
    },
    async ({ compName, layerIndex, direction, startTime, duration, scrollAmount, easing }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}

    var posProp = layer.property("Transform").property("Position");
    var scaleProp = layer.property("Transform").property("Scale");
    var startPos = posProp.value;

    // Auto-fit layer width to comp width for vertical scrolls
    var layerW = layer.width;
    var layerH = layer.height;

    if ("${direction}" === "up" || "${direction}" === "down") {
      // Scale to fit comp width
      var fitScale = (comp.width / layerW) * 100;
      scaleProp.setValue([fitScale, fitScale]);
      var scaledH = layerH * (fitScale / 100);
      var scrollDist = ${scrollAmount !== undefined ? scrollAmount : "scaledH - comp.height"};

      // Position layer so top is at top of comp
      var topY = (scaledH / 2);
      posProp.setValue([comp.width / 2, topY]);

      if ("${direction}" === "up") {
        posProp.setValueAtTime(${startTime}, [comp.width / 2, topY]);
        posProp.setValueAtTime(${startTime} + ${duration}, [comp.width / 2, topY - scrollDist]);
      } else {
        posProp.setValueAtTime(${startTime}, [comp.width / 2, topY - scrollDist]);
        posProp.setValueAtTime(${startTime} + ${duration}, [comp.width / 2, topY]);
      }
    } else {
      // Horizontal scroll - scale to fit comp height
      var fitScale = (comp.height / layerH) * 100;
      scaleProp.setValue([fitScale, fitScale]);
      var scaledW = layerW * (fitScale / 100);
      var scrollDist = ${scrollAmount !== undefined ? scrollAmount : "scaledW - comp.width"};

      var leftX = (scaledW / 2);
      posProp.setValue([leftX, comp.height / 2]);

      if ("${direction}" === "left") {
        posProp.setValueAtTime(${startTime}, [leftX, comp.height / 2]);
        posProp.setValueAtTime(${startTime} + ${duration}, [leftX - scrollDist, comp.height / 2]);
      } else {
        posProp.setValueAtTime(${startTime}, [leftX - scrollDist, comp.height / 2]);
        posProp.setValueAtTime(${startTime} + ${duration}, [leftX, comp.height / 2]);
      }
    }

    // Apply easing
    var k1 = posProp.nearestKeyIndex(${startTime});
    var k2 = posProp.nearestKeyIndex(${startTime} + ${duration});
    ${easingScript("posProp", "k1", easing)}
    ${easingScript("posProp", "k2", easing)}

    var result = { layer: layer.name, direction: "${direction}", scrollDist: scrollDist, startTime: ${startTime}, endTime: ${startTime} + ${duration} };
      `, "Scroll Layer");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
