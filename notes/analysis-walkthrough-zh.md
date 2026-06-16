# booking.com AWS WAF (aws-waf-token) 逆向分析全过程

> 本文记录从零开始分析 booking.com 的 AWS WAF Challenge、直至写出纯 Python 离线 token
> 生成器的完整思路与方法论。按实际推进顺序书写,既是过程复盘,也是同类风控的方法参考。

---

## 阶段 0:定性 —— 确认用的是什么风控

不要一上来就抠 JS。先用最低成本确认目标用的是哪家、哪种模式。

`curl` 带普通 UA 请求首页,看三个信号:
- 返回 **HTTP 202**(AWS WAF Challenge 的典型拦截码,而非 403);
- 响应体是一张极简拦截页,加载 `challenge.js`;
- 页面里出现 `window.awsWafCookieDomainList`、`AwsWafIntegration.getToken()`。

三者齐全 → **确认是 AWS WAF 的 Challenge(隐形挑战)动作**,目标产物是 `aws-waf-token` Cookie。
同时区分:是 **Challenge**(隐形 / 算力或带宽挑战,本项目)还是 **CAPTCHA**(图形验证),两条路完全不同。

## 阶段 1:案例归类与"先别做什么"

借 `1997.pro` 案例库做场景路由,本案同时命中两类:
- **厂商 challenge lane**:AWS WAF 结构上最像 Akamai(动态字符串解密 + 最终加密栈入口 + 版本轮换载荷)叠加 PX/Kasada 式挑战;
- **JSVMP 壳**:`challenge.js` 约 1.38MB,`a0_0x4396` 字符串数组 + 控制流平坦化。

由此定下关键纪律(避免走弯路):
- **别把服务端签发的短效令牌当作客户端纯算签名去抠**(最高频误判);
- 请求链没坐实之前,**不进 purecalc**;
- 面对 1.38MB JSVMP,**只恢复最小切片,不做全量 beautify**;
- 先 `locate`(取证),再 `recover`(恢复算法)。

## 阶段 2:抓全链路(证据优先)

用 `chrome-devtools-mcp` 真机跑一遍 `getToken`,把真实流量抓全 —— 这是整个分析的地基:

```
GET  /                          -> 202,challenge 页
GET  BASE/inputs?client=browser -> 服务端下发挑战(可重复请求,每次新的)
POST BASE/mp_verify (multipart) -> 提交解答 -> 返回 {token}
GET  /?chal_t=...               -> 200,真实页(通过)
```

解码 `mp_verify` 的 `solution_metadata`,协议结构浮现:
- `challenge`:原样回传 `/inputs` 的 `{input, hmac, region}`;
- `solution_data` / `solution`:挑战解答(`challenge_type` 决定形态);
- `signals[0].Zoey.Present`:**加密后的浏览器指纹(核心逆向目标)**;
- `checksum`:8 位十六进制(疑 CRC32);
- `metrics`、`client`、`domain`、`existing_token`。

解码 `challenge.input` 得知 `challenge_type` 三选一:**`NetworkBandwidth`**(本次)/ `HashcashScrypt` / `SHA256`。
NetworkBandwidth 的 `solution_data` 是一大坨**零字节**、`solution=null`(上传带宽证明,最简单)。

## 阶段 3:猜结构 —— 从字节长度反推密码学

把 token 和 Present 拆段、base64/hex 解码量长度:
- `aws-waf-token = <uuid> : 12字节 : 密文` —— 第三段服务端签发;
- `Present = base64(12字节) :: hex(16字节) :: hex(密文)`。

**12 字节 = AES-GCM 标准 nonce,16 字节 = GCM auth tag** —— 据此判定 Present 是 **AES-GCM** 加密的指纹。
这一步只靠长度就锁定了加密算法族,为后面省了大量盲找。

## 阶段 4:并行逆向(子代理)

派两个子代理并行,互不依赖:
- **静态反混淆**:对 `challenge.js` 做字符串解密(javascript-obfuscator:数组 + RC4 解码 + 偏移包装),
  产出可读切片,定位 AES / checksum / 指纹采集 sink;
- **参考实现挖矿**:分析公开 solver(`xKiian/awswaf`、`neiii/aws-waf-solver`)的算法。

两路**独立得出同一个硬编码 AES-256 密钥**(`6f71...5e98`),且都指认它**不是从 /inputs 派生**。

## 阶段 5:动态验证与"排除法"

运行时用 `initScript` Hook `crypto.subtle.encrypt/importKey/digest` —— 结果**全空**,但 `mp_verify` 确实成功了。
进一步 Hook `Worker` / `createObjectURL` 仍全空。

由此**排除法**得到关键结论:加密既不走 WebCrypto、也不在 Worker 里 ——
**是打包进 `challenge.js` 的 node-forge 纯 JS 实现**(`aes` 关键字 ×59)。
→ WebCrypto/Worker Hook 是死路,密钥只能靠静态恢复(已得)。**排除错误路径本身就是进展。**

## 阶段 6:杀手锏验证 —— 用密钥解实测密文

最有效的一步:不急着写生成器,先用逆向得到的密钥**解密我们抓到的真实 Present**:
- 本机无 `cryptography`/`pycryptodome` 且无 pip → 直接在**浏览器 WebCrypto** 里 `AES-256-GCM` 解密;
- 成功!明文 = `9B5D7B9A#{...指纹JSON...}`;
- 且 `CRC32(指纹JSON) = 9B5D7B9A = 明文前缀 = metadata.checksum` 三处一致。

**整套算法对实时数据端到端坐实(非推测)**,顺带拿到完整指纹字段清单与真实取值。

## 阶段 7:PoC → 离线化

1. **浏览器内 PoC**:自建指纹 → AES-GCM 加密 → 算 checksum → 造零字节 `solution_data` →
   POST `/mp_verify` → **200 拿到 token**;装成 Cookie 后访问首页 **200 且不再被 challenge**。
   还发现:NetworkBandwidth 在签发时**不深校指纹内容**(极简指纹也能换 token)。
2. **纯 Python 离线移植**:环境是裸 Python 3.14(无三方库、无 pip),于是
   **自写纯 Python AES-256-GCM**(`src/aesgcm_pure.py`),先用实测密文**逐位校验**
   (同 IV 重加密能复现抓到的 ct+tag)再信任它;CRC32 用 stdlib `zlib`;HTTP 用 `urllib`。
   实跑:`/mp_verify` 200 → token → 携带访问首页 200/不被拦。**urllib 默认 TLS 即被接受,无需 curl_cffi。**

对照实验证明 token 确实是 200 的原因:无 token / 伪造 token → **202 + challenge**;我们生成的 token → **200 真实页**。

## 阶段 8:指纹逐项攻坚

`Present` 明文里的指纹字段逐个还原。最硬的是 **canvas**:
- 用 **Python 程序化解码** `_0x326c73` 常量数组(把 `obj[_0x..[idx]]` 的下标映射回真实方法/值),
  而不是肉眼读混淆码 —— 一次纠正了 3 个坐标抄错;
- 复现绘制序列后 **256 桶直方图逐桶相等**,但 hash 仍差;
- 读 CRC 实现发现两个坑:`return 0xFFFFFFFF ^ crc` **没 `>>>0` → 返回有符号整数**;
  `isPointInPath` 判定用的是**松散 `==`**(`0 == false` 为真)。修正后 **hash 完全一致**。

其余四个采集器(`metrics`/`stealth`/`automation`/`gpu`)用 **workflow 并行编排**:
4 个解码代理 + 4 个对抗式复核代理(各自独立重新解码同一段,专挑下标错 / `==` vs `===` / 符号位 / 编造键名)。
全部判定 faithful,我再在浏览器里逐一实跑复核:`stealth` 值完全一致、`gpu` 为 null 一致、
`automation` 算法一致(值随 `navigator.webdriver` 运行时状态)、`metrics` 是各采集器毫秒耗时(设备相关)。

## 指纹采集器结构图

采集引擎遍历各 collector 并行 `collect()`,`metrics` 记录每个采集器的 `Date.getTime()` 毫秒耗时;
各采集器产物合并进指纹 JSON,再走 `checksum#指纹 → AES-256-GCM → Present`。

```mermaid
flowchart TD
  P["challenge.js 采集引擎<br/>遍历 collectors 并行 collect()<br/>metrics 逐个记录 Date.getTime() 耗时"]
  P --> C1
  P --> C2
  P --> C3
  P --> C4
  P --> C5

  subgraph C1["canvas (最慢, 约 57ms)"]
    direction TB
    a1["150×60 画布固定绘制序列<br/>fillText 'Cwm fjordbank glyphs...' / 多个 arc / 线性渐变 / composite-op"]
    a1 --> a2["hash = CRC32( ipp + '~canvas fp:' + toDataURL() )<br/>· 标准 CRC32 但有符号返回(无 >>>0)<br/>· ipp = (0 == isPointInPath(5,5,evenodd)) ? 'yes' : 'no' (松散 ==)"]
    a1 --> a3["histogramBins[256]<br/>= getImageData(0,0,150,60).data 每个字节值计数"]
    a1 --> a4["emailHash = 仅当页面有 input[type=email] 时非空, 否则 null"]
  end

  subgraph C2["stealth (仅当 window.chrome 为真)"]
    direction TB
    b1["t1 / t2 = 调 chrome.csi() / loadTimes() 时<br/>是否触发被陷阱化的 performance.timing.navigationStart getter (0=原生)"]
    b2["i = strict 模式下写只读 iframe.srcdoc 抛错 → 1 (1=干净)"]
    b3["mte = canPlayType({length:1}) 宽松强转不抛 → 0"]
    b4["mtd = video.canPlayType('probably') 与 MediaSource.isTypeSupported 是否不一致"]
  end

  subgraph C3["automation (collectorName = auto)"]
    direction TB
    d0["scan(obj, list) = list 中 obj[name] 存在 且 为真值 的项"]
    d0 --> d1["document: 16 个 selenium / __driver / $cdc_ 痕迹键"]
    d0 --> d2["window: 8 个 webdriver / watir / domAutomation 键"]
    d0 --> d3["navigator: ['webdriver']"]
    d0 --> d4["phantom.window: _phantom / callPhantom"]
  end

  subgraph C4["gpu"]
    direction TB
    e1["getContext('experimental-webgl') 仅此一种, 无 webgl/webgl2 回退"]
    e1 --> e2["有上下文: WEBGL_debug_renderer_info → {vendor, model, extensions}"]
    e1 --> e3["返回 null → 下一行 .viewportWidth= 抛错 → catch → gpu:null"]
  end

  subgraph C5["metrics"]
    direction TB
    f1["{ 采集器名: 该采集器 collect() 毫秒耗时 }<br/>出错也记录耗时; 设备/运行相关, 仅形状可复现"]
  end

  C1 --> OUT["指纹 JSON 合并"]
  C2 --> OUT
  C3 --> OUT
  C4 --> OUT
  C5 --> OUT
  OUT --> ENC["checksum = CRC32(指纹) → 明文 'checksum#指纹' → AES-256-GCM → Zoey.Present"]
```

> 说明:`1/true = 检测到自动化/异常`,**唯独 `stealth.i` 例外**(`i:1` 是 strict 模式的正常值)。
> `canvas.hash`、`gpu`、`metrics` 依赖真实设备渲染/计时,算法已知但取值与环境绑定。

## 方法论要点(可迁移)

1. **证据门优先**:先抓真实请求链,再谈算法;没坐实不进纯算。
2. **从长度/结构反推密码学**:12B nonce + 16B tag → AES-GCM,省去盲找。
3. **排除法也是进展**:Hook 全空 → 确认非 WebCrypto/Worker,锁定纯 JS 实现。
4. **先解实测密文,再写生成器**:用真实样本端到端验证假设,避免在错误方向上堆代码。
5. **程序化解码,不靠肉眼**:常量数组下标映射交给脚本,杜绝抄错。
6. **逐位 / 逐桶验证**:AES 用同 IV 复现 ct+tag;canvas 比对全部 256 桶 + hash。
7. **对抗式复核**:第二个代理独立重解同一段,专找前者的错。
8. **单浏览器串行**:三个 MCP 共用一个浏览器实例,动态操作不能并发(并发会报 "browser already running")。
9. **三方交叉验证**:参考实现 + 静态反混淆 + 运行时实测,三路对上才算坐实。

## 工具链

`chrome-devtools-mcp`(真机跑 + 网络抓包 + initScript Hook)、`js-reverse`(evaluate_script / 断点)、
`ast-deobfuscate`(AST 反混淆)、子代理并行、`workflow` 编排(解码 + 对抗复核)、纯 Python 自写密码学。
（`jshook` 本次未真正挂上会话，实际由 `js-reverse` 承担运行时验证。）
