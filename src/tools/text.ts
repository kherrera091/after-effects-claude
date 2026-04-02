import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, getLayerScript, escapeString } from "../helpers.js";

export function registerTextTools(server: McpServer): void {
  server.tool(
    "set_text_properties",
    "Set text properties (content, font, size, color, justification) on a text layer",
    {
      compName: z.string().describe("Composition name"),
      layerIndex: z.number().describe("Layer index (1-based)"),
      text: z.string().optional().describe("New text content"),
      fontSize: z.number().optional().describe("Font size in pixels"),
      font: z.string().optional().describe("Font family name (e.g. 'Arial', 'Helvetica Neue')"),
      fillColor: z.array(z.number()).length(3).optional().describe("Fill color [R, G, B] (0-1)"),
      justification: z.enum(["left", "center", "right"]).optional().describe("Text justification"),
    },
    async ({ compName, layerIndex, text, fontSize, font, fillColor, justification }) => {
      const justMap: Record<string, string> = {
        left: "ParagraphJustification.LEFT_JUSTIFY",
        center: "ParagraphJustification.CENTER_JUSTIFY",
        right: "ParagraphJustification.RIGHT_JUSTIFY",
      };

      let setProps = "";
      if (text !== undefined) setProps += `\n    textDoc.text = "${escapeString(text)}";`;
      if (fontSize !== undefined) setProps += `\n    textDoc.fontSize = ${fontSize};`;
      if (font !== undefined) setProps += `\n    textDoc.font = "${escapeString(font)}";`;
      if (fillColor !== undefined) setProps += `\n    textDoc.fillColor = [${fillColor.join(",")}];`;
      if (justification !== undefined) setProps += `\n    textDoc.justification = ${justMap[justification]};`;

      const script = wrapScript(`
    ${findCompScript(compName)}
    ${getLayerScript(layerIndex)}
    if (!(layer instanceof TextLayer)) throw new Error("Layer " + ${layerIndex} + " is not a text layer");
    var textProp = layer.property("Source Text");
    var textDoc = textProp.value;
    ${setProps}
    textProp.setValue(textDoc);
    var result = { layer: layer.name, text: textDoc.text, fontSize: textDoc.fontSize, font: textDoc.font };
      `, "Set Text Properties");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
