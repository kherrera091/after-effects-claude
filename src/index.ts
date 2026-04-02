import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { cleanupOldCommands } from "./bridge.js";

// Core AE tools
import { registerCompositionTools } from "./tools/composition.js";
import { registerLayerTools } from "./tools/layers.js";
import { registerTransformTools } from "./tools/transform.js";
import { registerKeyframeTools } from "./tools/keyframes.js";
import { registerEffectTools } from "./tools/effects.js";
import { registerTextTools } from "./tools/text.js";
import { registerExpressionTools } from "./tools/expressions.js";
import { registerRenderTools } from "./tools/render.js";
import { registerProjectTools } from "./tools/project.js";
import { registerScriptTools } from "./tools/script.js";

// Product demo tools
import { registerZoomTools } from "./tools/zoom.js";
import { registerCursorTools } from "./tools/cursor.js";
import { registerCalloutTools } from "./tools/callout.js";
import { registerTransitionTools } from "./tools/transitions.js";
import { registerTimingTools } from "./tools/timing.js";
import { registerScrollTools } from "./tools/scroll.js";
import { registerSceneTools } from "./tools/scene.js";

// Figma integration
import { registerFigmaTools } from "./tools/figma.js";

const server = new McpServer({
  name: "after-effects",
  version: "1.0.0",
});

// Register all tools
registerCompositionTools(server);
registerLayerTools(server);
registerTransformTools(server);
registerKeyframeTools(server);
registerEffectTools(server);
registerTextTools(server);
registerExpressionTools(server);
registerRenderTools(server);
registerProjectTools(server);
registerScriptTools(server);
registerZoomTools(server);
registerCursorTools(server);
registerCalloutTools(server);
registerTransitionTools(server);
registerTimingTools(server);
registerScrollTools(server);
registerSceneTools(server);
registerFigmaTools(server);

// Clean up any leftover command files from previous sessions
cleanupOldCommands();

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("After Effects MCP server running on stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
