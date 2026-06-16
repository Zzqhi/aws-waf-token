# 1997.pro casebook 归类（AWS WAF aws-waf-token）

按 routing-matrix 命中两行：厂商 challenge lane（第1行）+ JSVMP 壳（第3行）。
casebook 无 AWS WAF 专文，结构上最像 **Akamai（动态字符串解密/最终加密栈入口/版本轮换载荷）
+ PX/Kasada 的 PoW challenge**。

## Lane 分类（最关键的一步）
- 这是 **challenge lane + token lane**，**不是** pure sign lane。
- aws-waf-token 是「JS challenge + PoW 通过后，服务端签发的短效令牌」。
- 对应 casebook 第 27 行的高频误判：**别把服务端发回的短效令牌当客户端纯算签名去抠**。
- 含义：严格意义的「offline 纯算」做不到——每次仍需一次实时 `/inputs` 往返拿服务端种子料；
  能纯算的只是 PoW + payload 装配/加密这一段。目标应重定义为：
  `fetch /inputs → 本地算 PoW+装配 → POST /verify|/voucher → 拿 token`。

## 隐藏状态载体（不是「所有可见指纹面」，而是被消费的那些）
- `/inputs` 响应里的 **awsKey / awsIv / awsContext** = 服务端注入的加密材料（核心隐藏态）
- **gokuProps / goku_props** = 服务端下发的 PoW 难度/种子
- token 三段 `<uuid>:<base64>:<base64>` 中 uuid = 服务端会话 id
- challenge.js 内：字符串常量池 `a0_0x4396` + dispatcher 状态寄存器

## 第一分叉点
- `/inputs` 往返。没有服务端的 awsKey/awsIv/awsContext + goku 难度，token 无法计算。
- 次要分叉：**TLS 层**（casebook 第124行）——booking.com 走 CDN/WAF，本地 curl 握手特征
  可能与浏览器不同导致响应分支不同。TLS 差异与 JS 差异要分开记录。

## 不该先做的误操作
- ✗ 把 aws-waf-token 当纯客户端算法直接抠（误判线 27）
- ✗ 先全量 beautify 这 1.38MB JSVMP（casebook：只恢复最小切片）
- ✗ 因为 PoW 像 Kasada/PX 就跳过真实 `/inputs` 抓取（补充规则 18：请求链未坐实不进 purecalc）
- ✗ 把指纹采集当主线深挖——先看「谁在消费这些字段」

## JSVMP 壳专项判断
- 当前更像：**字符串解密壳（a0_0x4396 动态解密）+ 控制流平坦化 dispatcher 壳**。
  不是 wasm 桥（静态未见 `wasm`/`compileStreaming`，待二次确认），指纹通道是配料非主线。
- 关键状态载体：字符串常量池、dispatcher 寄存器/状态机、服务端注入的 /inputs 材料。
- 最小恢复深度：只恢复 **getToken 这条切片** —— 字符串回填 + 定位 PoW(hashcashScrypt/sha256)
  与 payload 装配/加密 sink。不做全量反编译。
- 为什么先 locate 不先 recover：证据门未过。先抓真实 /inputs + 提交 + cookie 坐实 lane，
  再回头 recover JSVMP 切片。

## Handoff
- 当前阶段 = `$web-js-reverse-master-flow` **Phase 1（取证/locate 真实请求链）**。
- 请求链坐实后：JSVMP 切片恢复 → `$jsr-recover`；浏览器过本地不过 → `$jsr-runtime`。
- 起手三 MCP：`chrome-devtools-mcp` 看请求与 cookie hop；`js-reverse` 看 storage/challenge/initiator；
  `jshook` 仅在需要重 Hook/Stealth 时再上。
