# AwsToken — AWS WAF `aws-waf-token` Offline Generation

Reverse engineering project. **Goal:** generate a valid `aws-waf-token` *offline* (pure algorithm,
no headless browser at runtime), for the AWS WAF **Challenge** action ("token" / invisible type).

Started: 2026-06-16

---

## What `aws-waf-token` is

- A cookie (`aws-waf-token`) + header value AWS WAF requires on requests to protected resources.
- Encrypted, tamper-proof, time-limited. Encodes: timestamp, a browser/JS-environment
  fingerprint (plugins, WebGL, etc.), and proof that a **proof-of-work (PoW)** challenge was solved.
- Produced by AWS-served obfuscated JS (`challenge.js` and the challenge it loads). The running
  global holding it is `currentToken`; AwsWafIntegration exposes `getToken()`.

## How it's normally obtained (the flow to replicate offline)

1. Page includes `<script src="{integration-url}/challenge.js" defer>` OR WAF intercepts a blocked
   request and returns a **challenge page** with embedded encrypted params:
   `awsKey`, `awsIv`, `awsContext`, `awsChallengeJS` (the actual challenge script URL).
2. `challenge.js` bootstraps, fetches the challenge JS, collects a browser fingerprint, and
   solves a **proof-of-work** ("goku props" / `gokuProps`) — a computationally expensive task.
3. Client POSTs the solved payload to the WAF token endpoint (host pattern
   `*.<region>.token.awswaf.com`, paths like `/inputs`, `/verify`, `/voucher`).
4. Response sets the `aws-waf-token` cookie. Token must be sent on all subsequent requests;
   it expires and must be refreshed.

## Offline-generation strategy (the actual reverse work)

To generate offline we must reproduce, in our own code (Python/Go), without a browser:
- [ ] The **fingerprint payload** that the challenge JS collects (static/spoofable values).
- [ ] The **proof-of-work** algorithm (`gokuProps`) — the CPU-bound puzzle.
- [ ] The **crypto**: how `awsKey` / `awsIv` / `awsContext` are used to encrypt/sign the submission.
- [ ] The exact **request sequence** to the `token.awswaf.com` endpoints and how the token is returned.

Risk note: AWS rotates/obfuscates `challenge.js` frequently. The reverse must isolate the
*stable algorithm* from the *rotating wrapper* (VM/obfuscation layer) so re-pulls are cheap.

---

## Target (chosen)

- **booking.com** — confirmed AWS WAF **Challenge** (HTTP 202, dynamic type). Details +
  captured `challenge.js` / challenge page in `notes/booking-target.md`. This is a study target
  to reverse the algorithm; the algorithm is the same across all AWS-WAF-Challenge sites.

## Open questions / blockers

- Need a dynamic run (chrome-devtools-mcp) to capture `/inputs`, PoW submit (`/verify`|`/voucher`),
  and the final cookie value — see end of `notes/booking-target.md`.
- PoW: `hashcashScrypt` + `sha256` confirmed in challenge.js; `NetworkBandwidth` not yet seen.

## Reference material

- `xKiian/awswaf` — most complete public reverse (Go + Python). Mirror notes in `ref/`.
  Files: `main.go`, `python/main.py`, `internal/aws/` (core logic), `deobf.js`, `webgl.json`.
- AWS docs: Intelligent threat JavaScript API (`challenge.js`, `getToken`).
- Other public solvers: `neiii/aws-waf-solver`, `Switch3301/Aws-Waf-Solver`.

## Layout

```
captures/   raw challenge.js, challenge pages, HAR / token-endpoint request-response dumps
notes/      analysis notes (per signal: fingerprint, PoW, crypto, endpoints)
ref/        notes on public reference implementations
src/        our offline generator implementation
```
