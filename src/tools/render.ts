import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, findCompScript, escapeString } from "../helpers.js";

export function registerRenderTools(server: McpServer): void {
  server.tool(
    "add_to_render_queue",
    "Add a composition to the render queue",
    {
      compName: z.string().describe("Composition name"),
      outputPath: z.string().optional().describe("Output file path (optional)"),
    },
    async ({ compName, outputPath }) => {
      const outputScript = outputPath
        ? `var om = rqItem.outputModule(1);
    om.file = new File("${escapeString(outputPath)}");`
        : "";

      const script = wrapScript(`
    ${findCompScript(compName)}
    var rqItem = app.project.renderQueue.items.add(comp);
    ${outputScript}
    var result = { compName: comp.name, renderQueueItem: rqItem.index, status: rqItem.status };
      `, "Add to Render Queue");

      const res = await sendCommand(script);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );

  server.tool(
    "render",
    "Start rendering all queued items in the render queue",
    {},
    async () => {
      const script = wrapScript(`
    var rq = app.project.renderQueue;
    if (rq.numItems === 0) throw new Error("Render queue is empty");
    var queuedCount = 0;
    for (var i = 1; i <= rq.numItems; i++) {
      if (rq.item(i).status === RQItemStatus.QUEUED) queuedCount++;
    }
    if (queuedCount === 0) throw new Error("No items are queued for rendering");
    rq.render();
    var result = { rendered: true, itemCount: queuedCount };
      `, "Render");

      const res = await sendCommand(script, 300_000); // 5 minute timeout for renders
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
