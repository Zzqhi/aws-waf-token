# 研究靶子：booking.com（已确认 AWS WAF Challenge）

确认日期：2026-06-16

## 确认依据（AWS WAF Challenge 三特征全中）
- `GET https://www.booking.com/`（带普通 UA）→ **HTTP 202**（challenge 响应码）
- 返回的是拦截页，加载 `challenge.js`
- cookie 域：`window.awsWafCookieDomainList = ['booking.com']`
- 拦截页脚本调用 `AwsWafIntegration.getToken()` 写回 `aws-waf-token`

## 关键 URL / 参数（注意会轮换）
- challenge.js：
  `https://www.booking.com/__challenge_<随机段>/<seg>/<seg>/challenge.js`
  本次抓到的随机段：`__challenge_h78IRKX3kpQxScCExxShBNwRUlb/d8c14d4960ca/a18a4859af9c`
- nonce：`KlGDg88z3hZwHiF`（CSP nonce，每次不同）
- 拦截页带 `chal_t`（毫秒时间戳）、`force_referer` 参数回跳

## 拦截页类型 = 动态型（非内联型）
- 页面里**没有**内联 `awsKey / awsIv / awsContext`。
- 说明这些输入由 challenge.js 运行时向 token 端点请求 **`/inputs`** 动态获取，
  比内联型多一次网络往返。逆向时要先复现 `/inputs` 拉取。

## challenge.js 静态扫描结果
- 大小：约 1.38 MB，JSVMP 风格混淆（`a0_0x4396` 字符串数组 + 控制流平坦化）。
- 命中关键字：`AwsWafIntegration`、`getToken`、`aws-waf-token`、
  `goku_props` / `gokuProps`、`hashcashScrypt`、`sha256`/`SHA256`、
  端点 `/inputs`、`/voucher`。
- → PoW 至少含 HashcashScrypt + SHA256 两种算法（NetworkBandwidth 未在本次静态命中，待确认）。

## 文件
- `captures/booking_challenge_page.html` —— 202 拦截页原文
- `captures/challenge.js` —— 核心混淆脚本（逆向主对象）

## 下一步抓取（需动态环境）
用 chrome-devtools-mcp 跑一遍真实 getToken 流程，抓全：
1. `POST .../inputs` 的请求体与响应（拿 awsKey/awsIv/awsContext/goku 参数）
2. PoW 提交请求（`/verify` 或 `/voucher`）的请求体与响应
3. 最终 `aws-waf-token` cookie 值，解其 `<uuid>:<base64>:<base64>` 三段结构
