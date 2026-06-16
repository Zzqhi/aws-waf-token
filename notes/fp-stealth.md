# stealth collector — fully decoded (2026-06-16)

Source: `intermediate/target_step1.js`, webpack module lines **1545–1632** (class body).
Collector key/name = `"stealth"` (collectorName const `_0x29d702`/`_0x50c3c4[6]`).
Output object assembled at **lines 1619–1627**.

Captured real value (booking.com, Chrome 146 X11/Linux):
`{"t1":0,"t2":0,"i":1,"mte":0,"mtd":false}`

## Gate
`collectData()` only emits stealth **if `window.chrome` is truthy**:
```
return window["chrome"] ? [2, { stealth: {...} }] : [2, {}];
```
On non-Chromium browsers the whole `stealth` object is omitted ({}). Our UA is Chrome → present.

## Field-by-field

Const arrays (decoded by index substitution):
- collectData map `_0x51c453 = ["detectTimerEvasions",1,"detectMediaTypeDiscrepancy","detectIframeEvasion",2,0,"chrome","detectMediaTypeEvasion"]`
- order of assignment:
  `[t1,t2] = detectTimerEvasions()`, `i = detectIframeEvasion()`,
  `mte = detectMediaTypeEvasion()`, `mtd = detectMediaTypeDiscrepancy()`.

### t1, t2 — `detectTimerEvasions()` (lines 1555–1574)
const `_0x4fed47 = ["navigationStart",6032,1,"chrome","performance","timing",42135,10442,0,"dom","defineProperty","csi","blobNode","loadTimes"]`
```
chrome = window.chrome; if (!chrome) return [0,0];
flag = 0;
saved = window.performance.timing.navigationStart;
Object.defineProperty(window.performance.timing, "navigationStart", {
  enumerable:true, configurable:true, get(){ flag = 1; return saved; }
});
chrome.csi();          // does chrome.csi() read performance.timing.navigationStart?
t1 = flag;             // 1 if it read it
flag = 0;
chrome.loadTimes();    // does chrome.loadTimes() read it?
t2 = flag;             // 1 if it read it
return [t1, t2];
```
- **t1** = 1 iff calling `chrome.csi()` accessed `performance.timing.navigationStart`.
- **t2** = 1 iff calling `chrome.loadTimes()` accessed it.
- Anti-automation intent: in *genuine* Chrome these legacy APIs are deprecated stubs that no
  longer read `performance.timing.navigationStart`, so both stay 0. A **spoofed** `chrome.csi`/
  `chrome.loadTimes` (re-implemented by an automation framework to look real) typically computes
  its return values *from* `performance.timing.navigationStart`, tripping the booby-trapped getter
  → t1/t2 become 1. So 0 = native (good), 1 = polyfilled/spoofed (bot).
- NOTE: if `Object.defineProperty` throws or the calls throw, catch returns `[0,0]`.

### i — `detectIframeEvasion()` (lines 1575–1588)
const `_0x3682ac = [0,"srcdoc","IFRAME",1,"foo","defineProperty","createElement"]`
```
try {
  el = document.createElement("IFRAME");
  Object.defineProperty(el, "srcdoc", { configurable:false, get(){ return ""; } });
  el.srcdoc = "foo";    // assignment to an accessor with NO setter
  return 0;
} catch(e) { return 1; }
```
- Defines `srcdoc` as a getter-only (no setter) accessor property, then assigns to it.
- In **strict mode**, writing to an accessor property that has no setter throws `TypeError`.
  This whole webpack bundle module uses `'use strict';` (see line 1512/1546 region) → the
  assignment **throws** → `return 1`. That is the normal/native path here.
- **i = 1** is the expected value for an un-tampered strict-mode environment. **i = 0** would
  mean the assignment silently succeeded — i.e. `Object.defineProperty` / property semantics on
  HTMLIFrameElement were tampered with (a hooking framework that swallows the write), an evasion.
- Matches captured **i:1**.
- (Sloppy-mode caveat: in non-strict code the bad write would be silently ignored and return 0;
  but the module is strict, so 1 is correct. The name "iframe evasion" + value 1 confirms strict.)

### mte — `detectMediaTypeEvasion()` (lines 1589–1598)
const `_0x433f38 = ["canPlayType","el",1,"elA",35233,0,"createElement","AUDIO",36323,"aEl"]`
```
try {
  el = document.createElement("AUDIO");
  if (el) { el.canPlayType({ length: 1 }); return 0; }
  return 0;
} catch(e) { return 1; }
```
- Calls native `HTMLMediaElement.canPlayType` with a **non-string argument** `{length:1}`.
- Native impl coerces the object to the string `"[object Object]"` and returns `""` — **no throw**.
- A naive spoofed `canPlayType` (e.g. one that does string ops like `.toLowerCase()`/regex on a
  raw string arg, or strictly validates argument type) may throw on the object → `return 1`.
- 0 = native/lenient (good), 1 = spoofed/strict (bot). Matches captured **mte:0**.

### mtd — `detectMediaTypeDiscrepancy()` (lines 1599–1605)
const `_0x1418b3 = ["VIDEO",0,"createElement","probably","canPlayType",'video/mp4; codecs="avc1.42E01E"',"isTypeSupported"]`
```
try {
  return ("probably" === document.createElement("VIDEO")
                              .canPlayType('video/mp4; codecs="avc1.42E01E"'))
         !== MediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E"');
} catch(e) { return 0; }
```
- Precedence: `===` and `!==` are same precedence, left-associative →
  `A = ("probably" === canPlayType(codec)); result = (A !== isTypeSupported(codec))`.
- **mtd = true** iff the `<video>.canPlayType` "probably" verdict **disagrees** with
  `MediaSource.isTypeSupported` for the *same* H.264 codec string.
- On a consistent, real media stack both agree (canPlayType→"probably" AND isTypeSupported→true,
  so `true !== true` = **false**). A spoofed environment that only patches one of the two APIs
  produces a mismatch → true.
- Any exception (e.g. MediaSource undefined) → false. Matches captured **mtd:false**.

## Does decoded logic explain captured values?  YES — all five.
| field | meaning (1/true = anomaly) | captured | explanation |
|-------|----------------------------|----------|-------------|
| t1 | chrome.csi() read navigationStart trap | 0 | native csi stub, didn't read trap |
| t2 | chrome.loadTimes() read navigationStart trap | 0 | native loadTimes stub, didn't read trap |
| i  | iframe srcdoc getter-only write did NOT throw | 1 | strict-mode write throws → caught → 1 (NORMAL) |
| mte| canPlayType({length:1}) threw | 0 | native lenient coercion, no throw |
| mtd| canPlayType vs MediaSource disagree | false | consistent media stack, agree |

Subtle point worth flagging: **i:1 is the "clean" value here**, not the anomaly — it reflects
strict-mode semantics, not a detection. (Easy to misread as "1 = bot".) t1/t2/mte/mtd are the
fields where 0/false = clean and 1/true = evasion-detected; all our captures are clean. So the
captured `metrics.stealth = 1` (one timing unit in the metrics block) just records that the
collector ran, and the stealth values themselves show no automation tells from these probes.

## Reproducibility
Reproducible — these are pure DOM/property-semantics probes (no GPU/font/device variance).
Reproduction: `src/fp_stealth.js`. Deterministic given browser + JS strict-mode + media codecs.
Not a timing *delta* metric despite the names "detectTimerEvasions" — t1/t2 are boolean
trap-hit flags, not measured durations, so they are fully reproducible offline.

## Verifier

VERDICT: **FAITHFUL — no corrections needed.** Independently re-located (lines 1545–1632,
const array `_0x50c3c4` at 1551, collectData map `_0x51c453` at 1618, stealth object 1620–1626)
and re-decoded all five probes from scratch via const-array index substitution. Every index in
the decoder's notes maps exactly to the source. Confidence: high.

Index-by-index re-check (source verbatim from target_step1.js):

- **detectTimerEvasions** `_0x4fed47 = ["navigationStart",6032,1,"chrome","performance","timing",42135,10442,0,"dom","defineProperty","csi","blobNode","loadTimes"]`
  - `window[3]`=window.chrome; `!chrome → [8,8]`=[0,0]; flag init `[8]`=0;
    saved=`window[4][5][0]`=performance.timing.navigationStart;
    `Object[10](performance.timing,[0],{enumerable:[2]=1, configurable:[2]=1, get(){flag=1;return saved}})`;
    `chrome[11]()`=csi() → t1=flag; reset flag=0; `chrome[13]()`=loadTimes() → t2=flag; `return [t1,t2]`. catch→[0,0]. ✓
  - Confirmed: enumerable AND configurable are BOTH true (idx 2 = 1). Decoder stated this correctly.
- **detectIframeEvasion** `_0x3682ac = [0,"srcdoc","IFRAME",1,"foo","defineProperty","createElement"]`
  - `createElement("IFRAME")`; `defineProperty(el,"srcdoc",{configurable:[0]=0(false), get(){return ""}})`;
    `el.srcdoc="foo"`; success `return [0]=0`; catch `return [3]=1`. ✓
  - Strict mode (module-level `'use strict';` confirmed at line 1546) → write to getter-only accessor
    throws TypeError → caught → **1**. Matches captured i:1. i:1 is the CLEAN value, not an anomaly. ✓
- **detectMediaTypeEvasion** `_0x433f38 = ["canPlayType","el",1,"elA",35233,0,"createElement","AUDIO",36323,"aEl"]`
  - `createElement("AUDIO")`; `el ? (el.canPlayType({length:[2]=1}), [5]=0) : [5]=0`; catch `return [2]=1`. ✓
  - Native lenient coercion (no throw) → **0**. Matches mte:0. ✓
- **detectMediaTypeDiscrepancy** `_0x1418b3 = ["VIDEO",0,"createElement","probably","canPlayType",'video/mp4; codecs="avc1.42E01E"',"isTypeSupported"]`
  - `return [3] === document[2]([0])[4]([5]) !== MediaSource[6]([5])`
    = `("probably" === videoEl.canPlayType(codec)) !== MediaSource.isTypeSupported(codec)`. catch `return [1]=0`. ✓
  - Precedence check confirmed: `===` / `!==` equal precedence, left-assoc → `(A) !== B`. Decoder correct. ✓
  - Consistent stack: `true !== true` = false → mtd:false. Catch returns 0 (falsy → serialized false). ✓
- **collectData** `_0x51c453 = ["detectTimerEvasions",1,"detectMediaTypeDiscrepancy","detectIframeEvasion",2,0,"chrome","detectMediaTypeEvasion"]`
  - Gate `window[6]`=window.chrome. r=detectTimerEvasions(); t1=`r[5]`=r[0], t2=`r[1]`=r[1];
    i=detectIframeEvasion()[3]; mte=detectMediaTypeEvasion()[7]; mtd=detectMediaTypeDiscrepancy()[2];
    `return [[4]=2, {stealth:{t1,t2,i,mte,mtd}}]` else `[[4]=2, {}]`. ✓
  - collectorName: `_0x181b12[_0x50c3c4[1]] = _0x50c3c4[6]` = `.collectorName = "stealth"`. ✓

Trap audit (specifically hunted for these): no == vs === confusion (mtd uses strict ===/!==, decoder
flagged it correctly); no signed/unsigned issues (all values are small ints / booleans, no >>>0 anywhere);
no invented property names (csi, loadTimes, srcdoc, canPlayType, isTypeSupported all present in source);
no missed branches (all try/catch and ternary error paths accounted for); no wrong indices found.

Does the logic explain captured `{"t1":0,"t2":0,"i":1,"mte":0,"mtd":false}`? **YES, fully.** All five
fields confirmed by source semantics: native Chrome stubs don't read the navigationStart trap (t1=t2=0);
strict-mode getter-only write throws (i=1); native canPlayType lenient coercion (mte=0); consistent
H.264 media stack (mtd=false). The decoder's notes are accurate and complete.
</content>
</invoke>
