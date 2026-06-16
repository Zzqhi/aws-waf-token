# gpu collector — fully decoded (static, 2026-06-16)

Source: `intermediate/target_step1.js`, collector class at lines **1925–1967**
(constructor 1929–1932, `collectData` 1933–1964). Collector module is one of the
webpack factory functions; `collectorName = "gpu"`.

Captured real value: `"gpu": null` (top level). Also `metrics.gpu = 3` (the collector
ran and took ~3 ms but produced null).

## Constant-array decode

Two local obfuscation arrays drive member access:

- constructor/static array `_0x265c92` (line 1928):
  `["WEBGL_DEBUG_EXTENSION","createElement","call","canvas","collectData","gpu",
    "WEBGL_debug_renderer_info","collectorName",0,"prototype","__extends"]`
- collectData array `_0x3a6b99` (line 1941):
  `["getContext",null,"getExtension",2,"VENDOR","UNMASKED_VENDOR_WEBGL","width",
    "RENDERER","WEBGL_DEBUG_EXTENSION","viewportWidth","getParameter","canvas",
    "height","viewportHeight","UNMASKED_RENDERER_WEBGL","getSupportedExtensions",
    "experimental-webgl"]`

Static field wiring at line 1965:
`Ctor.WEBGL_DEBUG_EXTENSION = "WEBGL_debug_renderer_info"` and
`Ctor.collectorName = "gpu"`.

## Algorithm (decoded, de-obfuscated)

Constructor:
```js
this.canvas = document.createElement("canvas");   // NOT attached to DOM, default 300x150
```

collectData (async, runs inside __awaiter/__generator wrappers):
```js
if (!this.canvas) return {};                       // [2,{}] -> contributes nothing

let gl;
try {
  gl = this.canvas.getContext("experimental-webgl");   // <-- ONLY this string, no fallback
  gl.viewportWidth  = this.canvas.width;               // 300
  gl.viewportHeight = this.canvas.height;              // 150
} catch (e) {
  return { gpu: null };                                 // [2,{gpu:null}]  <-- THE NULL PATH
}

const ext = gl.getExtension("WEBGL_debug_renderer_info");
if (ext) {
  return { gpu: {
    vendor:     gl.getParameter(ext.UNMASKED_VENDOR_WEBGL),
    model:      gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
    extensions: gl.getSupportedExtensions(),
  }};
} else {
  return { gpu: {
    vendor:     gl.getParameter(gl.VENDOR),
    model:      gl.getParameter(gl.RENDERER),
    extensions: gl.getSupportedExtensions(),
  }};
}
```

Output shape merged into the fingerprint object under top-level key `gpu`:
- success: `{ vendor, model, extensions: [..strings..] }`
- failure (exception in try block): `null`
- no canvas element: key absent

No hashing/serialization is applied to gpu by this collector — the object is stored
raw and later JSON-serialized as part of the whole fingerprint plaintext.

## Why our capture is `gpu: null`

`gpu: null` is produced by the **catch branch** (lines 1945–1949). That branch only
runs if the `try` block throws. There are exactly three throw opportunities:

1. `this.canvas.getContext("experimental-webgl")` returns `null` (no exception), then
   `gl.viewportWidth = ...` throws **TypeError: Cannot set property of null**. This is
   the dominant cause. The collector never falls back to `"webgl"`/`"webgl2"`, so any
   environment where the legacy alias `"experimental-webgl"` does not yield a context
   lands here.
2. `getContext` itself throwing.

Our capture is Chrome 146 on `X11; Linux x86_64` (headed/headless Linux) with
`webDriver: true`. On such a setup WebGL is commonly software/SwiftShader or fully
disabled; when no WebGL context is available, `getContext("experimental-webgl")`
returns `null`, the next line dereferences null and throws, and the catch yields
`{gpu: null}`. `metrics.gpu = 3` confirms the collector executed (createElement +
getContext attempt + throw/catch ≈ 3 ms) rather than being skipped.

Note: a real GPU-enabled Chrome would normally return a `{vendor,model,extensions}`
object via the `ext` (debug_renderer_info) branch, NOT null. So `null` here is
specifically a "no usable WebGL context" signal, not the normal happy path. The
distinguishing trap is that the code only probes the legacy `"experimental-webgl"`
string and immediately writes a property on the result without a null check, so a
null context is converted into an exception and swallowed as `gpu:null`.

## Reproduction

`src/fp_gpu.js` — reproduces the exact branch logic (same context string, same
parameters, same null behavior). It is environment-dependent: it returns
`{vendor,model,extensions}` on a GPU-enabled browser and `null` in our headless
Linux capture environment. Pure DOM/WebGL read, fully reproducible (not a timing
metric).

## Verifier

Verdict: **FAITHFUL** (severity: none). Independently re-located and re-decoded the
collector at lines 1925–1967 of `intermediate/target_step1.js`; every constant-array
index in the decoder's notes is correct.

Re-decoded both constant arrays index-by-index (programmatic substitution, not eyeball):
- `_0x265c92` (1928): [0]WEBGL_DEBUG_EXTENSION [1]createElement [2]call [3]canvas
  [4]collectData [5]gpu [6]WEBGL_debug_renderer_info [7]collectorName [8]0
  [9]prototype [10]__extends — matches notes.
- `_0x3a6b99` (1941): [0]getContext [1]null [2]getExtension [3]2 [4]VENDOR
  [5]UNMASKED_VENDOR_WEBGL [6]width [7]RENDERER [8]WEBGL_DEBUG_EXTENSION
  [9]viewportWidth [10]getParameter [11]canvas [12]height [13]viewportHeight
  [14]UNMASKED_RENDERER_WEBGL [15]getSupportedExtensions [16]experimental-webgl
  — matches notes.

Line-level re-decode (all confirmed):
- 1930–1931 constructor: `_0x4c617b.call(this)`; `this.canvas =
  document.createElement("canvas")`. Detached, default 300x150. Correct.
- 1942: `if (!this.canvas) return [2, {}]` (note: `[3]` is the literal `2`, the
  `__generator` "return" op-code — not a property name; key is simply absent). Correct.
- 1944 try: `(_0x302262 = this.canvas.getContext("experimental-webgl")).viewportWidth
  = this.canvas.width; _0x302262.viewportHeight = this.canvas.height`. Property is
  written on the getContext result with **no null check** — confirmed. Correct.
- 1945–1948 catch: `return [2, {gpu: null}]` ([1]=null). The null path. Correct.
- 1950 ext probe: `_0x302262.getExtension(_0x1f7f20.WEBGL_DEBUG_EXTENSION)` where the
  static field (set at 1965) = "WEBGL_debug_renderer_info". Decoder's resolution correct.
- 1952–1954 ext-truthy: vendor=getParameter(ext.UNMASKED_VENDOR_WEBGL),
  model=getParameter(ext.UNMASKED_RENDERER_WEBGL), extensions=getSupportedExtensions().
- 1958–1960 ext-falsy: vendor=getParameter(gl.VENDOR), model=getParameter(gl.RENDERER),
  extensions=getSupportedExtensions(). Correct.
- 1965 static wiring: `Ctor.WEBGL_DEBUG_EXTENSION = "WEBGL_debug_renderer_info"`,
  `Ctor.collectorName = "gpu"`. Correct.

Trap checks: no `==`/`===` comparisons in this block (only a truthy test on the
extension `ext ? ... : ...` — correctly read as truthy, not strict-equal). No
signed/unsigned / charCodeAt issues (no hashing here). No invented property names.
No missed branch: there are exactly 4 return points (no-canvas, catch, ext-truthy,
ext-falsy) and all four are documented. Grep confirms exactly 1 `experimental-webgl`,
0 plain `"webgl"`/`"webgl2"`, 1 `getContext` in the block — the "no fallback" claim holds.

Captured value `"gpu": null` is fully explained: `getContext("experimental-webgl")`
returns `null` in the capture env (X11 Linux, webDriver:true, software/disabled WebGL),
the very next statement dereferences it (`.viewportWidth = ...`) and throws TypeError,
caught at 1945, yielding `{gpu: null}`. `metrics.gpu = 3` confirms the collector
executed. Consistent with the captured JSON.

Minor wording note (not an error in this .md, only in the upstream summary blurb): the
returns are `__generator` step tuples `[2, {...}]`, not bare objects — the `.md`
already states this correctly. No corrections required to the notes file.
