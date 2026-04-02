import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, escapeString } from "../helpers.js";

export function registerLayerTools(server: McpServer): void {
  server.tool(
    "add_solid_layer",
    "Add a solid color layer to a composition",
    {
      compName: z.string().describe("Composition name"),
      name: z.string().default("Solid").describe("Layer name"),
      color: z.array(z.number()).length(3).default([1, 0, 0]).describe("RGB color [0-1, 0-1, 0-1]"),
      width: z.number().optional().describe("Width (defaults to comp width)"),
      height: z.number().optional().describe("Height (defaults to comp height)"),
    },
    async ({ compName, name, color, width, height }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    var w = ${width ?? "comp.width"};
    var h = ${height ?? "comp.height"};
    var solid = comp.layers.addSolid([${color.join(",")}], "${escapeString(name)}", w, h, 1);
    var result = { index: solid.index, name: solid.name };
      `, "Add Solid Layer");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "add_text_layer",
    "Add a text layer to a composition",
    {
      compName: z.string().describe("Composition name"),
      text: z.string().describe("Text content"),
      position: z.array(z.number()).length(2).optional().describe("[x, y] position"),
    },
    async ({ compName, text, position }) => {
      const posScript = position
        ? `textLayer.property("Transform").property("Position").setValue([${position[0]}, ${position[1]}]);`
        : "";
      const script = wrapScript(`
    ${findCompScript(compName)}
    var textLayer = comp.layers.addText("${escapeString(text)}");
    ${posScript}
    var result = { index: textLayer.index, name: textLayer.name };
      `, "Add Text Layer");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "add_shape_layer",
    "Add an empty shape layer to a composition",
    {
      compName: z.string().describe("Composition name"),
      name: z.string().default("Shape Layer").describe("Layer name"),
    },
    async ({ compName, name }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    var shapeLayer = comp.layers.addShape();
    shapeLayer.name = "${escapeString(name)}";
    var result = { index: shapeLayer.index, name: shapeLayer.name };
      `, "Add Shape Layer");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "add_null_layer",
    "Add a null object layer to a composition",
    {
      compName: z.string().describe("Composition name"),
    },
    async ({ compName }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    var nullLayer = comp.layers.addNull();
    var result = { index: nullLayer.index, name: nullLayer.name };
      `, "Add Null Layer");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "add_adjustment_layer",
    "Add an adjustment layer to a composition",
    {
      compName: z.string().describe("Composition name"),
    },
    async ({ compName }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    var adjLayer = comp.layers.addSolid([1,1,1], "Adjustment Layer", comp.width, comp.height, 1);
    adjLayer.adjustmentLayer = true;
    var result = { index: adjLayer.index, name: adjLayer.name };
      `, "Add Adjustment Layer");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "remove_layer",
    "Remove a layer from a composition by index",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
    },
    async ({ compName, layerIndex }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    if (${layerIndex} < 1 || ${layerIndex} > comp.numLayers) throw new Error("Layer index out of range");
    var layerName = comp.layer(${layerIndex}).name;
    comp.layer(${layerIndex}).remove();
    var result = { removed: layerName };
      `, "Remove Layer");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "list_layers",
    "List all layers in a composition",
    {
      compName: z.string().describe("Composition name"),
    },
    async ({ compName }) => {
      const script = wrapScript(`
    ${findCompScript(compName)}
    var layers = [];
    for (var i = 1; i <= comp.numLayers; i++) {
      var l = comp.layer(i);
      var info = { index: i, name: l.name, enabled: l.enabled, inPoint: l.inPoint, outPoint: l.outPoint };
      if (l instanceof TextLayer) info.type = "text";
      else if (l instanceof ShapeLayer) info.type = "shape";
      else if (l instanceof AVLayer) info.type = "av";
      else if (l instanceof CameraLayer) info.type = "camera";
      else if (l instanceof LightLayer) info.type = "light";
      else info.type = "unknown";
      layers.push(info);
    }
    var result = layers;
      `);

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
