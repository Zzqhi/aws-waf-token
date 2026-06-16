'use strict';
/*
 * AWS WAF "Zoey" — stealth collector reproduction.
 * Decoded from intermediate/target_step1.js lines 1545-1632.
 *
 * Output shape (only when window.chrome is truthy; else {} is emitted):
 *   { t1, t2, i, mte, mtd }
 * Captured real value (Chrome 146, booking.com): {t1:0,t2:0,i:1,mte:0,mtd:false}
 *
 * IMPORTANT: this file MUST run in strict mode ('use strict' above) for `i`
 * to reproduce as 1 (the original module is strict). In sloppy mode `i` would be 0.
 *
 * Probe semantics (1/true = evasion detected), EXCEPT `i` where 1 = normal strict-mode.
 */

// --- t1, t2: chrome.csi()/chrome.loadTimes() must NOT read a booby-trapped
//             performance.timing.navigationStart getter. ---
function detectTimerEvasions() {
  var chrome = window.chrome;
  if (!chrome) return [0, 0];
  try {
    var hit = 0;
    var saved = window.performance.timing.navigationStart;
    Object.defineProperty(window.performance.timing, 'navigationStart', {
      enumerable: true,
      configurable: true,
      get: function () { hit = 1; return saved; }
    });
    chrome.csi();          // does it touch the trap?
    var t1 = hit;
    hit = 0;
    chrome.loadTimes();    // does it touch the trap?
    var t2 = hit;
    return [t1, t2];
  } catch (e) {
    return [0, 0];
  }
}

// --- i: writing to a getter-only `srcdoc` accessor must throw in strict mode. ---
function detectIframeEvasion() {
  try {
    var el = document.createElement('IFRAME');
    Object.defineProperty(el, 'srcdoc', {
      configurable: false,
      get: function () { return ''; }
    });
    el.srcdoc = 'foo';     // strict mode: TypeError (no setter) -> caught -> 1
    return 0;              // silent success => property semantics tampered
  } catch (e) {
    return 1;
  }
}

// --- mte: native canPlayType lenient-coerces a non-string arg without throwing. ---
function detectMediaTypeEvasion() {
  try {
    var el = document.createElement('AUDIO');
    if (el) { el.canPlayType({ length: 1 }); return 0; }
    return 0;
  } catch (e) {
    return 1;             // spoofed/strict canPlayType throws on object arg
  }
}

// --- mtd: <video>.canPlayType "probably" verdict must agree with
//          MediaSource.isTypeSupported for the same H.264 codec. ---
function detectMediaTypeDiscrepancy() {
  var codec = 'video/mp4; codecs="avc1.42E01E"';
  try {
    return ('probably' === document.createElement('VIDEO').canPlayType(codec))
           !== MediaSource.isTypeSupported(codec);
  } catch (e) {
    return false;
  }
}

function collectStealth() {
  if (!window.chrome) return {};   // collector omits stealth on non-Chromium
  var tev = detectTimerEvasions();
  return {
    t1: tev[0],
    t2: tev[1],
    i: detectIframeEvasion(),
    mte: detectMediaTypeEvasion(),
    mtd: detectMediaTypeDiscrepancy()
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    collectStealth: collectStealth,
    detectTimerEvasions: detectTimerEvasions,
    detectIframeEvasion: detectIframeEvasion,
    detectMediaTypeEvasion: detectMediaTypeEvasion,
    detectMediaTypeDiscrepancy: detectMediaTypeDiscrepancy
  };
}
</content>
