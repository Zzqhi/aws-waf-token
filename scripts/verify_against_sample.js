// Verify the recovered crypto reproduces the real captured sample.
const fs = require("fs");
const ref = require("../src/build_present.reference.js");

const meta = JSON.parse(fs.readFileSync(__dirname + "/../captures/mp_verify_metadata.json", "utf8"));
const present = meta.signals[0].value.Present;

// 1. decrypt real Present with the hardcoded key
const dec = ref.decryptPresent(present);
console.log("[1] decrypt real Present with HARDCODED_KEY:", dec.json.length, "bytes json, checksum prefix =", dec.checksum);

// 2. checksum prefix must equal CRC32 of the json
const cs = ref.checksumHex(dec.json);
console.log("[2] CRC32(json) =", cs, "| prefix in plaintext =", dec.checksum, "| metadata.checksum =", meta.checksum,
  "->", cs === dec.checksum && cs === meta.checksum ? "MATCH" : "MISMATCH");

// 3. re-encrypt the same json and round-trip
const fp = JSON.parse(dec.json);
const built = ref.buildPresent(fp, dec.identifier);
const re = ref.decryptPresent(built.present);
console.log("[3] round-trip re-encrypt+decrypt:", re.json === dec.json && re.checksum === dec.checksum ? "OK" : "FAIL");

// 4. bandwidth sizes
console.log("[4] bandwidthSize(1..5):", [1,2,3,4,5].map(ref.bandwidthSize).join(", "));
console.log("    solution_data(difficulty=1) bytes:", Buffer.from(ref.buildBandwidthSolution(1), "base64").length,
  "all-zero:", Buffer.from(ref.buildBandwidthSolution(1), "base64").every(b => b === 0));
