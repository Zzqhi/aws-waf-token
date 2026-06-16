# AWS WAF aws-waf-token 协议图（booking.com 实测，2026-06-16）

chrome-devtools-mcp 实跑 getToken 全链路抓取所得。原始数据见 `captures/`。

## 端点序列（实测，全部 same-origin 经 CloudFront）
路径前缀 `BASE = /__challenge_<rand>/<seg>/<seg>`（随脚本轮换）

1. `GET /` → **HTTP 202** + challenge 拦截页（加载 challenge.js）
2. `GET BASE/inputs?client=browser` → 200 JSON（服务端下发挑战，**可重复请求，每次新 challenge**）
3. `POST BASE/mp_verify`（multipart/form-data）→ 200 JSON（提交解答，签发 token）
   - 实测发了 **两次** mp_verify（疑似多 token 域 / 重试，待确认）
4. `POST BASE/telemetry` → 遥测（非必需）
5. `GET /?chal_t=<ms>&force_referer=` → 200 真实页（challenge 通过）
   - 响应头 `x-amzn-waf-challenge-id`，CDN = CloudFront

## /inputs 响应结构
```json
{
  "challenge": {
    "input": "<base64>",   // 解码后见下
    "hmac":  "<base64 32B>",// SHA256-HMAC，服务端对 input 签名，客户端原样回传
    "region":"us-west-1"
  },
  "challenge_type":"ha9faaff…(64hex)",  // 顶层是 hash 化的类型id（混淆）
  "difficulty":1
}
```
`challenge.input` 解码：
```json
{"version":1,"ubid":"<uuid>","attempt_id":"<uuid>",
 "create_time":"2026-…Z","difficulty":1,"challenge_type":"NetworkBandwidth"}
```
- **challenge_type 三选一**：`NetworkBandwidth`（本次）/ `HashcashScrypt` / `SHA256`。
  类型由服务端切换 → 客户端要按类型走不同 solution 分支。

## mp_verify 请求体（multipart，两个字段）
### 字段1 `solution_data`
- 本次（NetworkBandwidth）= **一大串零字节的 base64**（上传带宽证明，~6KB）。
- solution_data 内容随 challenge_type 变：
  - NetworkBandwidth → 零字节块（量 ∝ difficulty）
  - HashcashScrypt / SHA256 → 应为 PoW 解（待用对应类型抓样）

### 字段2 `solution_metadata`（JSON）
```jsonc
{
  "challenge": {input, hmac, region},   // 原样回传 /inputs 的 challenge
  "solution": null,                      // NetworkBandwidth 为 null；PoW 类型应有值
  "signals": [{"name":"Zoey","value":{"Present":"<加密指纹>"}}],  // ★核心逆向目标
  "checksum": "9B5D7B9A",                // 8 hex，疑 CRC32（覆盖范围待定）
  "existing_token": null,
  "client": "Browser",
  "domain": "booking.com",
  "metrics": [ {name,value,unit}… ]       // 一堆计时/性能指标（行为信号）
}
```

## ★ 核心加密载体（这才是真正要逆的算法）
### Zoey signal `Present` = 加密后的浏览器指纹
格式：`b64(nonce) :: hex(tag) :: hex(ciphertext)`
- 段1 = 12 字节（**AES-GCM 标准 nonce 长度**）
- 段2 = 16 字节（**AES-GCM auth tag 长度**）
- 段3 = 密文
→ **判定：AES-GCM 加密**。明文 = 采集的浏览器指纹 JSON。

### aws-waf-token cookie 结构
`UUID : b64(12B) : b64(210B)`
- 段0 = 36 字符 UUID（服务端会话 id）
- 段1 = 12 字节（同样 12B，疑 GCM nonce / 头部）
- 段2 = 210 字节密文（服务端签发，客户端不生成——**离线不可纯算，必须走 mp_verify 拿**）

## 对「离线生成」目标的结论（修正）
- token 段2 由**服务端**签发 → 严格离线纯算不可行。
- 可离线/可控的部分 = 复现 **mp_verify 请求体**：
  1. 取 /inputs 的 challenge（原样回传）
  2. 按 challenge_type 造 solution_data（NetworkBandwidth=零块，最简单）
  3. **采集指纹 → AES-GCM 加密成 Zoey.Present**（最难，密钥在 challenge.js 内/派生）
  4. 算 checksum、装 metrics
- 路径：`fetch /inputs → 本地造 payload → POST /mp_verify → 服务端返回 token`。

## 下一步（recover 阶段）
JSVMP 切片恢复（`$jsr-recover`），只追三条 sink：
1. Zoey.Present 的 **AES-GCM 密钥来源**（静态常量？/inputs 派生？）+ 明文指纹字段清单
2. `checksum` 的算法与覆盖字段
3. NetworkBandwidth 的 solution_data 字节数公式（∝ difficulty）

## 待补抓
- mp_verify 的 **响应体**（288B JSON，含签发的 token，本次过期未存）
- 触发 **HashcashScrypt / SHA256** 类型时的 solution_data / solution 样本
