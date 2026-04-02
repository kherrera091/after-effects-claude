import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, escapeString } from "../helpers.js";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

const FIGMA_EXPORTS_DIR = join(homedir(), "Documents", "ae-figma-exports");

function ensureExportsDir(subdir?: string): string {
  const dir = subdir ? join(FIGMA_EXPORTS_DIR, subdir) : FIGMA_EXPORTS_DIR;
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getFigmaToken(): string {
  const token = process.env.FIGMA_ACCESS_TOKEN;
  if (!token) {
    throw new Error(
      "FIGMA_ACCESS_TOKEN environment variable is not set. " +
      "Get a personal access token from Figma > Settings > Personal Access Tokens."
    );
  }
  return token;
}

async function figmaApi(endpoint: string): Promise<unknown> {
  const token = getFigmaToken();
  const res = await fetch(`https://api.figma.com/v1${endpoint}`, {
    headers: { "X-Figma-Token": token },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Figma API error (${res.status}): ${body}`);
  }
  return res.json();
}

async function downloadImage(url: string, filePath: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download image: ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(filePath, buffer);
}

interface FigmaNode {
  id: string;
  name: string;
  type: string;
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number };
  children?: FigmaNode[];
  opacity?: number;
  blendMode?: string;
  visible?: boolean;
}

export function registerFigmaTools(server: McpServer): void {
  server.tool(
    "figma_list_frames",
    "List all top-level frames (pages and their frames) in a Figma file",
    {
      fileKey: z.string().describe("Figma file key (from the URL: figma.com/file/{fileKey}/...)"),
    },
    async ({ fileKey }) => {
      const data = await figmaApi(`/files/${fileKey}?depth=2`) as {
        name: string;
        document: { children: FigmaNode[] };
      };

      const pages = data.document.children.map((page) => ({
        name: page.name,
        id: page.id,
        frames: (page.children || [])
          .filter((c) => c.type === "FRAME" || c.type === "COMPONENT" || c.type === "COMPONENT_SET")
          .map((frame) => ({
            name: frame.name,
            id: frame.id,
            type: frame.type,
            width: frame.absoluteBoundingBox?.width,
            height: frame.absoluteBoundingBox?.height,
          })),
      }));

      return {
        content: [{ type: "text" as const, text: JSON.stringify({ fileName: data.name, pages }, null, 2) }],
      };
    }
  );

  server.tool(
    "figma_export_frame",
    "Export a Figma frame as a flat image and optionally import it into an AE composition",
    {
      fileKey: z.string().describe("Figma file key"),
      nodeId: z.string().describe("Node ID of the frame to export"),
      scale: z.number().default(2).describe("Export scale (1x, 2x, 3x)"),
      format: z.enum(["png", "svg"]).default("png").describe("Export format"),
      importToComp: z.string().optional().describe("If provided, import into this AE composition"),
    },
    async ({ fileKey, nodeId, scale, format, importToComp }) => {
      // Get node info for naming
      const nodeData = await figmaApi(`/files/${fileKey}/nodes?ids=${nodeId}`) as {
        nodes: Record<string, { document: FigmaNode }>;
      };
      const node = nodeData.nodes[nodeId]?.document;
      const frameName = node?.name || nodeId;
      const safeName = frameName.replace(/[^a-zA-Z0-9_-]/g, "_");

      // Export image
      const imageData = await figmaApi(
        `/images/${fileKey}?ids=${nodeId}&scale=${scale}&format=${format}`
      ) as { images: Record<string, string> };

      const imageUrl = imageData.images[nodeId];
      if (!imageUrl) throw new Error("Figma did not return an image URL for this node");

      // Download
      const dir = ensureExportsDir();
      const filePath = join(dir, `${safeName}.${format}`);
      await downloadImage(imageUrl, filePath);

      let aeResult = null;
      if (importToComp) {
        const script = wrapScript(`
    var comp = null;
    for (var i = 1; i <= app.project.numItems; i++) {
      if (app.project.item(i) instanceof CompItem && app.project.item(i).name === "${escapeString(importToComp)}") {
        comp = app.project.item(i);
        break;
      }
    }
    if (!comp) throw new Error("Composition not found: ${escapeString(importToComp)}");

    var f = new File("${escapeString(filePath)}");
    var io = new ImportOptions(f);
    var footage = app.project.importFile(io);
    var layer = comp.layers.add(footage);
    layer.name = "${escapeString(frameName)}";

    // Scale to fit comp
    var scaleX = (comp.width / layer.width) * 100;
    var scaleY = (comp.height / layer.height) * 100;
    var fitScale = Math.min(scaleX, scaleY);
    layer.property("Transform").property("Scale").setValue([fitScale, fitScale]);
    layer.property("Transform").property("Position").setValue([comp.width / 2, comp.height / 2]);

    var result = { layerIndex: layer.index, name: layer.name, fitScale: fitScale };
        `, "Import Figma Frame");

        const res = await sendCommand(script);
        aeResult = res;
      }

      return {
        content: [{
          type: "text" as const,
          text: JSON.stringify({
            frameName,
            filePath,
            dimensions: node?.absoluteBoundingBox,
            aeImport: aeResult,
          }, null, 2),
        }],
      };
    }
  );

  server.tool(
    "figma_export_layers",
    "Export each layer of a Figma frame separately and import into AE with pixel-perfect positioning. The result in AE will look identical to the Figma design, with each element on its own layer.",
    {
      fileKey: z.string().describe("Figma file key"),
      nodeId: z.string().describe("Node ID of the parent frame"),
      scale: z.number().default(2).describe("Export scale"),
      importToComp: z.string().optional().describe("If provided, import all layers into this AE comp with correct positioning"),
      depth: z.number().default(1).describe("How many levels deep to export (1 = direct children only)"),
    },
    async ({ fileKey, nodeId, scale, importToComp, depth }) => {
      // Get full node tree
      const nodeData = await figmaApi(`/files/${fileKey}/nodes?ids=${nodeId}`) as {
        nodes: Record<string, { document: FigmaNode }>;
      };
      const parentNode = nodeData.nodes[nodeId]?.document;
      if (!parentNode) throw new Error("Node not found in Figma file");

      const frameName = parentNode.name || nodeId;
      const safeName = frameName.replace(/[^a-zA-Z0-9_-]/g, "_");
      const parentBounds = parentNode.absoluteBoundingBox;
      if (!parentBounds) throw new Error("Parent node has no bounding box");

      // Collect child nodes to export
      function collectChildren(node: FigmaNode, currentDepth: number): FigmaNode[] {
        if (currentDepth > depth) return [];
        const children: FigmaNode[] = [];
        for (const child of node.children || []) {
          if (child.visible === false) continue;
          children.push(child);
          if (currentDepth < depth && child.children) {
            children.push(...collectChildren(child, currentDepth + 1));
          }
        }
        return children;
      }

      const childNodes = collectChildren(parentNode, 1);
      if (childNodes.length === 0) throw new Error("No visible child layers found");

      // Export all children as images
      const nodeIds = childNodes.map((c) => c.id).join(",");
      const imageData = await figmaApi(
        `/images/${fileKey}?ids=${nodeIds}&scale=${scale}&format=png`
      ) as { images: Record<string, string> };

      // Download all images
      const dir = ensureExportsDir(safeName);
      const manifest: Array<{
        name: string;
        id: string;
        x: number;
        y: number;
        width: number;
        height: number;
        filePath: string;
        opacity: number;
        aeLayerIndex?: number;
      }> = [];

      for (const child of childNodes) {
        const imageUrl = imageData.images[child.id];
        if (!imageUrl || !child.absoluteBoundingBox) continue;

        const childSafeName = child.name.replace(/[^a-zA-Z0-9_-]/g, "_");
        const filePath = join(dir, `${childSafeName}.png`);
        await downloadImage(imageUrl, filePath);

        // Calculate position relative to parent frame
        const relX = child.absoluteBoundingBox.x - parentBounds.x;
        const relY = child.absoluteBoundingBox.y - parentBounds.y;

        manifest.push({
          name: child.name,
          id: child.id,
          x: relX,
          y: relY,
          width: child.absoluteBoundingBox.width,
          height: child.absoluteBoundingBox.height,
          filePath,
          opacity: child.opacity !== undefined ? child.opacity : 1,
        });
      }

      // Import into AE if requested
      let aeResult = null;
      if (importToComp) {
        // Build ExtendScript to import all layers
        const layerImports = manifest
          .slice()
          .reverse() // Reverse to match Figma stacking order (bottom layers first)
          .map((layer, _i) => {
            const scaleFactor = 1 / scale;
            return `
    var f = new File("${escapeString(layer.filePath)}");
    if (f.exists) {
      var io = new ImportOptions(f);
      var footage = app.project.importFile(io);
      var aeLayer = comp.layers.add(footage);
      aeLayer.name = "${escapeString(layer.name)}";
      // Scale down from export scale
      aeLayer.property("Transform").property("Scale").setValue([${scaleFactor * 100}, ${scaleFactor * 100}]);
      // Position: anchor at top-left, position at Figma coordinates
      aeLayer.property("Transform").property("Anchor Point").setValue([0, 0]);
      aeLayer.property("Transform").property("Position").setValue([${layer.x}, ${layer.y}]);
      // Set opacity
      aeLayer.property("Transform").property("Opacity").setValue(${layer.opacity * 100});
      layerIndices.push({ name: "${escapeString(layer.name)}", index: aeLayer.index });
    }`;
          })
          .join("\n");

        const script = wrapScript(`
    // Find or create composition matching Figma frame dimensions
    var comp = null;
    for (var i = 1; i <= app.project.numItems; i++) {
      if (app.project.item(i) instanceof CompItem && app.project.item(i).name === "${escapeString(importToComp)}") {
        comp = app.project.item(i);
        break;
      }
    }
    if (!comp) {
      comp = app.project.items.addComp("${escapeString(importToComp)}", ${parentBounds.width}, ${parentBounds.height}, 1, 10, 30);
    }

    var layerIndices = [];
    ${layerImports}

    var result = { compName: comp.name, layerCount: layerIndices.length, layers: layerIndices };
        `, "Import Figma Layers");

        const res = await sendCommand(script, 60_000);
        aeResult = res;
      }

      return {
        content: [{
          type: "text" as const,
          text: JSON.stringify({
            frameName,
            parentDimensions: parentBounds,
            exportDir: dir,
            layerCount: manifest.length,
            layers: manifest,
            aeImport: aeResult,
          }, null, 2),
        }],
      };
    }
  );

  server.tool(
    "figma_get_element_bounds",
    "Look up a named element within a Figma frame and return its bounding box. Useful for targeting zoom, cursor, and callout tools at specific UI elements.",
    {
      fileKey: z.string().describe("Figma file key"),
      nodeId: z.string().describe("Node ID of the parent frame to search within"),
      elementName: z.string().describe("Name of the element to find (case-insensitive partial match)"),
    },
    async ({ fileKey, nodeId, elementName }) => {
      const nodeData = await figmaApi(`/files/${fileKey}/nodes?ids=${nodeId}`) as {
        nodes: Record<string, { document: FigmaNode }>;
      };
      const parentNode = nodeData.nodes[nodeId]?.document;
      if (!parentNode) throw new Error("Node not found");
      const parentBounds = parentNode.absoluteBoundingBox;
      if (!parentBounds) throw new Error("Parent has no bounding box");

      // Recursive search for matching element
      const searchName = elementName.toLowerCase();
      const matches: Array<{ name: string; id: string; x: number; y: number; width: number; height: number }> = [];

      function search(node: FigmaNode): void {
        if (node.name && node.name.toLowerCase().includes(searchName) && node.absoluteBoundingBox) {
          matches.push({
            name: node.name,
            id: node.id,
            x: node.absoluteBoundingBox.x - parentBounds!.x,
            y: node.absoluteBoundingBox.y - parentBounds!.y,
            width: node.absoluteBoundingBox.width,
            height: node.absoluteBoundingBox.height,
          });
        }
        for (const child of node.children || []) {
          search(child);
        }
      }

      search(parentNode);

      if (matches.length === 0) {
        throw new Error(`No element found matching "${elementName}" in frame "${parentNode.name}"`);
      }

      return {
        content: [{
          type: "text" as const,
          text: JSON.stringify({
            frameName: parentNode.name,
            searchTerm: elementName,
            matches,
          }, null, 2),
        }],
      };
    }
  );
}
