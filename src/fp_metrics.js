// AWS WAF "Zoey" — metrics collector reproduction
// Source: intermediate/target_step1.js lines 2224-2253 (inner per-collector metrics object)
//         + lines 16421-16430 / 16510-16519 (outer {name,value,unit} metadata + unit enum)
//
// IMPORTANT: the per-collector metrics values are pure WALL-CLOCK TIMINGS
// (new Date().getTime() deltas, whole milliseconds). They are machine/run dependent
// and CANNOT be reproduced to exact captured values. This module reproduces the
// ALGORITHM/STRUCTURE, not specific numbers.

// ---- Inner metrics object ----------------------------------------------------
// Run an array of collectors and return { ...mergedData, metrics:{name:elapsedMs}, errors:[] }.
// `collectors` = array of objects each having: .collect() (sync or Promise) and
//   .constructor.collectorName (string). Mirrors the original exactly, incl. the
//   "record elapsed even on error" behaviour and the typeof!=='object' -> {} guard.
async function collectWithMetrics(collectors) {
  const errors = [];
  let result = { metrics: {} };

  for (let i = 0; i < collectors.length; i++) {
    const collector = collectors[i];
    const name = collector.constructor.collectorName;
    let metrics = result.metrics;
    const start = new Date().getTime();            // ms epoch, matches source (NOT performance.now)
    try {
      let data = await collector.collect();
      if (typeof data !== 'object') data = {};
      if (name !== undefined) {
        metrics = Object.assign({}, metrics, { [name]: new Date().getTime() - start });
      }
      result = Object.assign({}, result, data, { metrics });
    } catch (e) {
      errors.push({ collector: name, message: e && e.message });
      if (name !== undefined) {
        result = Object.assign({}, result, {
          metrics: Object.assign({}, metrics, { [name]: new Date().getTime() - start })
        });
      }
    }
  }
  result.errors = errors;
  return result;
}

// ---- Outer metadata.metrics array -------------------------------------------
// Unit enum from lines 16510-16519 (note: stringified when emitted).
const MetricUnit = Object.freeze({
  Seconds: 0,
  Milliseconds: 2,
  Microseconds: 3,
  Count: 4,
});

// _0xbaa0e6: builds one entry for the outer solution_metadata.metrics array.
// unit is String()-ified, so the wire shows "2" / "4" etc.
function makeMetric(name, value, unit) {
  return { name: String(name), value: value, unit: String(unit) };
}

// ---- Convenience: synthesize a plausible inner metrics object ----------------
// Used only when you do not run the real collectors but still need a well-formed,
// believable object (canvas is by far the slowest; everything else ~0-3 ms).
function synthesizeMetrics(order) {
  const names = order || [
    'fp2', 'browser', 'capabilities', 'gpu', 'dnt', 'math', 'screen',
    'navigator', 'auto', 'stealth', 'subtle', 'canvas', 'formdetector', 'be'
  ];
  const out = {};
  for (const n of names) {
    if (n === 'canvas') out[n] = 40 + Math.floor(Math.random() * 40); // heavy render
    else out[n] = Math.floor(Math.random() * 4);                       // 0-3 ms
  }
  return out;
}

module.exports = { collectWithMetrics, MetricUnit, makeMetric, synthesizeMetrics };
