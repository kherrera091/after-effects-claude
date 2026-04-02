import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { sendCommand } from "../bridge.js";
import { wrapScript, escapeString } from "../helpers.js";

export function registerSceneTools(server: McpServer): void {
  server.tool(
    "build_scene_sequence",
    "Build a complete scene sequence: import multiple screenshots/videos, lay them out in time with transitions. This is the high-level orchestrator for creating product demo timelines.",
    {
      compName: z.string().default("Demo Sequence").describe("Composition name"),
      width: z.number().default(1920).describe("Comp width"),
      height: z.number().default(1080).describe("Comp height"),
      frameRate: z.number().default(30).describe("Frame rate"),
      scenes: z.array(z.object({
        filePath: z.string().describe("Path to screenshot or video file"),
        duration: z.number().default(3).describe("How long this screen is visible (seconds)"),
        transition: z.enum([
          "none", "fade", "zoom_in", "zoom_out",
          "slide_left", "slide_right", "slide_up", "slide_down", "push"
        ]).default("fade").describe("Transition to use BEFORE this screen (ignored for first screen)"),
        label: z.string().optional().describe("Marker label for this scene"),
      })).describe("Array of scenes in order"),
      defaultTransitionDuration: z.number().default(0.5).describe("Default transition duration"),
    },
    async ({ compName, width, height, frameRate, scenes, defaultTransitionDuration }) => {
      // Build scene import and layout script
      const sceneEntries = scenes.map((s, i) => {
        return `{ filePath: "${escapeString(s.filePath)}", duration: ${s.duration}, transition: "${s.transition}", label: ${s.label ? `"${escapeString(s.label)}"` : "null"} }`;
      });

      const script = wrapScript(`
    // Create or find composition
    var comp = null;
    for (var i = 1; i <= app.project.numItems; i++) {
      if (app.project.item(i) instanceof CompItem && app.project.item(i).name === "${escapeString(compName)}") {
        comp = app.project.item(i);
        break;
      }
    }

    var scenes = [${sceneEntries.join(", ")}];

    // Calculate total duration
    var totalDuration = 0;
    for (var s = 0; s < scenes.length; s++) {
      totalDuration += scenes[s].duration;
    }
    totalDuration += 1; // padding

    if (!comp) {
      comp = app.project.items.addComp("${escapeString(compName)}", ${width}, ${height}, 1, totalDuration, ${frameRate});
    }

    var currentTime = 0;
    var timeline = [];
    var transDur = ${defaultTransitionDuration};

    for (var s = 0; s < scenes.length; s++) {
      var scene = scenes[s];

      // Import file
      var f = new File(scene.filePath);
      if (!f.exists) throw new Error("File not found: " + scene.filePath);
      var io = new ImportOptions(f);
      var footage = app.project.importFile(io);

      // Add to comp
      var layer = comp.layers.add(footage);
      layer.name = scene.label || footage.name;

      // Scale to fit comp
      var scaleX = (${width} / layer.width) * 100;
      var scaleY = (${height} / layer.height) * 100;
      var fitScale = Math.max(scaleX, scaleY);
      layer.property("Transform").property("Scale").setValue([fitScale, fitScale]);
      layer.property("Transform").property("Position").setValue([${width} / 2, ${height} / 2]);

      // Set timing
      layer.startTime = currentTime;
      layer.inPoint = currentTime;
      layer.outPoint = currentTime + scene.duration;

      // Apply transition (skip for first scene)
      if (s > 0 && scene.transition !== "none") {
        var prevLayer = comp.layer(layer.index + 1);
        // Extend previous layer to overlap
        prevLayer.outPoint = currentTime + transDur;

        if (scene.transition === "fade") {
          var fromOp = prevLayer.property("Transform").property("Opacity");
          fromOp.setValueAtTime(currentTime, 100);
          fromOp.setValueAtTime(currentTime + transDur, 0);
          var toOp = layer.property("Transform").property("Opacity");
          toOp.setValueAtTime(currentTime, 0);
          toOp.setValueAtTime(currentTime + transDur, 100);
        } else if (scene.transition === "zoom_in") {
          var fromScale = prevLayer.property("Transform").property("Scale");
          fromScale.setValueAtTime(currentTime, fromScale.value);
          fromScale.setValueAtTime(currentTime + transDur, [fitScale * 1.5, fitScale * 1.5]);
          var fromOp = prevLayer.property("Transform").property("Opacity");
          fromOp.setValueAtTime(currentTime, 100);
          fromOp.setValueAtTime(currentTime + transDur, 0);
          var toOp = layer.property("Transform").property("Opacity");
          toOp.setValueAtTime(currentTime, 0);
          toOp.setValueAtTime(currentTime + transDur * 0.3, 100);
        } else if (scene.transition === "slide_left" || scene.transition === "push") {
          var fromPos = prevLayer.property("Transform").property("Position");
          fromPos.setValueAtTime(currentTime, fromPos.value);
          fromPos.setValueAtTime(currentTime + transDur, [fromPos.value[0] - comp.width, fromPos.value[1]]);
          var toPos = layer.property("Transform").property("Position");
          var endPos = toPos.value;
          toPos.setValueAtTime(currentTime, [endPos[0] + comp.width, endPos[1]]);
          toPos.setValueAtTime(currentTime + transDur, endPos);
        } else if (scene.transition === "slide_right") {
          var fromPos = prevLayer.property("Transform").property("Position");
          fromPos.setValueAtTime(currentTime, fromPos.value);
          fromPos.setValueAtTime(currentTime + transDur, [fromPos.value[0] + comp.width, fromPos.value[1]]);
          var toPos = layer.property("Transform").property("Position");
          var endPos = toPos.value;
          toPos.setValueAtTime(currentTime, [endPos[0] - comp.width, endPos[1]]);
          toPos.setValueAtTime(currentTime + transDur, endPos);
        } else if (scene.transition === "slide_up") {
          var fromPos = prevLayer.property("Transform").property("Position");
          fromPos.setValueAtTime(currentTime, fromPos.value);
          fromPos.setValueAtTime(currentTime + transDur, [fromPos.value[0], fromPos.value[1] - comp.height]);
          var toPos = layer.property("Transform").property("Position");
          var endPos = toPos.value;
          toPos.setValueAtTime(currentTime, [endPos[0], endPos[1] + comp.height]);
          toPos.setValueAtTime(currentTime + transDur, endPos);
        } else if (scene.transition === "slide_down") {
          var fromPos = prevLayer.property("Transform").property("Position");
          fromPos.setValueAtTime(currentTime, fromPos.value);
          fromPos.setValueAtTime(currentTime + transDur, [fromPos.value[0], fromPos.value[1] + comp.height]);
          var toPos = layer.property("Transform").property("Position");
          var endPos = toPos.value;
          toPos.setValueAtTime(currentTime, [endPos[0], endPos[1] - comp.height]);
          toPos.setValueAtTime(currentTime + transDur, endPos);
        } else if (scene.transition === "zoom_out") {
          var fromScale = prevLayer.property("Transform").property("Scale");
          fromScale.setValueAtTime(currentTime, fromScale.value);
          fromScale.setValueAtTime(currentTime + transDur, [fitScale * 0.5, fitScale * 0.5]);
          var fromOp = prevLayer.property("Transform").property("Opacity");
          fromOp.setValueAtTime(currentTime, 100);
          fromOp.setValueAtTime(currentTime + transDur, 0);
          var toOp = layer.property("Transform").property("Opacity");
          toOp.setValueAtTime(currentTime, 0);
          toOp.setValueAtTime(currentTime + transDur * 0.3, 100);
        }
      }

      // Add comp marker
      if (scene.label) {
        var marker = new MarkerValue(scene.label);
        comp.markerProperty.setValueAtTime(currentTime, marker);
      }

      timeline.push({ scene: s + 1, name: layer.name, startTime: currentTime, endTime: currentTime + scene.duration, transition: scene.transition });
      currentTime += scene.duration;
    }

    // Trim comp duration
    comp.duration = currentTime + 0.5;
    comp.workAreaDuration = currentTime;

    var result = { compName: comp.name, totalScenes: scenes.length, duration: comp.duration, timeline: timeline };
      `, "Build Scene Sequence");

      const res = await sendCommand(script, 60_000);
      return { content: [{ type: "text" as const, text: JSON.stringify(res, null, 2) }] };
    }
  );
}
