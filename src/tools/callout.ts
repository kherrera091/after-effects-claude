import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, escapeString } from "../helpers.js";

export function registerCalloutTools(server: McpServer): void {
  server.tool(
    "add_highlight_box",
    "Add a rounded rectangle highlight box around a UI element",
    {
      compName: z.string().describe("Composition name"),
      x: z.number().describe("X position (top-left of highlight area)"),
      y: z.number().describe("Y position (top-left of highlight area)"),
      width: z.number().describe("Width of highlight area"),
      height: z.number().describe("Height of highlight area"),
      startTime: z.number().describe("Start time in seconds"),
      duration: z.number().default(2).describe("Duration in seconds"),
      color: z.array(z.number()).length(3).default([1, 0.3, 0.3]).describe("Stroke color [R, G, B] (0-1)"),
      strokeWidth: z.number().default(3).describe("Stroke width in pixels"),
      animated: z.boolean().default(true).describe("Animate the highlight in with a pop effect"),
    },
    async ({ compName, x, y, width, height, startTime, duration, color, strokeWidth, animated }) => {
      const animScript = animated
        ? `
    // Pop-in animation
    var hlScale = hlLayer.property("Transform").property("Scale");
    hlScale.setValueAtTime(${startTime}, [0, 0]);
    hlScale.setValueAtTime(${startTime} + 0.15, [105, 105]);
    hlScale.setValueAtTime(${startTime} + 0.25, [100, 100]);

    var hlOpacity = hlLayer.property("Transform").property("Opacity");
    hlOpacity.setValueAtTime(${startTime}, 0);
    hlOpacity.setValueAtTime(${startTime} + 0.1, 100);
    hlOpacity.setValueAtTime(${startTime} + ${duration} - 0.2, 100);
    hlOpacity.setValueAtTime(${startTime} + ${duration}, 0);
    `
        : `
    hlLayer.inPoint = ${startTime};
    hlLayer.outPoint = ${startTime} + ${duration};
    `;

      const script = wrapScript(`
    ${findCompScript(compName)}

    var hlLayer = comp.layers.addShape();
    hlLayer.name = "Highlight Box";

    // Add rectangle shape group
    var contents = hlLayer.property("Contents");
    var grp = contents.addProperty("ADBE Vector Group");
    var rect = grp.property("Contents").addProperty("ADBE Vector Shape - Rect");
    rect.property("Size").setValue([${width}, ${height}]);
    rect.property("Roundness").setValue(8);

    // Add stroke only (no fill)
    var stroke = grp.property("Contents").addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("Color").setValue([${color.join(",")}]);
    stroke.property("Stroke Width").setValue(${strokeWidth});

    // Position at center of target area
    hlLayer.property("Transform").property("Position").setValue([${x + width / 2}, ${y + height / 2}]);

    // Set timing
    hlLayer.inPoint = ${startTime};
    hlLayer.outPoint = ${startTime} + ${duration};

    ${animScript}

    var result = { name: hlLayer.name, index: hlLayer.index, area: { x: ${x}, y: ${y}, width: ${width}, height: ${height} } };
      `, "Add Highlight Box");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "add_callout_arrow",
    "Add an animated arrow pointing to a UI element with an optional label",
    {
      compName: z.string().describe("Composition name"),
      fromX: z.number().describe("Arrow start X"),
      fromY: z.number().describe("Arrow start Y"),
      toX: z.number().describe("Arrow end X (points to target)"),
      toY: z.number().describe("Arrow end Y (points to target)"),
      startTime: z.number().describe("Start time in seconds"),
      duration: z.number().default(2).describe("Duration in seconds"),
      label: z.string().optional().describe("Optional text label near the arrow start"),
      color: z.array(z.number()).length(3).default([1, 1, 1]).describe("Arrow color [R, G, B]"),
    },
    async ({ compName, fromX, fromY, toX, toY, startTime, duration, label, color }) => {
      const labelScript = label
        ? `
    var labelLayer = comp.layers.addText("${escapeString(label)}");
    labelLayer.name = "Callout Label";
    labelLayer.property("Transform").property("Position").setValue([${fromX}, ${fromY} - 20]);
    var textDoc = labelLayer.property("Source Text").value;
    textDoc.fontSize = 24;
    textDoc.fillColor = [${color.join(",")}];
    textDoc.font = "Helvetica Neue";
    labelLayer.property("Source Text").setValue(textDoc);
    labelLayer.inPoint = ${startTime};
    labelLayer.outPoint = ${startTime} + ${duration};

    // Fade in label
    var labelOp = labelLayer.property("Transform").property("Opacity");
    labelOp.setValueAtTime(${startTime}, 0);
    labelOp.setValueAtTime(${startTime} + 0.2, 100);
    labelOp.setValueAtTime(${startTime} + ${duration} - 0.2, 100);
    labelOp.setValueAtTime(${startTime} + ${duration}, 0);
    `
        : "";

      const script = wrapScript(`
    ${findCompScript(compName)}

    var arrowLayer = comp.layers.addShape();
    arrowLayer.name = "Callout Arrow";

    var contents = arrowLayer.property("Contents");
    var grp = contents.addProperty("ADBE Vector Group");

    // Add path for the arrow line
    var pathProp = grp.property("Contents").addProperty("ADBE Vector Shape - Group");
    var shape = new Shape();
    shape.vertices = [[${fromX}, ${fromY}], [${toX}, ${toY}]];
    shape.closed = false;
    pathProp.property("Path").setValue(shape);

    // Add stroke
    var stroke = grp.property("Contents").addProperty("ADBE Vector Graphic - Stroke");
    stroke.property("Color").setValue([${color.join(",")}]);
    stroke.property("Stroke Width").setValue(2);

    // Add arrowhead via trim paths for draw-on effect
    var trim = grp.property("Contents").addProperty("ADBE Vector Filter - Trim");
    trim.property("End").setValueAtTime(${startTime}, 0);
    trim.property("End").setValueAtTime(${startTime} + 0.3, 100);

    arrowLayer.inPoint = ${startTime};
    arrowLayer.outPoint = ${startTime} + ${duration};

    ${labelScript}

    var result = { arrow: arrowLayer.name, index: arrowLayer.index, from: [${fromX}, ${fromY}], to: [${toX}, ${toY}] };
      `, "Add Callout Arrow");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
