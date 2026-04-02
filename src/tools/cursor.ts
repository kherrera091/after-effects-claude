import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, escapeString, easingScript } from "../helpers.js";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CURSOR = join(__dirname, "..", "..", "assets", "cursor-default.png");

export function registerCursorTools(server: McpServer): void {
  server.tool(
    "add_cursor",
    "Add a cursor layer to a composition. Returns the layer index for use with move_cursor and click_cursor.",
    {
      compName: z.string().describe("Composition name"),
      position: z.array(z.number()).length(2).describe("[x, y] starting position"),
      cursorImage: z.string().optional().describe("Path to cursor image (defaults to bundled macOS cursor)"),
      scale: z.number().default(100).describe("Cursor scale percentage"),
    },
    async ({ compName, position, cursorImage, scale }) => {
      const imgPath = cursorImage || DEFAULT_CURSOR;
      const script = wrapScript(`
    ${findCompScript(compName)}
    var cursorFile = new File("${escapeString(imgPath)}");
    if (!cursorFile.exists) throw new Error("Cursor image not found: ${escapeString(imgPath)}");
    var io = new ImportOptions(cursorFile);
    var footage = app.project.importFile(io);
    var cursorLayer = comp.layers.add(footage);
    cursorLayer.name = "Cursor";
    cursorLayer.property("Transform").property("Scale").setValue([${scale}, ${scale}]);
    cursorLayer.property("Transform").property("Position").setValue([${position[0]}, ${position[1]}]);
    // Move cursor to top of layer stack
    cursorLayer.moveToBeginning();
    var result = { index: cursorLayer.index, name: cursorLayer.name, position: [${position[0]}, ${position[1]}] };
      `, "Add Cursor");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "move_cursor",
    "Animate the cursor moving from its current position to a target position",
    {
      compName: z.string().describe("Composition name"),
      cursorLayerIndex: z.number().describe("Cursor layer index"),
      toX: z.number().describe("Target X position"),
      toY: z.number().describe("Target Y position"),
      startTime: z.number().describe("Start time in seconds"),
      duration: z.number().default(0.4).describe("Duration of movement in seconds"),
      easing: z.enum(["linear", "ease_in", "ease_out", "ease_in_out"]).default("ease_out").describe("Easing type"),
    },
    async ({ compName, cursorLayerIndex, toX, toY, startTime, duration, easing }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    if (${cursorLayerIndex} < 1 || ${cursorLayerIndex} > comp.numLayers) throw new Error("Layer index out of range");
    var cursorLayer = comp.layer(${cursorLayerIndex});
    var posProp = cursorLayer.property("Transform").property("Position");

    // Get current position at start time
    var fromPos = posProp.valueAtTime(${startTime}, false);

    posProp.setValueAtTime(${startTime}, fromPos);
    posProp.setValueAtTime(${startTime} + ${duration}, [${toX}, ${toY}]);

    var k1 = posProp.nearestKeyIndex(${startTime});
    var k2 = posProp.nearestKeyIndex(${startTime} + ${duration});
    ${easingScript("posProp", "k1", easing)}
    ${easingScript("posProp", "k2", easing)}

    var result = { cursor: cursorLayer.name, from: fromPos, to: [${toX}, ${toY}], startTime: ${startTime}, endTime: ${startTime} + ${duration} };
      `, "Move Cursor");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "click_cursor",
    "Animate a cursor click (press + release scale animation, optional ripple effect)",
    {
      compName: z.string().describe("Composition name"),
      cursorLayerIndex: z.number().describe("Cursor layer index"),
      clickTime: z.number().describe("Time of the click in seconds"),
      clickDuration: z.number().default(0.15).describe("Duration of click animation"),
      ripple: z.boolean().default(false).describe("Add a radial ripple effect at click point"),
    },
    async ({ compName, cursorLayerIndex, clickTime, clickDuration, ripple }) => {
      const rippleScript = ripple
        ? `
    // Create ripple effect
    var cursorPos = cursorLayer.property("Transform").property("Position").valueAtTime(${clickTime}, false);
    var rippleLayer = comp.layers.addShape();
    rippleLayer.name = "Click Ripple";
    rippleLayer.moveAfter(cursorLayer);

    // Add ellipse shape
    var contents = rippleLayer.property("Contents");
    var grp = contents.addProperty("ADBE Vector Group");
    var ellipse = grp.property("Contents").addProperty("ADBE Vector Shape - Ellipse");
    ellipse.property("Size").setValue([20, 20]);

    var stroke = grp.property("Contents").addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("Color").setValue([0.3, 0.5, 1]);
    stroke.property("Stroke Width").setValue(2);

    // Position ripple at cursor
    rippleLayer.property("Transform").property("Position").setValue(cursorPos);

    // Animate ripple scale
    var rippleScale = rippleLayer.property("Transform").property("Scale");
    rippleScale.setValueAtTime(${clickTime}, [100, 100]);
    rippleScale.setValueAtTime(${clickTime} + 0.3, [300, 300]);

    // Animate ripple opacity
    var rippleOpacity = rippleLayer.property("Transform").property("Opacity");
    rippleOpacity.setValueAtTime(${clickTime}, 80);
    rippleOpacity.setValueAtTime(${clickTime} + 0.3, 0);

    // Set ripple layer timing
    rippleLayer.inPoint = ${clickTime};
    rippleLayer.outPoint = ${clickTime} + 0.4;
    `
        : "";

      const script = wrapScript(`
    ${findCompScript(compName)}
    if (${cursorLayerIndex} < 1 || ${cursorLayerIndex} > comp.numLayers) throw new Error("Layer index out of range");
    var cursorLayer = comp.layer(${cursorLayerIndex});
    var scaleProp = cursorLayer.property("Transform").property("Scale");

    // Get current scale
    var baseScale = scaleProp.valueAtTime(${clickTime}, false);

    // Press animation: scale down
    scaleProp.setValueAtTime(${clickTime}, baseScale);
    scaleProp.setValueAtTime(${clickTime} + ${clickDuration} * 0.4, [baseScale[0] * 0.85, baseScale[1] * 0.85]);
    scaleProp.setValueAtTime(${clickTime} + ${clickDuration}, baseScale);

    ${rippleScript}

    var result = { cursor: cursorLayer.name, clickTime: ${clickTime}, ripple: ${ripple} };
      `, "Click Cursor");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
