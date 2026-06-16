# automation collector — fully decoded (static, 2026-06-16)

Source: `intermediate/target_step1.js` lines **2538–2573** (collector class), with the
core `containsProperties` filter at **2544–2547** and the scanned-key class-static lists
defined at **2572**. Local constant arrays: `_0x3329e0` (line 2540) and `_0x20d799` (line 2553).

Decoded `collectorName = "auto"` (matches `metrics.auto` key in the capture).

## Output shape
```json
{"automation":{
  "wd":{"properties":{"document":[...], "window":[...], "navigator":[...]}},
  "phantom":{"properties":{"window":[...]}}
}}
```

## The scan function — `containsProperties(obj, list)`  (line 2544-2547)
```js
containsProperties = function(obj, list){
  return list.filter(function(name){
    return void 0 !== obj[name] && !!obj[name];   // defined AND truthy
  });
};
```
For each candidate property name it keeps the name only if `obj[name] !== undefined`
**and** `obj[name]` is **truthy** (`!!obj[name]`). The returned array therefore lists
exactly which automation-marker properties are present-and-truthy on that host object.

## EXACT scanned-key lists (decoded from the constant array, not eyeballed)

`wd.properties.document` ← scans `document` with **WEBDRIVER_DOCUMENT_PROPERTIES** (16 keys):
```
webdriver
__driver_evaluate
__webdriver_evaluate
__selenium_evaluate
__fxdriver_evaluate
__driver_unwrapped
__webdriver_unwrapped
__selenium_unwrapped
__fxdriver_unwrapped
__webdriver_script_fn
_Selenium_IDE_Recorder
_selenium
calledSelenium
$cdc_asdjflasutopfhvcZLmcfl_
$chrome_asyncScriptInfo
__$webdriverAsyncExecutor
```

`wd.properties.window` ← scans `window` with **WEBDRIVER_WINDOW_PROPERTIES** (8 keys):
```
webdriver
__webdriverFunc
domAutomation
domAutomationController
__lastWatirAlert
__lastWatirConfirm
__lastWatirPrompt
_WEBDRIVER_ELEM_CACHE
```

`wd.properties.navigator` ← scans `navigator` with **WEBDRIVER_NAVIGATOR_PROPERTIES** (1 key):
```
webdriver
```

`phantom.properties.window` ← scans `window` with **PHANTOM_WINDOW_PROPERTIES** (2 keys):
```
_phantom
callPhantom
```

## Generator/return plumbing
The collector is a class (TS `__extends` of a base, line 2544 `(0,..__extends)(...)`).
`collectData()` is a `__awaiter`/`__generator` async method that returns the tuple
`[2, {automation:{...}}]` — i.e. it resolves to the object above. The `2` is the generator
"return" opcode (`_0x20d799[4] === 2`), not part of the fingerprint.

## Does it explain the captured value?
Capture:
```json
{"wd":{"properties":{"document":[],"window":[],"navigator":["webdriver"]}},
 "phantom":{"properties":{"window":[]}}}
```
YES — fully consistent:
- `navigator:["webdriver"]` → on the captured (automated) browser `navigator.webdriver === true`,
  which is defined and truthy, so the filter keeps `"webdriver"`. The single-element navigator
  list `["webdriver"]` is exactly WEBDRIVER_NAVIGATOR_PROPERTIES, so the only possible non-empty
  result is `["webdriver"]`. Matches.
- `document:[]`, `window:[]` (wd) → none of those Selenium/WebDriver/Watir marker props were
  present-and-truthy on document or window in the captured env.
- `phantom.window:[]` → neither `_phantom` nor `callPhantom` present. Matches.

This is consistent with the top-level `webDriver:true` in the same capture (that field is the
separate `navigator.webdriver` boolean probe at line 2493).

## Reproducibility
Fully reproducible — it is pure property-existence/truthiness scanning of document/window/navigator.
Reproduction: `src/fp_automation.js`. On a clean (non-automated) browser this yields all-empty
arrays; under Selenium/CDP it surfaces whichever markers leak (e.g. `navigator.webdriver`).

## Verifier

Independently re-located and re-decoded (static, constant-array index substitution via
Python, not eyeballing). **VERDICT: FAITHFUL — no errors found. Confidence: high.**

Collector class: lines **2538–2573**. Constant arrays `_0x3329e0` (line 2540) and the
in-method `_0x20d799` (line 2553) match the notes. Filter at **2545–2547**, static lists
assigned at **2572**, collectData generator at 2548–2571.

Re-decoded all four static lists by parsing `_0x3329e0` and substituting the index lists
from line 2572 — every key and **order** matches the notes exactly:
- `WEBDRIVER_DOCUMENT_PROPERTIES` (key idx 34) = 16 keys, indices [30,19,26,23,5,20,18,10,35,22,36,12,3,24,11,4] ✓
- `WEBDRIVER_WINDOW_PROPERTIES` (key idx 7) = 8 keys, indices [30,16,32,13,14,29,37,9] ✓
- `WEBDRIVER_NAVIGATOR_PROPERTIES` (key idx 25) = 1 key [30]="webdriver" ✓
- `PHANTOM_WINDOW_PROPERTIES` (key idx 15) = 2 keys [1,8]=_phantom,callPhantom ✓
- `collectorName` (key idx 21) = value idx 31 = "auto" ✓

Scan→list binding (from `_0x20d799` in collectData) re-verified independently:
document→DOCUMENT, window→WINDOW, navigator→NAVIGATOR, phantom.window→PHANTOM. ✓

Filter logic (line 2546) is literally `void 0 !== obj[name] && !!obj[name]`. The `!==`
is strict (no == trap); `!!` = truthy. Notes' "defined AND truthy" is exact. (Minor non-issue:
the `void 0 !==` term is logically redundant given `!!`, but the source has both and the
notes faithfully reproduce both — no functional difference.) No signed/unsigned concern here
(pure boolean filtering, no arithmetic). The `2` in the return tuple is the `__generator`
return opcode (`_0x20d799[4]`), correctly excluded from output — confirmed.

Decoys correctly ignored: array index 6 (`bAmazonDocument`), 37 (`0`), 38 (`34090`) appear
in `_0x3329e0` but are **never referenced** in the class body; the decoder rightly omitted
`bAmazonDocument` from all lists. No invented property names.

Captured value explained: `navigator:["webdriver"]` is the ONLY possible non-empty result
for the 1-element NAVIGATOR list, and matches the top-level `webDriver:true` probe. Note
WINDOW list also contains `webdriver` at index 0, but `window.webdriver` is not truthy in the
captured env (only `navigator.webdriver`), so `window:[]` — internally consistent. All
empties consistent with a non-Selenium/non-Phantom CDP-automated Chrome. Fully explains
`{"wd":{"properties":{"document":[],"window":[],"navigator":["webdriver"]}},"phantom":{"properties":{"window":[]}}}`.
