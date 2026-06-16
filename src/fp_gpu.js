// AWS WAF "Zoey" — gpu collector, faithful reproduction.
// Decoded from intermediate/target_step1.js lines 1925-1967.
//
// Behavior (matches obfuscated original exactly):
//   - creates a detached <canvas> (default 300x150)
//   - getContext("experimental-webgl") ONLY (no "webgl"/"webgl2" fallback)
//   - on any exception in the try block -> returns null  (this is our captured value)
//   - prefers WEBGL_debug_renderer_info for UNMASKED vendor/model, else gl.VENDOR/RENDERER
//   - extensions = gl.getSupportedExtensions()
//
// Returns: { vendor, model, extensions } | null
// (The original returns {gpu: <this>}; the parent merges it under top-level "gpu".)

function collectGpu() {
  // constructor
  var canvas = document.createElement("canvas");

  if (!canvas) return undefined; // original: returns {} -> key absent

  var gl;
  try {
    // NOTE: only the legacy alias is probed. If this returns null, the next
    // assignment throws (Cannot set property of null) -> caught below -> null.
    gl = canvas.getContext("experimental-webgl");
    gl.viewportWidth = canvas.width;   // 300
    gl.viewportHeight = canvas.height; // 150
  } catch (e) {
    return null; // <-- our captured "gpu": null path
  }

  var ext = gl.getExtension("WEBGL_debug_renderer_info");
  if (ext) {
    return {
      vendor: gl.getParameter(ext.UNMASKED_VENDOR_WEBGL),
      model: gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      extensions: gl.getSupportedExtensions(),
    };
  }
  return {
    vendor: gl.getParameter(gl.VENDOR),
    model: gl.getParameter(gl.RENDERER),
    extensions: gl.getSupportedExtensions(),
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { collectGpu };
}
