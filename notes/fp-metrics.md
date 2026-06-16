# metrics collector — reverse-engineered (2026-06-16)

Source: `intermediate/target_step1.js`
- **Primary location (the inner `metrics` object that appears in the captured fingerprint): lines 2224–2253**
  (a compiled-TS `__generator` async loop). Near-identical duplicate at **lines 19967–19991**.
- Unit enum (used by the *outer* `metadata.metrics` array, NOT the inner object): lines 16505–16519.
- `{name,value,unit}` factory `_0xbaa0e6`: lines 16421–16430.

## IMPORTANT: there are TWO different "metrics" in this SDK — don't confuse them

1. **Inner `metrics` object** — keys are collector names, values are integers.
   This is the one in `captures/decrypted_fingerprint.json`:
   `{"fp2":2,"browser":3,"capabilities":0,"gpu":3,...,"canvas":57,"formdetector":1,"be":1}`.
   Built at lines 2224–2253. **This is YOUR field.**

2. **Outer `metadata.metrics` array** — array of `{name, value, unit}` objects
   (e.g. SignalEncodingTime, SignalEncryptionTime, InputsApiLatency, TelemetryAcquisitionTime…),
   posted in `solution_metadata.metrics`. Built via `_0xbaa0e6(name, value, unitEnum)` and the
   `this.metrics.push(...)` calls at lines 18808, 19332–19334, 22962–22964, 24521, 25274.
   The unit strings "2"/"4" you saw in mp_verify come from this array, via the enum below.

These are unrelated objects that merely share the word "metrics".

## Inner metrics object — exact algorithm (lines 2224–2253, decoded)

Constant array at line 2226:
`[5,"metrics","collectorName","collectors","getTime","collect","length","object","2"=2,1,"label",3,"push","constructor","__assign","trys","sent",0,"errors","message",6,4]`

Decoded control-flow (TS `__generator` switch is just a state machine for the await):

```js
async collectData() {                       // method on the collector-runner
  const errors = [];
  let result = { metrics: {} };
  for (let i = 0; i < this.collectors.length; i++) {
    const collector = this.collectors[i];
    const name      = collector.constructor.collectorName;   // e.g. "fp2","canvas","be"
    let metrics     = result.metrics;
    const start     = new Date().getTime();                  // <-- ms epoch, Date NOT performance.now
    try {
      let data = await collector.collect();                  // run the sub-collector
      if (typeof data !== "object") data = {};
      if (name !== undefined) {
        metrics = Object.assign({}, metrics,
                                { [name]: new Date().getTime() - start });   // elapsed ms
      }
      // merge the collector's own output fields into result, then re-attach metrics
      result = Object.assign({}, result, data, { metrics });
    } catch (e) {
      errors.push({ collector: name, message: e.message });
      if (name !== undefined) {
        result = Object.assign({}, result,
                  { metrics: Object.assign({}, metrics,
                              { [name]: new Date().getTime() - start }) });  // still record elapsed
      }
    }
  }
  result.errors = errors;
  return result;
}
```

### What each value IS
- **Unit = whole milliseconds.** `value = new Date().getTime() - startGetTime`, i.e. wall-clock
  elapsed time (epoch ms, integer) for that single collector's `collect()` to resolve.
- It is measured with `Date.getTime()` (1 ms resolution), **not** `performance.now()`.
  So values are small integers and frequently `0` when a collector finishes in under ~1 ms.
- The key is `collector.constructor.collectorName`. Even on error the elapsed time is still recorded
  (only the field-output is dropped; the timing entry is kept and an entry is pushed to `errors[]`).

### Collector name → metrics key (all confirmed from the per-collector `collectorName` constants)
fp2 (2142), browser (2477), capabilities (2310), gpu (1928), dnt (2265), math (1761),
screen (877), navigator (905), auto (2540), stealth (1551), subtle (1415), canvas (2374),
formdetector (17253), be (17956). These are exactly the 14 keys in the captured object,
in the same set. The ORDER of keys in the object = order collectors sit in `this.collectors`.

## Unit enum (only relevant to the OUTER metadata array), lines 16510–16519
```
0 = Seconds
2 = Milliseconds
3 = Microseconds
4 = Count
```
Stringified by `_0xbaa0e6` (`String(unit)`) → that's why mp_verify shows unit "2" (a ms timing)
and "4" (a count). The inner per-collector object has NO unit field — values are bare ms ints.

## Does the decoded logic explain the captured values?
YES — fully consistent.
- All values are small non-negative integers (0,1,2,3,57). Matches "elapsed whole-ms via Date.getTime()".
- Most are 0/1/2/3 = sub-collectors that finish in well under a few ms.
- **canvas = 57** ms is the clear outlier and is expected: the canvas collector does heavy real
  pixel rendering + toDataURL + 256-bin histogram (see canvas-solved.md), by far the slowest.
- gpu = 3 even though gpu output is null: time is still measured around the (failing/empty) WebGL probe.
- The 14 keys are exactly the 14 collector names; ordering reflects collector registration order.

We cannot pin the EXACT ms each collector takes (machine/run dependent), but the *mechanism*
that produces them is fully decoded and matches the captured shape and magnitudes.

## Reproducibility
The numbers are pure runtime timing (`Date.getTime()` deltas) → **machine/run dependent, not
reproducible to exact values**. The *structure/algorithm* is reproducible; provided as
`src/fp_metrics.js` (a generic timed-collector runner you can wrap real collectors with, plus
the unit enum and the `{name,value,unit}` factory for the outer array). For generating a token,
plausible small integers (canvas largest) are sufficient; exact match is neither possible nor needed.

## Unknowns / honest gaps
- Exact per-collector ms on any specific machine (inherently non-deterministic).
- The two code regions (2224 and 19967) are near-identical; 2224 is the one whose shape
  (`{metrics:{}}` seed, `collectorName`, `getTime` deltas) exactly matches the capture. The 19967
  copy additionally de-dupes keys via a `name-<n>` suffix loop (handles duplicate collectorNames);
  the capture has no duplicate keys so this branch is unobservable here.

## Verifier (adversarial re-decode, 2026-06-16)

VERDICT: FAITHFUL on the in-scope field (the inner `metrics` object). Severity of issues: MINOR.
I independently re-located the code at lines 2224–2253 and re-decoded the constant array at
line 2226 index-by-index, then cross-validated every index against the literal-string sibling
region at 19967–19991 (which already carries plain strings). Both regions agree.

Re-decoded constant array `_0x3413d1`:
`[0]=5 [1]="metrics" [2]="collectorName" [3]="collectors" [4]="getTime" [5]="collect" [6]="length"
 [7]="object" [8]=2 [9]=1 [10]="label" [11]=3 [12]="push" [13]="constructor" [14]="__assign"
 [15]="trys" [16]="sent" [17]=0 [18]="errors" [19]="message" [20]=6 [21]=4`
Matches the decoder's array exactly.

State-machine re-trace (switch on `_0x2fefe1["label"]`):
- case 0: errors=[]; result={metrics:{}}; i=0; collectors=this.collectors; label=1.   ✓
- case 1 (loop test): if !(i<collectors.length) goto 6; c=collectors[i];
  name=c.constructor.collectorName; metrics=result.metrics; start=new Date().getTime(); label=2.  ✓
  (start is captured in the loop-test state, i.e. BEFORE the await — so the delta covers the whole
  `collect()` duration. Decoder's pseudocode places it correctly.)
- case 2: trys.push([2,4,,5]); return [4, c.collect()]  (= await c.collect()).  ✓
  The literal `[2,4,,5]` independently confirms indices [8]=2,[21]=4,[0]=5.
- case 3 (resolved): data=sent(); if ("object" != typeof data) data={};
  if (void 0 !== name) metrics=__assign(__assign({},metrics),{[name]:Date.getTime()-start});
  result=__assign(__assign(__assign({},result),data),{metrics}); goto 5.  ✓
- case 4 (catch): e=sent(); errors.push({collector:name,message:e.message});
  if (void 0 !== name) result=__assign(__assign({},result),
       {metrics:__assign(__assign({},metrics),{[name]:Date.getTime()-start})}); goto 5.  ✓
- case 5: i++; goto 1.  ✓
- case 6: result.errors=errors; return result.  ✓

Confirmed-correct claims:
- Timing = `new Date().getTime()` deltas (epoch-ms, integer, 1 ms resolution), NOT performance.now. ✓
- Key = `collector.constructor.collectorName`; on error the timing entry is still recorded and an
  entry is pushed to errors[]. ✓
- All 14 captured keys exist as real `collectorName` constants in the source (fp2/browser/
  capabilities/gpu/dnt/math/screen/navigator/auto/stealth/subtle/canvas/formdetector/be — the last
  two verified at "formdetector" line 17253 and `["collectorName"]="be"` line 17956). ✓
- 2224 region has NO dedup loop; only the 19967 copy adds the `name-<n>` hasOwnProperty suffix loop. ✓
- Captured value is fully explained: small non-negative whole-ms integers; canvas=57 is the expected
  heavy-render outlier; gpu=3 even with null output because timing wraps the failing WebGL probe;
  key order = collector registration order; values are machine/run dependent (not reproducible
  to exact integers, only in mechanism/shape). ✓

Issues found (all MINOR; none change the inner-metrics result):
1. (in-scope, cosmetic) Source case-3 uses LOOSE `!=` : `"object" != typeof data`. The notes'
   pseudocode wrote strict `!==`. Behaviorally identical because `typeof` always yields a string,
   so no functional impact — but the source operator is `!=`, not `!==`. The `void 0 !== name`
   guards ARE strict in the source and the notes got those right.
2. (OUT-OF-SCOPE, but wrong in this file) The "Unit enum" section is mis-mapped. Source at
   lines 16510–16522 actually defines: 0=Seconds, **1=Microseconds**, 2=Milliseconds,
   3=<euxdz, a separate string-decoded unit name not statically resolved here>, 4=Count.
   The notes claim "3 = Microseconds" — that is WRONG; Microseconds is enum value **1**, and
   value 3 is a different (unresolved) unit. This enum only feeds the OUTER metadata.metrics
   array, so it does not affect the captured inner `metrics` field, but the table here should be
   corrected to: `0=Seconds, 1=Microseconds, 2=Milliseconds, 3=<unresolved>, 4=Count`.
3. (trivial) Header says unit enum "16505–16519" while body says "16510–16519"; actual switch
   bodies are 16510–16522. Cosmetic line-number drift.

Bottom line: the decoder's algorithm for the INNER metrics object is correct and faithfully
explains the capture. The only real (non-cosmetic) error is the unit-enum mapping, which belongs
to the unrelated outer array and does not touch the field under verification.
