// AWS WAF "Zoey" automation collector — faithful reproduction.
// Decoded from intermediate/target_step1.js lines 2538-2573.
// Output matches: signals[0].Zoey ... "automation": { wd:{...}, phantom:{...} }
//
// Scan rule (line 2544-2547): keep a property name iff
//   obj[name] !== undefined && !!obj[name]   (defined AND truthy)

(function () {
  // WEBDRIVER_DOCUMENT_PROPERTIES (16) — scanned on document
  var WEBDRIVER_DOCUMENT_PROPERTIES = [
    "webdriver",
    "__driver_evaluate",
    "__webdriver_evaluate",
    "__selenium_evaluate",
    "__fxdriver_evaluate",
    "__driver_unwrapped",
    "__webdriver_unwrapped",
    "__selenium_unwrapped",
    "__fxdriver_unwrapped",
    "__webdriver_script_fn",
    "_Selenium_IDE_Recorder",
    "_selenium",
    "calledSelenium",
    "$cdc_asdjflasutopfhvcZLmcfl_",
    "$chrome_asyncScriptInfo",
    "__$webdriverAsyncExecutor"
  ];

  // WEBDRIVER_WINDOW_PROPERTIES (8) — scanned on window
  var WEBDRIVER_WINDOW_PROPERTIES = [
    "webdriver",
    "__webdriverFunc",
    "domAutomation",
    "domAutomationController",
    "__lastWatirAlert",
    "__lastWatirConfirm",
    "__lastWatirPrompt",
    "_WEBDRIVER_ELEM_CACHE"
  ];

  // WEBDRIVER_NAVIGATOR_PROPERTIES (1) — scanned on navigator
  var WEBDRIVER_NAVIGATOR_PROPERTIES = ["webdriver"];

  // PHANTOM_WINDOW_PROPERTIES (2) — scanned on window
  var PHANTOM_WINDOW_PROPERTIES = ["_phantom", "callPhantom"];

  function containsProperties(obj, list) {
    return list.filter(function (name) {
      return void 0 !== obj[name] && !!obj[name];
    });
  }

  function collectAutomation() {
    var doc = (typeof document !== "undefined") ? document : {};
    var win = (typeof window !== "undefined") ? window : {};
    var nav = (typeof navigator !== "undefined") ? navigator : {};
    return {
      automation: {
        wd: {
          properties: {
            document: containsProperties(doc, WEBDRIVER_DOCUMENT_PROPERTIES),
            window: containsProperties(win, WEBDRIVER_WINDOW_PROPERTIES),
            navigator: containsProperties(nav, WEBDRIVER_NAVIGATOR_PROPERTIES)
          }
        },
        phantom: {
          properties: {
            window: containsProperties(win, PHANTOM_WINDOW_PROPERTIES)
          }
        }
      }
    };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      collectAutomation: collectAutomation,
      containsProperties: containsProperties,
      WEBDRIVER_DOCUMENT_PROPERTIES: WEBDRIVER_DOCUMENT_PROPERTIES,
      WEBDRIVER_WINDOW_PROPERTIES: WEBDRIVER_WINDOW_PROPERTIES,
      WEBDRIVER_NAVIGATOR_PROPERTIES: WEBDRIVER_NAVIGATOR_PROPERTIES,
      PHANTOM_WINDOW_PROPERTIES: PHANTOM_WINDOW_PROPERTIES
    };
  } else if (typeof window !== "undefined") {
    window.collectAutomation = collectAutomation;
  }
})();
