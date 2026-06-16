# Reference Solver Analysis — aws-waf-token

Cross-referenced against our capture in `../notes/protocol-map.md` (booking.com, 2026-06-16).

Sources studied (raw GitHub, fetched 2026-06-16):
- **xKiian/awswaf** — Go (`internal/aws/*.go`) + Python port (`python/awswaf/*.py`). Files: `crypto.go`, `pow.go`, `fingerprint.go`, `aws.go`, `structs.go`, `main.go`; `python/awswaf/{aws,crypto,fingerprint,verify}.py`; assets `deobf.js`, `webgl.json`.
- **neiii/aws-waf-solver** — Python (`waf/{crypto,signal,solver,metrics}.py`, `webgl.json`); deobf artifacts in `deobf/`. Explicitly names booking.com and handles all three challenge types. **This is the more complete reference** — its `solver.py` contains the NetworkBandwidth + multipart code that xKiian splits across files we couldn't fully extract.

> NOTE on fidelity: code below is quoted from WebFetch renderings of the raw files. The crypto/PoW/checksum literals (key, scrypt params, CRC, format strings) were re-fetched verbatim and are reliable. A couple of structural blocks (xKiian `aws.go` multipart) could not be extracted verbatim — flagged inline.

---

## 1. NetworkBandwidth — solution_data

neiii `waf/solver.py`:
```python
BWDTH_SIZES = {1: 1024, 2: 10240, 3: 102400, 4: 1048576, 5: 10485760}

def _solve_bandwidth(difficulty: int) -> str:
    sz = BWDTH_SIZES.get(difficulty)
    if not sz:
        return base64.b64encode(b"\x00" * 1024).decode()
    return base64.b64encode(b"\x00" * sz).decode()
```
- solution_data = base64 of `sz` **null bytes**, where `sz` is a fixed lookup by `difficulty` (1→1KB … 5→10MB). It is an *upload-bandwidth proof*: the server measures how fast you POST the blob.
- `solution` field in metadata is `None` for this type.
- Endpoint for this type = **`mp_verify`** (multipart). PoW types use `verify`.

**Cross-ref vs capture:** MATCHES qualitatively — our capture had difficulty=1 and a `solution_data` of "a large run of zero bytes, base64, ~6KB" with `solution: null`. base64(1024 zero bytes) = 1368 chars ≈ ~1.4KB encoded text; our note said "~6KB" which is in the same ballpark but **not an exact match to the 1024-byte table entry**. FLAG: verify the exact byte count of our captured blob against the 1024 value — the size table may have rotated, or our "~6KB" estimate was loose. The *mechanism* (zero bytes ∝ difficulty, base64) is confirmed by both.

---

## 2. HashcashScrypt and SHA256 proof-of-work

### Leading-zero check (difficulty = number of leading zero BITS of the digest)
xKiian `pow.go`:
```go
func checkDigest(digest []byte, difficulty int) bool {
    full := difficulty / 8
    rem  := difficulty % 8
    for i := 0; i < full; i++ {
        if digest[i] != 0x00 { return false }
    }
    if rem != 0 && bits.LeadingZeros8(digest[full]) < rem { return false }
    return true
}
```
neiii equivalent counts bits: `for b in h: if b == 0: z += 8 ...` until first 1-bit.

### SHA256 PoW
xKiian `pow.go`:
```go
func HashPoW(challengeInput, checksum string, difficulty int) (string, error) {
    combined := []byte(challengeInput + checksum)
    for nonce := 0; ; nonce++ {
        data := append(combined, []byte(strconv.Itoa(nonce))...)
        digest := sha256.Sum256(data)
        if checkDigest(digest[:], difficulty) { return strconv.Itoa(nonce), nil }
    }
}
```
neiii: `hashlib.sha256((challenge_input + checksum).encode() + str(n).encode()).digest()`.

- **Hashed:** `challenge_input + checksum + decimal_nonce` (all ASCII concatenated).
- **`challenge_input`** = the raw base64 `challenge.input` string (NOT the decoded JSON).
- **`checksum`** = our 8-hex-uppercase value (see item 4).
- **`solution`** = the winning nonce **as a decimal string** (`strconv.Itoa(nonce)`).

### HashcashScrypt PoW
xKiian `pow.go`:
```go
func ComputeScryptNonce(challengeInput, checksum string, difficulty int) (string, error) {
    combined := challengeInput + checksum
    salt := checksum
    memory := 128
    for nonce := 0; ; nonce++ {
        input := fmt.Sprintf("%s%d", combined, nonce)
        resultHex, _ := ScryptFunc(input, salt, memory)   // scrypt.Key([]byte(input),[]byte(salt),memory,8,1,16)
        result, _ := hex.DecodeString(resultHex)
        if checkDigest(result, difficulty) { return strconv.Itoa(nonce), nil }
    }
}
```
neiii `solver.py`:
```python
combined = challenge_input + checksum
salt = checksum.encode()
for n in range(100000000):
    if _check_zeros(pyscrypt.hash(f"{combined}{n}".encode(), salt, memory, 8, 1, 32), difficulty):
        return str(n)
```
- **scrypt params:** N = `memory` (xKiian hardcodes 128; neiii takes `memory` from the challenge — see below), r=8, p=1.
- **dkLen MISMATCH:** xKiian uses **16**, neiii uses **32**. One of these is wrong/stale. Resolve from the real challenge.js. `checkDigest` only reads the first `difficulty/8` bytes so for small difficulty both "work", but the server validates the full digest, so dkLen matters.
- **N source MISMATCH:** xKiian hardcodes N=128; neiii passes `memory` parsed per-challenge. The decoded `challenge.input` JSON (we saw `version/ubid/attempt_id/create_time/difficulty/challenge_type`) likely carries a `memory`/cost field for scrypt challenges — **we have not captured a HashcashScrypt sample**, so the N value and dkLen are UNVERIFIED against our protocol.
- **input/salt:** plaintext = `challenge_input + checksum + nonce`; **salt = checksum**. Solution = decimal nonce string.

**Cross-ref vs capture:** Our capture was NetworkBandwidth only, with `solution: null`. We have **no PoW sample**, so the algorithm here is taken entirely from the references and is **UNVERIFIED**. The structure (solution = decimal nonce string placed in `solution_metadata.solution`) is consistent with our schema's `"solution": null /* PoW types should have value */` note. FLAG: capture a HashcashScrypt/SHA256 challenge to confirm dkLen (16 vs 32), N source, and the exact concatenation order.

---

## 3. Fingerprint / "signals" (Zoey / Present) construction + AES-GCM

### Encryption (both repos identical)
neiii `waf/crypto.py`:
```python
KEY = bytes.fromhex("6f71a512b1e035eaab53d8be73120d3fb68a0ca346b9560aab3e5cdf753d5e98")

def encrypt(plaintext: str) -> str:
    iv  = os.urandom(12)
    ct  = AESGCM(KEY).encrypt(iv, plaintext.encode(), None)
    tag = ct[-16:]
    enc = ct[:-16]
    return f"{base64.b64encode(iv).decode()}::{tag.hex()}::{enc.hex()}"
```
xKiian `crypto.go` is byte-identical logic: `var key,_ = hex.DecodeString("6f71a512b1e035eaab53d8be73120d3fb68a0ca346b9560aab3e5cdf753d5e98")`, 12-byte random IV, GCM Seal, output `base64(iv)::hex(tag)::hex(ct)`.

### ★ AES KEY SOURCE — ANSWER
**The key is a HARDCODED 32-byte (AES-256) constant, NOT derived from /inputs and NOT per-session.**
Both independent references hardcode the *same* hex:
`6f71a512b1e035eaab53d8be73120d3fb68a0ca346b9560aab3e5cdf753d5e98`
- IV/nonce = 12 random bytes per encryption.
- No AAD (`None`/`nil`).
- Output format `b64(iv) :: hex(tag) :: hex(ct)` — exactly matches our captured Zoey.Present format (`b64(12B) :: hex(16B) :: hex(ct)`).

### Plaintext = checksum-prefixed fingerprint JSON
xKiian `fingerprint.go` (GetFP):
```go
crc := crc32.ChecksumIEEE(payload)            // payload = json of fingerprint
buf := <crc as 4 bytes>
checksum := []byte(strings.ToUpper(hex.EncodeToString(buf)))
result := append(checksum, '#')
result = append(result, payload...)
encrypted, _ := Encrypt(payload)              // see note below
```
neiii `waf/signal.py` + `crypto.py`:
```python
def encode(obj: dict) -> str:
    raw = json.dumps(obj, separators=(",", ":"))
    crc = binascii.crc32(raw.encode()) & 0xFFFFFFFF
    return f"{crc:08X}#{raw}"
# then encrypt(encode(fp)) -> Zoey.Present
```
- **Plaintext encrypted into Zoey.Present = `"<CRC32 8-hex-upper>#<fingerprint-JSON>"`** (neiii). The `#` joins checksum and the compact JSON.
  - ⚠ xKiian's snippet builds `result = checksum#payload` but the extracted line calls `Encrypt(payload)` (payload only). This looks like an extraction artifact / bug in the snippet; the consistent design (and neiii) is to encrypt the `checksum#json` form. FLAG as low-confidence on xKiian; trust neiii.

### Fingerprint fields (from neiii `signal.py` / xKiian `fingerprint.go`)
`build_signal(site, fp_metrics, ua)` produces a dict with:
- `userAgent`, `location` (= site URL, e.g. booking.com)
- `plugins`, `screenInfo`, `gpu` (vendor/model/WebGL extensions from `webgl.json`)
- `canvas` (hash + 0–255 histogram bins, partly randomized)
- `math` (trig values), `capabilities` (CSS / JS feature / crypto support flags + elapsed time)
- `automation` (empty webdriver/phantom property lists), `stealth`, `crypto` boolean flags
- timing start/end ms, a generated UUID
- Both repos ship a `webgl.json` dataset of plausible GPU/extension values.

**Cross-ref vs capture:** Encryption scheme (AES-256-GCM, 12B IV, 16B tag, `::` format), the **hardcoded key**, and the Zoey/Present signal shape `signals:[{"name":"Zoey","value":{"Present": <enc>}}]` ALL MATCH our captured metadata exactly. The `checksum#json` plaintext is consistent with our 8-hex `checksum` field appearing *also* at top level (see item 4). **Caveat:** the *exact* fingerprint field list is what AWS rotates most aggressively; the references' field set should be treated as plausible-but-likely-partially-stale until validated against the live challenge.js. We have not decrypted our own captured Present blob to confirm field names.

---

## 4. Checksum algorithm

```python
crc = binascii.crc32(raw.encode()) & 0xFFFFFFFF   # raw = compact JSON
checksum = f"{crc:08X}"                            # 8 hex chars, UPPERCASE
```
xKiian: `crc32.ChecksumIEEE(payload)` → `strings.ToUpper(hex.EncodeToString(...))`.
- **Algorithm = CRC32 / IEEE 802.3 polynomial (0xEDB88320 reflected)** — the standard `crc32` both languages provide.
- **Computed over the compact (no-spaces) fingerprint JSON bytes.**
- **Formatted as 8 uppercase hex chars.**
- The same value is (a) prepended as `CHECKSUM#json` inside the AES plaintext AND (b) placed at top level in `solution_metadata.checksum` (and fed into the PoW hash input, item 2).

**Cross-ref vs capture:** Our capture's `checksum:"9B5D7B9A"` is exactly 8 uppercase hex — MATCHES the CRC32-IEEE / `%08X` format. We could not independently recompute it (would require the exact captured fingerprint JSON), but format and our prior "疑 CRC32" guess are CONFIRMED by both references. FLAG: the **coverage** (over the fingerprint JSON, not over the whole metadata) is the references' claim — plausible and consistent, but verify by recomputing CRC32 over a decrypted Present plaintext.

---

## 5. /inputs request and /mp_verify multipart body + token parse

### /inputs
neiii: `GET {chal_url}/inputs?client=browser` with cookies + browser headers.
xKiian: `GET https://{Host}/inputs?client=browser`, `user-agent` + sec headers.
Response parsed into `{challenge:{input,hmac,region}, challenge_type, difficulty}` — matches our capture. `challenge` is echoed back verbatim.

### /mp_verify multipart (neiii `solver.py`, the complete version)
```python
def _build_multipart(domain, challenge, solution_data, checksum, encrypted, metrics,
                     existing_token=None, goku_props=None):
    meta = {
        "challenge": challenge,
        "solution": None,                                          # nonce string for PoW types
        "signals": [{"name": "Zoey", "value": {"Present": encrypted}}],
        "checksum": checksum,
        "existing_token": existing_token,
        "client": "Browser",
        "domain": domain,
        "metrics": metrics,
        # "goku_props": goku_props   # conditional / newer field
    }
    boundary = "----WebKitFormBoundary" + "".join(random.choices(<alnum>, k=16))
    parts = [
      f'--{boundary}\r\nContent-Disposition: form-data; name="solution_data"\r\n\r\n{solution_data}',
      f'--{boundary}\r\nContent-Disposition: form-data; name="solution_metadata"\r\n\r\n{json.dumps(meta)}',
      f'--{boundary}--\r\n',
    ]
    body = "\r\n".join(parts)
    ct = f"multipart/form-data; boundary={boundary}"
    return body, ct
```
- Two form fields: **`solution_data`** (item 1/2 output) and **`solution_metadata`** (the JSON above).
- For PoW types `meta["solution"]` = the nonce decimal string; endpoint = `verify` (NOT `mp_verify`). For NetworkBandwidth `solution` = None, endpoint = `mp_verify`.

### Token parse
```python
result = await _do_verify(...); token = result.get("token")
```
xKiian Go: `json.NewDecoder(resp.Body).Decode(&out); return out.Token`. Both just read `token` from the JSON response.

**Cross-ref vs capture:** The `solution_metadata` dict matches our captured schema field-for-field: `challenge / solution(null) / signals[Zoey.Present] / checksum / existing_token(null) / client:"Browser" / domain:"booking.com" / metrics`. Two notable points:
- We captured `client:"Browser"` and that matches neiii's literal `"Browser"`. (xKiian Go used `"Browser"` too in BuildPayload.)
- **`goku_props`** appears in neiii as a conditional/newer field — we did NOT see it in our capture; it may be a rotation we haven't triggered, or specific to certain accounts/sites. FLAG as a possible newer addition.
- **Endpoint routing:** references use `verify` for PoW vs `mp_verify` for NetworkBandwidth. Our capture only exercised `mp_verify` (NetworkBandwidth). The note about "two mp_verify calls" in our capture is NOT explained by these references (they send one per challenge) — likely a multi-token-domain or retry behavior to investigate separately. FLAG.

---

## Summary: MATCH vs DIFFER

| Item | Reference finding | vs our capture |
|---|---|---|
| AES-GCM key | **Hardcoded** AES-256 const `6f71a512…5d5e98` (both repos) | Format MATCHES; key value UNVERIFIED against live (likely stale — AWS rotates) |
| Zoey.Present format | `b64(iv12)::hex(tag16)::hex(ct)`, no AAD | MATCHES exactly |
| Plaintext | `CRC32(json)#json` then encrypt | Consistent; not yet decrypted to confirm |
| Checksum | CRC32-IEEE over compact JSON, 8 hex UPPER | Format MATCHES (`9B5D7B9A`); coverage unverified |
| NetworkBandwidth | base64 of N zero bytes, N from difficulty table (1→1024) | Mechanism MATCHES; exact byte count vs our "~6KB" needs verification |
| SHA256 PoW | sha256(input+checksum+nonce), difficulty=leading zero bits, solution=nonce str | UNVERIFIED (no PoW sample captured) |
| HashcashScrypt | scrypt(input+checksum+nonce, salt=checksum, r=8,p=1); **N and dkLen disagree between repos** | UNVERIFIED; dkLen 16(xKiian) vs 32(neiii), N 128 vs per-challenge — must capture sample |
| /inputs | GET ?client=browser, echo challenge | MATCHES |
| mp_verify body | multipart {solution_data, solution_metadata}; meta schema | MATCHES field-for-field |
| token parse | read `.token` from JSON | Consistent (we lost the response body) |

## What the references DON'T cover / likely stale
- **No live PoW sample** in either repo's docs to confirm scrypt dkLen (16 vs 32) and N source. Direct contradiction between the two references — unresolved.
- The **hardcoded AES key** is almost certainly periodically rotated by AWS / extracted from a specific challenge.js build. Treat as a snapshot, not a constant. Our `$jsr-recover` step should confirm whether the live booking.com challenge.js still uses this exact key or derives it.
- **Fingerprint field list** is the highest-churn surface; references give a plausible set but no guarantee it matches the current schema. Our captured Present has not been decrypted to cross-check field names.
- **`goku_props`** (neiii) and the **double mp_verify** (our capture) are each seen on only one side — unexplained, flagged.
- xKiian's `aws.go` SolveChallenge dispatch + Go multipart writer could not be extracted verbatim; the dispatch logic and NetworkBandwidth sizing are taken from neiii's `solver.py` (more complete).
- Switch3301/Aws-Waf-Solver: not fetched (optional); neiii + xKiian were sufficient and corroborate each other.
