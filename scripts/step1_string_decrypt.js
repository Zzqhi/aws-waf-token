// Step 1: string-array decryption for AWS WAF challenge.js
// Scheme: a0_0x4396() string array, a0_0x2aa4(idx[,key]) base64+RC4 decoder,
//   plus a deep chain of wrapper funcs (_0xXXXX) that re-map indices via arithmetic
//   and ultimately call a0_0x2aa4 (directly or through other wrappers).
// Strategy: build a vm sandbox containing the array fn, decoder, rotation IIFE,
//   and ALL simple "return <fn>(...)" wrappers. Then evaluate every CallExpression
//   whose callee is a decoder-family function (transitive closure) using the sandbox,
//   but ONLY when all of its arguments are literals.
const fs = require("fs");
const vm = require("vm");
const parser = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const generate = require("@babel/generator").default;
const t = require("@babel/types");

const SRC = process.argv[2] || "source/original/target.js";
const OUT = process.argv[3] || "intermediate/target_step1.js";

console.log("parsing", SRC, "...");
const code = fs.readFileSync(SRC, "utf8");
const ast = parser.parse(code, { errorRecovery: true });
console.log("parsed.");

const ARRAY_FN = "a0_0x4396";
const DECODER_FN = "a0_0x2aa4";

// --- gather all top-level-ish function declarations that are single-return-call wrappers
//     of form: function NAME(args){ return CALLEE(callargs); }  where CALLEE is an identifier.
// Also gather the array fn and decoder fn source.
let arrayFnSrc = null, decoderFnSrc = null, rotationSrc = null;
const wrapperSrc = new Map();   // name -> source
const wrapperTarget = new Map(); // name -> callee name it returns
const aliasOf = new Map();       // name -> name (for `var X = a0_0x2aa4` style direct aliases)

traverse(ast, {
  FunctionDeclaration(path) {
    const id = path.node.id; if (!id) return;
    const name = id.name;
    if (name === ARRAY_FN) { arrayFnSrc = generate(path.node).code; return; }
    if (name === DECODER_FN) { decoderFnSrc = generate(path.node).code; return; }
    const body = path.node.body.body;
    if (body.length === 1 && t.isReturnStatement(body[0]) && body[0].argument && t.isCallExpression(body[0].argument)) {
      const callee = body[0].argument.callee;
      if (t.isIdentifier(callee)) {
        wrapperSrc.set(name, generate(path.node).code);
        wrapperTarget.set(name, callee.name);
      }
    }
  },
  // direct aliases: var X = a0_0x2aa4 ;  (or = anotherWrapper)
  VariableDeclarator(path) {
    if (t.isIdentifier(path.node.id) && t.isIdentifier(path.node.init)) {
      aliasOf.set(path.node.id.name, path.node.init.name);
    }
  },
  // rotation IIFE
  ExpressionStatement(path) {
    if (rotationSrc) return;
    const src = generate(path.node).code;
    if (src.includes("parseInt") && src.includes(ARRAY_FN) && src.length < 6000) {
      rotationSrc = src;
    }
  },
});
console.log("arrayFn:", !!arrayFnSrc, "decoder:", !!decoderFnSrc, "rotation:", !!rotationSrc);
console.log("wrappers:", wrapperSrc.size, "direct aliases:", aliasOf.size);

// transitive closure: a name is "decoder-family" if it resolves to DECODER_FN
const family = new Set([DECODER_FN]);
function resolves(name, seen) {
  seen = seen || new Set();
  if (family.has(name)) return true;
  if (seen.has(name)) return false; seen.add(name);
  let tgt = wrapperTarget.get(name) || aliasOf.get(name);
  if (!tgt) return false;
  if (resolves(tgt, seen)) { family.add(name); return true; }
  return false;
}
for (const n of wrapperTarget.keys()) resolves(n);
for (const n of aliasOf.keys()) resolves(n);
console.log("decoder-family size:", family.size);

// --- build sandbox: array + decoder + rotation + ALL wrapper sources + alias decls in family
const sandbox = {};
vm.createContext(sandbox);
let boot = arrayFnSrc + "\n" + decoderFnSrc + "\n" + (rotationSrc ? rotationSrc + "\n" : "");
// include every wrapper function source (they reference each other)
for (const src of wrapperSrc.values()) boot += src + "\n";
// include alias declarations for family aliases
for (const [a, b] of aliasOf) if (family.has(a)) boot += `var ${a}=${b};\n`;
vm.runInContext(boot, sandbox, { timeout: 30000 });
console.log("sandbox built.");

function litVal(node) {
  if (t.isNumericLiteral(node) || t.isStringLiteral(node) || t.isBooleanLiteral(node)) return { ok: true, v: node.value };
  if (t.isUnaryExpression(node) && node.operator === "-" && t.isNumericLiteral(node.argument)) return { ok: true, v: -node.argument.value };
  if (t.isNullLiteral(node)) return { ok: true, v: null };
  return { ok: false };
}

let replaced = 0, skipped = 0, failed = 0;
traverse(ast, {
  CallExpression(path) {
    const callee = path.node.callee;
    if (!t.isIdentifier(callee) || !family.has(callee.name)) return;
    const fn = sandbox[callee.name];
    if (typeof fn !== "function") { failed++; return; }
    const args = [];
    for (const a of path.node.arguments) {
      const lv = litVal(a);
      if (!lv.ok) { skipped++; return; }
      args.push(lv.v);
    }
    let val;
    try { val = fn.apply(null, args); } catch (e) { failed++; return; }
    if (typeof val === "string") {
      path.replaceWith(t.stringLiteral(val));
      replaced++;
    } else { failed++; }
  },
});
console.log("replaced", replaced, "skipped(non-literal args)", skipped, "failed", failed);

// strip extra on remaining literals
traverse(ast, {
  NumericLiteral(p){ delete p.node.extra; },
  StringLiteral(p){ delete p.node.extra; },
});

const out = generate(ast, { compact: false, jsescOption: { minimal: true } }).code;
fs.writeFileSync(OUT, out);
console.log("wrote", OUT, out.length, "bytes");
