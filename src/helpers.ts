/**
 * Wraps ExtendScript code in a safe execution envelope with undo group and error handling.
 * All generated code must be ES3-compatible (no let/const, arrow functions, template literals).
 */
export function wrapScript(body: string, undoGroupName: string = "MCP Command"): string {
  return `(function() {
  try {
    app.beginUndoGroup("${undoGroupName}");
    ${body}
    app.endUndoGroup();
    return JSON.stringify({ success: true, data: result });
  } catch (e) {
    try { app.endUndoGroup(); } catch (_) {}
    return JSON.stringify({ success: false, error: e.toString() });
  }
})();`;
}

/**
 * Generates ES3 ExtendScript to find a composition by name.
 * Returns the variable `comp` or throws if not found.
 */
export function findCompScript(compName: string): string {
  return `var comp = null;
    for (var i = 1; i <= app.project.numItems; i++) {
      if (app.project.item(i) instanceof CompItem && app.project.item(i).name === "${escapeString(compName)}") {
        comp = app.project.item(i);
        break;
      }
    }
    if (!comp) throw new Error("Composition not found: ${escapeString(compName)}");`;
}

/**
 * Generates ES3 ExtendScript to get a layer by index with bounds check.
 */
export function getLayerScript(layerIndex: number): string {
  return `if (${layerIndex} < 1 || ${layerIndex} > comp.numLayers) throw new Error("Layer index out of range: ${layerIndex}");
    var layer = comp.layer(${layerIndex});`;
}

/**
 * Generates ES3 ExtendScript to resolve a dot-separated property path on a layer.
 * e.g., "Transform.Position" or "Effects.Gaussian Blur.Blurriness"
 */
export function resolvePropertyScript(propertyPath: string, varName: string = "prop"): string {
  const parts = propertyPath.split(".");
  let script = `var ${varName} = layer;`;
  for (const part of parts) {
    script += `\n    ${varName} = ${varName}.property("${escapeString(part)}");
    if (!${varName}) throw new Error("Property not found: ${escapeString(part)}");`;
  }
  return script;
}

/**
 * Escapes a string for safe inclusion in ExtendScript string literals.
 */
export function escapeString(str: string): string {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r");
}

/**
 * Converts a JS value to an ExtendScript literal (ES3-compatible).
 */
export function toExtendScriptValue(value: unknown): string {
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return `"${escapeString(value)}"`;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return "[" + value.map(toExtendScriptValue).join(", ") + "]";
  if (value === null || value === undefined) return "null";
  return JSON.stringify(value);
}

/**
 * Generates an easing keyframe script snippet.
 * Creates KeyframeEase objects for ease in/out on a property at a keyframe index.
 */
export function easingScript(
  propVar: string,
  keyIndex: number | string,
  easingType: string = "ease_in_out"
): string {
  switch (easingType) {
    case "linear":
      return ""; // default is linear, no change needed
    case "ease_in":
      return `var eIn = new KeyframeEase(0, 33.33);
    var eOut = new KeyframeEase(0, 100);
    ${propVar}.setTemporalEaseAtKey(${keyIndex}, [eIn], [eOut]);`;
    case "ease_out":
      return `var eIn = new KeyframeEase(0, 100);
    var eOut = new KeyframeEase(0, 33.33);
    ${propVar}.setTemporalEaseAtKey(${keyIndex}, [eIn], [eOut]);`;
    case "ease_in_out":
    default:
      return `var eIn = new KeyframeEase(0, 33.33);
    var eOut = new KeyframeEase(0, 33.33);
    ${propVar}.setTemporalEaseAtKey(${keyIndex}, [eIn], [eOut]);`;
  }
}
