# challenge.js 静态解混淆 findings（AWS WAF aws-waf-token, booking.com）

日期：2026-06-16。目标文件 `captures/challenge.js`（1.38MB，one-line minified）。
工具：`@babel/parser/traverse/generator` + vm 沙箱（ast-deobfuscate skill 流程）。

## 0. 混淆结构
- 标准 **javascript-obfuscator** 变种：
  - 字符串数组函数 `a0_0x4396()`（base64 + RC4 解码，缓存键 `fwkxoP`）。
  - 解码器 `a0_0x2aa4(idx[,rc4key])`，自重写 + 旋转 IIFE。
  - **深层 wrapper 链**：451 个 `function NAME(...){return OTHER(...)}` + 1018 个直接别名 `var X=a0_0x2aa4`，对索引做算术偏移再转发到全局解码器。传递闭包 = **896 个**解码器家族函数。
- 内层还叠了 **控制流平坦化**（`for(;;)switch(arr[i++])`，case label 是字符串 `"5|4|3|2|1|0"`），以及对象字典代理（`{ZTGgE:function(a,b){return a+b}}` 之类的字符串拼接代理）。
- 代码本体是一个 **Webpack 风格模块表**（forge 加密库 + 指纹采集器 + 挑战求解器）。

### Step 1 字符串解密（已完成）
- 脚本：`scripts/step1_string_decrypt.js`
- 做法：把 array fn + decoder + 全部 wrapper 源码塞进 vm 沙箱，对所有「callee ∈ 解码器家族 且 实参全为字面量」的 CallExpression 求值回填。
- 结果：替换 **2369** 处，0 失败，1 处非字面量跳过。输出 `intermediate/target_step1.js`。
- 注意：函数内部 **局部作用域**定义的 wrapper（如 `_0x18ecf6`/`_0x1fb866`，闭包捕获偏移常量）未被全局回填，但不影响下面 5 个 sink 的判定（关键串均已还原 / 已用动态解密 + 真实样本交叉验证）。

---

## ★ 5 个 sink 结论

### #1 字符串解密函数 —— 已定位并执行
`a0_0x4396`（数组）+ `a0_0x2aa4`（base64+RC4 解码器）+ 896 个偏移 wrapper。
还原产物：`intermediate/target_step1.js`。脚本：`scripts/step1_string_decrypt.js`。
样本验证：`a0_0x2aa4(0x0)="__assign"`、`(0x10)="__esModule"`、`(0x50)="match"`。

### #2 Zoey.Present 的 AES-GCM —— 已定位，**密钥来源 = 脚本内硬编码常量**
- **算法**：forge.js 的 AES-GCM（不是 WebCrypto）。`forge.cipher.createCipher("AES-GCM", key)` → `start({iv})` → `update(buffer(plaintext))` → `finish()`。
- **密钥（KEY SOURCE，关键回答）**：**硬编码 32 字节常量**，写死在 challenge.js 里：
  ```
  6f71a512b1e035eaab53d8be73120d3fb68a0ca346b9560aab3e5cdf753d5e98   (AES-256-GCM)
  ```
  代码：`_0x54bf06 = forge.util.hexToBytes("6f71a512...5d5e98")`，随后 `doEncrypt(plaintext, _0x54bf06, iv)`。
  - **不是**从 /inputs 的 challenge 派生。全文件**只有这一个** 64-hex（32字节）字面量。
  - **铁证**：用此密钥对真实抓包的 Present 直接 AES-256-GCM **解密成功**（见 `scripts/verify_against_sample.js`，明文 = 指纹 JSON，2650 字节），且重新加密可往返。
- **nonce/iv**：`randomBytes(12)`（12 字节随机，标准 GCM nonce）。
- **tag**：`cipher.mode.tag`（16 字节）。
- **Present 拼装格式**（来自 `_0x421e8c.prototype.encrypt`，串拼代理已解开）：
  ```
  identifier + "::" + encode64(iv) + "::" + tag.toHex() + "::" + ciphertext.toHex()
  ```
  Zoey 路径 `identifier == ""` → 实测格式 = `b64(iv) :: hex(tag) :: hex(ct)`（与 protocol-map 一致）。
- 代码切片：`src/zoey_aesgcm_encrypt.slice.js`（含 doEncrypt 平坦化 switch、encrypt 方法、硬编码 key）。
- 备注：文件里另有 2 个同模式 AES-GCM 加密器（@1355106、@1367216），密钥来自 `hexToBytes(变量)`（疑似走 `keyProvider.provide()` 提供的 key，用于 token/cookie 路径）。但 **Zoey.Present 走的是硬编码 key 那条**（已被真实样本证明）。

### #3 明文指纹字段清单 —— 已从真实样本解密得到
明文 = `<checksum>#<JSON>`，JSON 顶层字段（解密自 `captures/decrypted_present.txt`）：
```
metrics{fp2,browser,capabilities,gpu,dnt,math,screen,navigator,auto,stealth,subtle,canvas,formdetector,be}
start (timestamp ms)
flashVersion
plugins[{name,str} x5]      dupedPlugins (拼接串)
screenInfo "1718-918-891-24-*-*-*"
referrer   userAgent   location
webDriver (bool, 本样本 true)
capabilities{css{textShadow,WebkitTextStroke,boxShadow,borderRadius,borderImage,opacity,transform,transition}, js{audio,geolocation,localStorage,touch,video,webWorker}, elapsed}
gpu   dnt
math{tan,sin,cos}          (Math.tan/sin/cos 指纹)
automation{wd{properties{document,window,navigator:["webdriver"]}}, phantom{...}}
stealth{t1,t2,i,mte,mtd}
crypto{crypto,subtle,encrypt,decrypt,wrapKey,unwrapKey,sign,verify,digest,deriveBits,deriveKey,...}
canvas{hash, emailHash, histogramBins[256]}   (canvas 指纹 + 256-bin 直方图)
formDetected   numForms   numFormElements
be{si}         end (timestamp)   errors[]
version (脚本版本串)   id
```
源码侧采集器分散在各模块（FormDetector / Navigator / Canvas / Subtle / Stealth / Dnt 等检测器，名字在 step1 里以明文出现）。

### #4 checksum（"9B5D7B9A"）—— 已确定 = **标准 CRC32（IEEE）**
- 算法模块（`src/checksum_crc32.slice.js`）：`IEEE_POLYNOMIAL = 3988292384 (0xEDB88320)`，`buildCrcTable()` 生成 256 项表，`calculate()`：init `0xFFFFFFFF` → 按字节 `charCodeAt` 查表 → 末尾 XOR `0xFFFFFFFF`。
- **覆盖范围**：对**指纹 JSON 字符串**（即将被加密的明文里 `#` 之后那段）做 CRC32，输出 8 位**大写 hex**。
- 装配：`encode(input) = crc32hex( utf8(JSON.stringify(input)) ) + "#" + JSON.stringify(input)`，`CRC_JSON_SEPARATOR = "#"`。这个 `<crc>#<json>` 整体才是被 AES-GCM 加密的明文；同一个 crc 值也原样写进 `metadata.checksum`。
- **铁证**：`crc32(解密出的指纹JSON) === "9B5D7B9A" === metadata.checksum`（`scripts/verify_against_sample.js` MATCH）。

### #5 NetworkBandwidth solution_data —— 已确定公式
- size 函数（`src/network_bandwidth.slice.js`，`switch(difficulty)`）：
  | difficulty | bytes |
  |---|---|
  | 1 | 1024 |
  | 2 | 10240 |
  | 3 | 102400 |
  | 4 | 1048576 |
  | 5 | 10485760 |
  | other | undefined (Promise.reject) |
- 构造：`new ArrayBuffer(size)`（**规范保证全 0**）→ `new Blob([buf], {type})` → `FileReader.readAsDataURL` → 用正则 `/^data:.*\/.*;base64,(.*)$/` 取 base64 → 即 solution_data。
- 这解释了样本「一大串零字节」：本样本 difficulty=1 → 1024 字节全 0。等价实现：`Buffer.alloc(size).toString("base64")`（已验证 1024 字节、全 0）。
- 注：solution（metadata.solution）= null（NetworkBandwidth 不需要 PoW）。

---

## 产出文件
- `intermediate/target_step1.js` —— 字符串解密后的全量代码（可继续按需切片）。
- `scripts/step1_string_decrypt.js` —— 解密脚本。
- `scripts/verify_against_sample.js` —— 对真实抓包样本的端到端验证（全部 MATCH/OK）。
- `src/build_present.reference.js` —— 干净的参考实现（buildPresent / checksum / bandwidth），已往返验证。
- `src/zoey_aesgcm_encrypt.slice.js`、`src/checksum_crc32.slice.js`、`src/network_bandwidth.slice.js` —— 关键代码切片。
- `captures/decrypted_present.txt` —— 用硬编码 key 解密出的真实指纹明文。

## 不确定 / 未做（诚实声明）
- **指纹各字段的精确采集源码**未逐一回填（采集器在很多 Webpack 模块里且仍有控制流平坦化）。字段**清单**靠解密真实明文得到，是可靠的；但每个数值**怎么算**（如 canvas hash、math 精度、stealth 计时）未逐函数还原。
- 另外 2 个 AES-GCM 加密器（token/cookie 路径）的 key 来自 `keyProvider.provide()`，**未追到 provide() 的 key 具体来源**（可能服务端下发 / 另有派生）。但与本任务目标 Zoey.Present 无关——Zoey 用硬编码 key 已被样本证实。
- `identifier` 前缀：Zoey 路径实测为空串；其语义（何时非空）未深究。
- HashcashScrypt / SHA256 两种 challenge_type 的 solution 分支**未分析**（无对应抓样；NetworkBandwidth 已完整）。
- 局部作用域 wrapper（`_0x18ecf6` 等）未全局回填——不影响结论，但若要全量 beautify 需补一个 scope-aware 的 step1b。
