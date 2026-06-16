# canvas 指纹 —— 已完全逆向 + 逐位复现验证（2026-06-16）

来源：反混淆源码 `intermediate/target_step1.js` 第 2374–2407(采集) + 538–556(CRC) 行。
验证：在同一浏览器复现 → **256 个 histogramBins 全部相等**，**hash === 1319896327（与抓到的真值一致）**。
可复用实现：`src/canvas_fp.js`。

## 常量
- 画布尺寸：**CANVAS_WIDTH=150, CANVAS_HEIGHT=60**（像素 150×60×4 = 36000 字节，histogram 之和=36000）

## 三个产物
1. **hash** = `CRC32( arr.join("~") )`
   - `arr[0]` = `(0 == ctx.isPointInPath(5,5,'evenodd')) ? "yes" : "no"`
     ⚠ 源码用**松散 `==`**：isPointInPath 返回 false → `0==false` 为 true → **"yes"**（别用严格 ===）
   - `arr[1]` = `"canvas fp:" + canvas.toDataURL()`
   - CRC = 标准 CRC32（poly 0xEDB88320, init/xorout 0xFFFFFFFF），但 **返回有符号 32 位整数**
     （源码 `0xFFFFFFFF ^ crc`，无 `>>>0`），按 `charCodeAt` 取字符。
2. **emailHash** = null；仅当页面存在 `input[type=email]` 时，绘制其选择器文本后 = `CRC32(canvas.toDataURL())`
3. **histogramBins[256]** = `getImageData(0,0,150,60).data` 每个字节值(0–255)的出现计数

## 绘制序列（精确，已验证像素级一致）
见 `src/canvas_fp.js`。要点：rect(0,0,10,10)+rect(2,2,6,6) → isPointInPath →
fillRect(125,1,62,20) 橙 → fillText("Cwm fjordbank glyphs vext quiz,") 两次(8pt #069 / 11pt 绿) →
globalCompositeOperation=multiply 下三个彩色 arc(20/50/35) → 两个同心 arc + fill('evenodd') →
线性渐变 arc(70,50) → font='10pt dfgstg' 写 tan/cos/sin(-1e300) → 一串 quadraticCurveTo 描边 →
globalCompositeOperation=difference 下三个 arc(80/110/95)。

## 重要性质
- hash 与 histogramBins **依赖真实像素渲染（GPU+字体栈）→ 设备/浏览器相关**。
  算法已完全已知；要给某身份生成，需在该目标环境真实渲染一次取值。
- 对“拿 token”非必需（极简指纹即可签发，已证）；这是**隐身/深度风控**所需。

## 剩余指纹未知项（更新）
canvas 已解。仍未逆向采集逻辑的：`metrics{14}` 内部计时、`stealth{}`、`automation{}` 扫描细节、
`gpu`(WebGL，本机为 null 未观测)。这些都不影响签发，仅影响深度隐身。
