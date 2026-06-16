# aws-waf-token 算法（已对 booking.com 实时数据端到端验证，2026-06-16）

## 验证状态
✅ 用硬编码密钥**成功解密了我们实测抓到的 Zoey.Present 密文**（在 booking.com 浏览器内 WebCrypto 解密）。
✅ CRC32(解出的指纹JSON) = `9B5D7B9A` = 明文前缀 = `solution_metadata.checksum` 三者完全一致。
→ 加密方案、密钥、checksum 算法、指纹明文结构 **全部坐实**（非推测）。

## 重要：加密用打包进 challenge.js 的 node-forge 库（非 WebCrypto）
- 运行时 Hook 验证：`crypto.subtle.encrypt/importKey/digest` 主线程**零调用**，无 Worker 创建。
- 实为 challenge.js 内打包的 **node-forge** AES-256-GCM（`aes`关键字×59 = forge 的 AES 实现）。
  → WebCrypto/Worker Hook 是死路；恢复 key 走静态(JSVMP 切片)，Subagent A 已做。
- 字符串混淆 = javascript-obfuscator（数组 `a0_0x4396` + RC4 解码 `a0_0x2aa4` + 896 个偏移包装函数），
  已解（`scripts/step1_string_decrypt.js` → `intermediate/target_step1.js`，2369 处替换）。
- 三方交叉验证一致：参考实现(Subagent B) + 静态反混淆(Subagent A) + 实时 WebCrypto 解密(主线)。

## 完整算法

### 1. Zoey 指纹信号（核心）
```
plaintext = "<CRC32_8HEX_UPPER>#<紧凑指纹JSON>"
cipher    = AES-256-GCM(key=KEY, iv=random12B, aad=none)  → ct + tag(16B)
Present   = base64(iv) + "::" + hex(tag) + "::" + hex(ct)
signals   = [{"name":"Zoey","value":{"Present":Present}}]
```
- **KEY（AES-256，硬编码，booking 实时有效，未轮换）:**
  `6f71a512b1e035eaab53d8be73120d3fb68a0ca346b9560aab3e5cdf753d5e98`
  ⚠ 仍可能随 challenge.js 版本轮换——Subagent A 静态核对当前 challenge.js 里的 key。
- 指纹明文字段（version 2.4.0，实测样本见 `captures/decrypted_fingerprint.json`）:
  `metrics, start, flashVersion, plugins[], dupedPlugins, screenInfo, referrer, userAgent,
   location, webDriver, capabilities{css,js}, gpu, dnt, math{tan,sin,cos}, automation{wd,phantom},
   stealth, crypto{...}, canvas{hash,emailHash,histogramBins[256]}, formDetected, numForms,
   numFormElements, be, end, errors[], version, id(uuid)`
- ⚠ 我们的样本 `webDriver:true` / `automation.wd.navigator:["webdriver"]`（被自动化暴露）。
  纯净 token 需伪造成 `webDriver:false`。canvas.hash 是设备相关指纹。

### 2. checksum
`checksum = CRC32_IEEE(紧凑指纹JSON)` → 8 位大写 hex（poly 0xEDB88320）。
同一值出现在三处：① 指纹明文前缀 `#` 前 ② `solution_metadata.checksum` ③ PoW 哈希输入（见下）。

### 3. challenge solution（按 challenge_type 分支）
- **NetworkBandwidth**（已实测）：`solution_data = base64(N 个零字节)`，`solution=null`。
  参考实现难度表 `{1:1024,2:10240,3:102400,4:1048576,5:10485760}`。
  ⚠ 待核：我们 difficulty=1 的 solution_data 解码后字节数（疑与表中 1024 不符）。
- **SHA256 / HashcashScrypt**（未实测，参考实现，存疑）：
  difficulty = digest 前导零 bit 数；hash 输入 = `challenge_input(原始b64) + checksum + 十进制nonce`；
  `solution` = 命中的 nonce 十进制字符串；这两种 POST 到 **`verify`** 而非 `mp_verify`。
  ⚠ scrypt 参数两个参考实现互相矛盾(dkLen 16 vs 32; N 固定128 vs 按 memory)，必须抓真样本定。

### 4. 请求链
```
GET  BASE/inputs?client=browser  → {challenge:{input,hmac,region}, challenge_type(hash), difficulty}
POST BASE/mp_verify (multipart: solution_data + solution_metadata) → {token}
```
- `solution_metadata = {challenge(原样回传), solution, signals[Zoey], checksum, existing_token,
   client:"Browser", domain, metrics[]}`
- BASE 两种形态都可用：① 同源 `/__challenge_<rand>/../..`（202 拦截页）② `<id>.edge.sdk.awswaf.com/..`（200 后台刷新）
- ⚠ 实测发了**两次 mp_verify**，参考实现只发一次——原因待查。

## 离线生成可行性（结论）
token 第三段由服务端签发 → 不能纯本地造 token。可行路径 = **复现 mp_verify 请求体**:
取 /inputs → 造指纹+AES-GCM 加密 + checksum + solution_data → POST mp_verify → 服务端返回 token。
唯一“算法机密” = AES key + 指纹采集逻辑 + checksum，**现已全部掌握/可生成**。

## 剩余未知（下一步）
1. 静态核对 challenge.js 里的 AES key 是否 = 上述硬编码（检测轮换机制）← Subagent A
2. HashcashScrypt / SHA256 的真实 PoW 样本与精确参数（需触发该类型）
3. NetworkBandwidth difficulty→字节数精确公式
4. 双 mp_verify 之谜
5. mp_verify 响应体（token 字段名）
