// Reference implementation of AWS WAF aws-waf-token mp_verify crypto, recovered from challenge.js.
// Verified against the real captured sample (captures/mp_verify_metadata.json).
//
// Pipeline for the Zoey.Present signal:
//   1. Collect fingerprint object  -> jsonStr = JSON.stringify(fp)
//   2. checksum = CRC32_IEEE_hex_uppercase(utf8(jsonStr))   (8 hex chars)
//   3. plaintext = checksum + "#" + jsonStr
//   4. iv = 12 random bytes
//   5. (tag, ct) = AES-256-GCM(key = HARDCODED_KEY, iv, plaintext)
//   6. Present = identifier + "::" + base64(iv) + "::" + hex(tag) + "::" + hex(ct)
//      For Zoey, identifier == "" so Present == base64(iv)::hex(tag)::hex(ct)
//   The same `checksum` value (step 2) is also placed in metadata.checksum (uppercase hex).
//
// KEY SOURCE: hardcoded 32-byte (AES-256) constant literal in challenge.js. NOT derived from /inputs.
const crypto = require("crypto");

const HARDCODED_KEY = Buffer.from(
  "6f71a512b1e035eaab53d8be73120d3fb68a0ca346b9560aab3e5cdf753d5e98",
  "hex"
); // 32 bytes, AES-256-GCM

// CRC32 (IEEE 802.3 polynomial 0xEDB88320), init 0xFFFFFFFF, final XOR 0xFFFFFFFF.
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function checksumHex(jsonStr) {
  return crc32(Buffer.from(jsonStr, "utf8")).toString(16).toUpperCase().padStart(8, "0");
}

function buildPresent(fingerprintObj, identifier = "") {
  const jsonStr = JSON.stringify(fingerprintObj);
  const cs = checksumHex(jsonStr);
  const plaintext = cs + "#" + jsonStr;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", HARDCODED_KEY, iv);
  const ct = Buffer.concat([c.update(plaintext, "utf8"), c.final()]);
  const tag = c.getAuthTag();
  const present =
    identifier + "::" + iv.toString("base64") + "::" + tag.toString("hex") + "::" + ct.toString("hex");
  return { present, checksum: cs };
}

function decryptPresent(present) {
  const parts = present.split("::");
  const [identifier, ivB64, tagHex, ctHex] =
    parts.length === 4 ? parts : ["", parts[0], parts[1], parts[2]];
  const d = crypto.createDecipheriv("aes-256-gcm", HARDCODED_KEY, Buffer.from(ivB64, "base64"));
  d.setAuthTag(Buffer.from(tagHex, "hex"));
  const out = Buffer.concat([d.update(Buffer.from(ctHex, "hex")), d.final()]).toString("utf8");
  const sep = out.indexOf("#");
  return { identifier, checksum: out.slice(0, sep), json: out.slice(sep + 1) };
}

// NetworkBandwidth solution_data (zero-filled buffer, base64).
function bandwidthSize(difficulty) {
  switch (difficulty) {
    case 1: return 1024;
    case 2: return 10 * 1024;
    case 3: return 100 * 1024;
    case 4: return 1048576;
    case 5: return 10 * 1048576;
    default: return undefined;
  }
}
function buildBandwidthSolution(difficulty) {
  const n = bandwidthSize(difficulty);
  if (n === undefined) throw new Error("unsupported difficulty " + difficulty);
  return Buffer.alloc(n).toString("base64"); // ArrayBuffer(n) is zero-filled
}

module.exports = { HARDCODED_KEY, crc32, checksumHex, buildPresent, decryptPresent, bandwidthSize, buildBandwidthSolution };
