# Finding a target site (AWS WAF Challenge)

We need a live site behind AWS WAF **Challenge** to capture real traffic.

## How to confirm a site uses AWS WAF Challenge

A site is using it when you observe:
- Request to a host matching `*.token.awswaf.com` (e.g. `<id>.<region>.token.awswaf.com`).
- A `<script src=".../challenge.js">` from the WAF integration URL.
- An `aws-waf-token` cookie being set.
- On block: an interstitial HTML page embedding `awsKey`, `awsIv`, `awsContext`, `awsChallengeJS`.

## Candidate sources of targets

- Sites that integrate AWS WAF Bot Control (targeted), ATP (account takeover), or ACFP
  (fraud prevention) — these are the rule sets that enable the token JS API.
- Search public sources for `token.awswaf.com` references / known users.
- The reference solvers' issues/READMEs sometimes name live test endpoints.

## Capture procedure (once a target is chosen)

Using chrome-devtools-mcp (already configured per memory):
1. Navigate to the target, record the network log.
2. Save: the challenge page HTML, `challenge.js`, the loaded challenge script (`awsChallengeJS`),
   and every request/response to `*.token.awswaf.com` → `captures/`.
3. Dump the resolved `aws-waf-token` cookie value (decode its structure).

## Decision needed from user

Pick how to proceed:
- (a) Provide a specific target URL you care about, OR
- (b) Use a known AWS-WAF-protected site purely as a study target to reverse the algorithm.
