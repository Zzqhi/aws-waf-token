# aws-waf-token 逆向

AWS WAF **Challenge**(隐形挑战)`aws-waf-token` 的逆向分析与离线生成研究。
研究靶子:**booking.com**。算法已端到端逆向并验证,提供**零依赖的纯 Python 离线生成器**。

> ⚠️ **免责声明**:本仓库仅用于安全研究与技术学习,记录对公开 Web 风控机制的逆向分析过程。
> 请勿用于绕过授权、批量抓取或任何违反目标站点服务条款 / 法律法规的用途。使用者自负全部责任。

---

## 1. 背景:aws-waf-token 是什么

AWS WAF 的 Challenge 动作会让浏览器静默执行一段混淆 JS(`challenge.js`),完成一个
**轻量挑战 + 浏览器指纹采集**后,由**服务端签发**一个短效、加密、防篡改的令牌,以
`aws-waf-token` Cookie 形式回写。后续请求必须携带它才能访问受保护资源。

**关键结论**:token 第三段密文由服务端生成,**严格意义的纯离线"造 token"不可行**;
但可以**完整复现客户端提交的 `/mp_verify` 请求体**,让服务端为我们签发合法 token。
本项目要的算法机密(AES 密钥 + 指纹采集 + 校验和)已全部掌握。

## 2. 协议链(实测)

```
GET  /                              -> 202(被拦截)或 200(后台刷新),加载 challenge.js
GET  BASE/inputs?client=browser     -> 服务端下发挑战 {challenge:{input,hmac,region}, difficulty}
POST BASE/mp_verify (multipart)     -> 提交解答,返回 {"token": "...", "inputs": null}
```

`BASE` 两种形态(本项目用第二种,CORS 宽松):
- 同源拦截页:`/__challenge_<rand>/<seg1>/<seg2>`
- AWS SDK 边缘域:`https://<id>.edge.sdk.awswaf.com/<seg1>/<seg2>`

`challenge_type` 由服务端三选一:**`NetworkBandwidth`**(本项目已实现)/ `HashcashScrypt` / `SHA256`。

## 3. 算法(已验证)

### token / Present 结构
```
aws-waf-token  =  <uuid> : base64(12B) : base64(密文)        # 服务端签发
Zoey.Present   =  base64(iv 12B) :: hex(tag 16B) :: hex(密文)  # 客户端生成,AES-256-GCM
```

### Zoey 指纹信号(核心,客户端生成)
1. 采集浏览器指纹 → 紧凑 JSON
2. `checksum = CRC32(指纹JSON)`(IEEE,poly `0xEDB88320`,大写 8 hex)
3. `明文 = "<checksum>#<指纹JSON>"`
4. `AES-256-GCM` 加密(**硬编码密钥**,随机 12B IV)→ `Present`
5. `checksum` 同时写入 `solution_metadata.checksum`(服务端解密后比对三处一致)

> AES-256 密钥(逆向所得,booking 实时有效,**可能随 challenge.js 版本轮换**):
> `6f71a512b1e035eaab53d8be73120d3fb68a0ca346b9560aab3e5cdf753d5e98`
> 加密由打包进 challenge.js 的 **node-forge** 完成(非 WebCrypto、非 Worker)。

### NetworkBandwidth 解答
`solution_data = base64(N 个零字节)`,`solution = null`。
难度→字节数:`1→1024, 2→10240, 3→102400, 4→1048576, 5→10485760`。

### 浏览器指纹采集器(全部已逆向,见 `src/fp_*.js`)
| 采集器 | 说明 |
|---|---|
| `canvas` | 固定绘制序列 → `hash=CRC32("<ipp>~canvas fp:"+toDataURL())`(有符号返回)+ `getImageData(150×60)` 的 256 桶字节直方图。逐位复现验证。 |
| `stealth` | `chrome.csi/loadTimes` 时间陷阱、strict-mode `iframe.srcdoc` 写入、`canPlayType` 宽松性、`canPlayType` vs `MediaSource.isTypeSupported` 一致性。 |
| `automation` | 扫描 document/window/navigator 上的 webdriver / selenium / `$cdc_` / phantom 痕迹(精确键名清单已恢复)。 |
| `gpu` | `getContext("experimental-webgl")`(无 webgl/webgl2 回退)→ `WEBGL_debug_renderer_info` 取 UNMASKED vendor/model;无上下文则为 `null`。 |
| `metrics` | 每个采集器的 `Date.getTime()` 毫秒耗时(`canvas` 最慢);设备相关,仅形状可复现。 |

## 3.5 流程图

### 协议链(请求时序)

```mermaid
flowchart TD
  A["GET /  (无/无效 token)"] --> B{"HTTP 202<br/>challenge 拦截页"}
  B --> C["加载 challenge.js (node-forge + JSVMP)"]
  C --> D["GET BASE/inputs?client=browser"]
  D --> E["challenge: input / hmac / region<br/>challenge_type, difficulty"]
  E --> F["构造 mp_verify 请求体 (见下方算法链)"]
  F --> G["POST BASE/mp_verify  (multipart)"]
  G --> H{{"HTTP 200 → 返回 token"}}
  H --> I["写入 aws-waf-token Cookie"]
  I --> J["GET / 受保护资源 (携带 token)"]
  J --> K{{"HTTP 200 · 不再 challenge ✅"}}
```

### 算法链(如何造出 mp_verify 请求体)

```mermaid
flowchart TD
  subgraph FP["Zoey 指纹信号 (客户端生成)"]
    a["采集浏览器指纹 → 紧凑 JSON<br/>(canvas/stealth/automation/gpu/...)"] --> b["checksum = CRC32(指纹JSON)<br/>IEEE poly 0xEDB88320 · 大写8hex"]
    b --> c["明文 = checksum + '#' + 指纹JSON"]
    c --> d["AES-256-GCM<br/>硬编码 key + 随机 12B IV"]
    d --> e["Present = b64(iv) :: hex(tag16) :: hex(ct)"]
  end
  subgraph SOL["挑战解答 (按 challenge_type)"]
    f["NetworkBandwidth"] --> g["solution_data = base64(N 个零字节)<br/>N: 1→1024 ... 5→10485760 · solution=null"]
  end
  CH["/inputs 的 challenge<br/>(原样回传)"] --> M
  b --> M["solution_metadata JSON<br/>{challenge, solution, signals[Zoey.Present],<br/>checksum, client, domain, metrics}"]
  e --> M
  g --> BODY["multipart/form-data<br/>solution_data + solution_metadata"]
  M --> BODY
  BODY --> POST["POST /mp_verify → 服务端签发 token"]
```

## 4. 快速开始

### 离线生成(纯 Python,零三方依赖)
```bash
python3 src/offline_gen.py
# [mp_verify] status=200 challenge_type=NetworkBandwidth difficulty=1
# [token] 675d4b92-...:...:...
# [verify] GET booking.com status=200 challenged=False  -> OK,token accepted
```
依赖:仅 Python 标准库(`urllib`/`zlib`/`hashlib`)。AES-256-GCM 为 `src/aesgcm_pure.py` 纯 Python 实现
(已用实测密文逐位校验)。

> 注:`BASE` 路径段与 AES 密钥写死在脚本里,会随 WAF 配置 / 脚本版本轮换;失效时需从新的
> `challenge.js` 重新提取(密钥是全文件唯一的 64-hex 常量)。

### 浏览器内 PoC
`src/poc_browser.js`,在 booking.com 页面上下文执行 `generateAwsWafToken()`。

## 5. 目录结构

```
src/
  offline_gen.py            离线 token 生成器(主入口)
  aesgcm_pure.py            零依赖 AES-256-GCM
  poc_browser.js            浏览器内 PoC
  build_present.reference.js Present 生成参考实现
  fp_canvas/stealth/automation/gpu/metrics.js  各指纹采集器复现
notes/
  SOLVED-algorithm.md       算法总文档(权威)
  protocol-map.md           协议链与端点
  canvas-solved.md          canvas 指纹完整推导
  fp-*.md                   各采集器逆向笔记(含对抗式复核)
  casebook-routing.md       逆向方法论归类
intermediate/target_step1.js  字符串解密后的 challenge.js
captures/                   实测请求/响应、解密后的指纹金样本
scripts/                    字符串解密 / 样本校验脚本
ref/                        公开参考实现分析
```

## 6. 复现/验证状态

- ✅ AES-256-GCM + CRC32:用实测密文逐位验证
- ✅ canvas:256 桶直方图全等 + hash 完全一致
- ✅ stealth:输出值完全一致
- ✅ gpu / automation:算法一致(值随运行时环境)
- ✅ 离线生成器:`/mp_verify` 200 → token 被 booking 接受(GET 不再被 challenge)
