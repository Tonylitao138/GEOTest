# YunGouOS 支付开通与配置指南

> **适用对象**：需要在智荐通 GEO 中开通真实收款（套餐升级、加油包）的运维/负责人。  
> **说明**：YunGouOS 控制台菜单名称、按钮文案可能随版本调整，**以官网当前界面为准**；本文中的「图」为**流程示意**（Mermaid），不能替代你在后台实际截图留存。

**官方入口**：[YunGouOS 官网](https://www.yungouos.com) · [开放平台 / API 文档](http://open.pay.yungouos.com/)

---

## 一、系统里支付是怎么工作的

GEO 通过 YunGouOS 调用**微信/支付宝官方**收银能力：用户在本站账户页发起支付 → 跳转 YunGouOS 收银台 → 用户付款 → YunGouOS **异步通知** GEO 后端 → 后端验签后把订单标为已支付并开通套餐或加油包。

```mermaid
sequenceDiagram
  participant U as 用户浏览器
  participant W as GEO 前端
  participant A as GEO API
  participant Y as YunGouOS
  participant P as 微信/支付宝

  U->>W: 账户页点击升级/购买加油包
  W->>A: POST /payment/create-upgrade 或 create-booster
  A->>Y: 下单（商户号+密钥签名）
  Y-->>A: 收银台 URL
  A-->>W: payUrl
  W->>U: 打开收银台（新窗口/跳转）
  U->>Y: 在收银台完成支付
  Y->>P: 官方渠道扣款
  Y->>A: POST 异步通知 /api/v1/payment/notify
  A->>A: 验签、更新订单、开通权益
  A-->>Y: 文本 SUCCESS
  U->>W: 回到站点轮询 /payment/status
  W->>A: GET /payment/status/:outTradeNo
  A-->>W: status=PAID
```

**要点**：

- 没有配置 `YUNGOUOS_MCH_ID`、`YUNGOUOS_PAY_KEY` 时，创建订单接口会直接报错，**无法收款**。  
- 生产环境异步通知地址必须是 **公网可访问** 的 URL；微信侧通常要求 **HTTPS**（与备案、证书策略有关，以微信及 YunGouOS 当时规则为准）。  
- 本项目中，异步通知路径固定为：`https://你的站点域名/api/v1/payment/notify`（经 Nginx 反代到 API）。

---

## 二、开通支付功能（在 YunGouOS 侧）

### 2.1 你需要准备什么

| 项目 | 说明 |
|------|------|
| 主体资质 | 按 YunGouOS 要求选择：**个人 / 个体户 / 企业** 等，资料与费率不同，以官网为准。 |
| 微信或支付宝 | 通常需在 YunGouOS 流程中完成**微信或支付宝商户**相关授权/审核（由官方与 YunGouOS 引导）。 |
| 认证费用 | 官网说明含一次性**开户/认证服务费**（例如「最低 200 起」类描述，以页面为准）。 |
| 站点已部署 | GEO 已上线，且 Nginx 已将 `/api/` 转到 API 服务，否则无法收到异步通知。 |

### 2.2 典型开通流程（示意）

```mermaid
flowchart LR
  A[注册 YunGouOS 账号] --> B[提交开户资料]
  B --> C[支付认证费用]
  C --> D[平台审核]
  D --> E[微信/支付宝侧审核]
  E --> F[获得商户号与支付密钥]
  F --> G[在 GEO 环境变量中配置]
  G --> H[配置异步通知 URL 并联调]
```

**操作建议**：

1. 打开 [YunGouOS 官网](https://www.yungouos.com)，注册并登录**商户/控制台**（名称可能为「商户中心」「用户中心」等）。  
2. 按向导完成**实名/商户认证**，上传证件、结算信息等。  
3. 完成**付费认证**步骤（若有）。  
4. 等待 **系统审核** 与 **微信/支付宝审核**（时间以官方为准，常见为工作日数小时至数日）。  
5. 审核通过后，进入控制台查找 **商户号** 与 **支付密钥**（见下一节）。

> 若菜单找不到入口，可使用官网底部 **客服电话 / 企业 QQ / 邮箱** 咨询「如何查看商户号和支付密钥」。

---

## 三、如何找到并填写 `YUNGOUOS_MCH_ID`、`YUNGOUOS_PAY_KEY`

这两个值**全部在 YunGouOS 商户后台**，不是微信开放平台里复制的「微信支付商户号」的简单替代关系——请以 YunGouOS 控制台展示为准。

### 3.1 `YUNGOUOS_MCH_ID`（商户号）

**含义**：YunGouOS 为你的应用分配的 **商户标识**，参与下单与签名。

**常见位置（名称供参考，以你看到的为准）**：

- 「**商户信息**」「**账户信息**」「**基本资料**」页中的 **商户号 / 商户ID / mch_id**；  
- 或「**API 对接**」「**开发设置**」相关页面顶部展示的商户号。

**填写到环境变量**：

- 整段复制，**不要**带空格、引号。  
- 示例格式（虚构）：`YUNGOUOS_MCH_ID=1234567890`

### 3.2 `YUNGOUOS_PAY_KEY`（支付密钥 / 签名密钥）

**含义**：与商户号配对的 **API 密钥**，用于签名与**异步通知验签**。泄露后他人可伪造回调，**等同于资金风险**。

**常见位置**：

- 「**密钥管理**」「**支付密钥**」「**API 密钥**」「**安全设置**」等菜单；  
- 部分平台在**首次生成**或**重置**后只显示 **一次**完整密钥——请立即复制保存到密码管理器或运维密管，再写入服务器环境变量。

**填写到环境变量**：

- 原样粘贴，**不要**加引号（除非你的部署方式要求引号包裹特殊字符）。  
- 示例（虚构）：`YUNGOUOS_PAY_KEY=abcdef1234567890xxxxxxxx`

### 3.3 配图说明（为何没有贴官网截图）

YunGouOS 后台会改版，且涉及**你的商户隐私**。建议你本地操作时在关键页面 **自行截图** 归档（打码密钥），并标注日期。下面用**示意图**表示「信息一般出现在配置区」：

```mermaid
flowchart TB
  subgraph console [YunGouOS 商户控制台 - 示意]
    M[商户号 mch_id<br/>→ 对应 YUNGOUOS_MCH_ID]
    K[支付密钥 payKey<br/>→ 对应 YUNGOUOS_PAY_KEY]
    N[异步通知地址配置<br/>→ 与 YUNGOUOS_NOTIFY_URL 一致]
  end
  M --> ENV[服务器 .env]
  K --> ENV
  N --> GEO[GEO API /payment/notify]
```

---

## 四、GEO 项目里要改哪些配置

### 4.1 三个必须一致的变量

| 环境变量 | 作用 | 正确示例（请换成你的域名） |
|----------|------|----------------------------|
| `WEB_URL` | 前端站点根地址；用于支付完成回跳、生产环境 CORS | `https://www.example.com` |
| `YUNGOUOS_NOTIFY_URL` | YunGouOS **异步通知** GEO 的完整 URL | `https://www.example.com/api/v1/payment/notify` |
| `YUNGOUOS_MCH_ID` | YunGouOS 商户号 | 后台复制 |
| `YUNGOUOS_PAY_KEY` | YunGouOS 支付密钥 | 后台复制 |

**重要**：`YUNGOUOS_NOTIFY_URL` 必须与 YunGouOS 控制台里配置的 **异步通知 / 回调 URL** **完全一致**（协议 `http`/`https`、域名、路径、末尾是否带 `/` 都要一致）。

### 4.2 本地开发（`apps/api/.env`）

模板见 `apps/api/.env.example`。典型片段：

```env
YUNGOUOS_MCH_ID=你的商户号
YUNGOUOS_PAY_KEY=你的支付密钥
YUNGOUOS_NOTIFY_URL=http://你的本机或内网穿透地址/api/v1/payment/notify
WEB_URL=http://localhost:3000
```

本地若要被 YunGouOS 回调，需 **内网穿透**（如 ngrok）把公网 URL 指到本机 API，并把该 URL 填进 `YUNGOUOS_NOTIFY_URL` 与 YunGouOS 后台。

### 4.3 生产环境（`docker/.env`，与 `docker-compose.prod.yml` 使用）

在部署文档约定的 `docker/.env`（或由 `.env.production` 复制）中填写，示例见 `docker/.env.prod.example`：

```env
WEB_URL=https://你的域名
YUNGOUOS_MCH_ID=你的商户号
YUNGOUOS_PAY_KEY=你的支付密钥
YUNGOUOS_NOTIFY_URL=https://你的域名/api/v1/payment/notify
```

修改后需 **重启 API 容器** 使环境变量生效，例如：

```bash
docker compose -f docker-compose.prod.yml restart api
```

---

## 五、在 YunGouOS 后台配置异步通知

1. 登录 YunGouOS 商户控制台。  
2. 找到 **支付 / 微信或支付宝 / 开发或回调** 相关设置（名称因产品而异）。  
3. 将 **异步通知地址** 设为：

   `https://你的域名/api/v1/payment/notify`

4. 保存后，在 GEO **账户页** 发起一笔 **小额真实订单** 做联调。  
5. 若长时间未到账务状态，检查：  
   - Nginx 是否把 `location /api/` 代理到 API；  
   - 防火墙 / 安全组是否放行 443；  
   - API 日志是否出现 `[Payment] 签名验证失败`（多为密钥或通知参数不一致）。

---

## 六、联调自检清单

| 步骤 | 检查项 |
|------|--------|
| 1 | `YUNGOUOS_MCH_ID`、`YUNGOUOS_PAY_KEY` 已写入运行环境且已重启 API |
| 2 | `YUNGOUOS_NOTIFY_URL` 与 YunGouOS 后台回调 URL **完全一致** |
| 3 | `WEB_URL` 与浏览器访问地址一致（含 `https`） |
| 4 | 使用 **OWNER** 角色账号在「账户」页发起升级或加油包支付 |
| 5 | 支付完成后订单在库表 `payment_orders` 中变为 `PAID`，套餐或配额已更新 |

---

## 七、安全与合规

- **切勿**将 `YUNGOUOS_PAY_KEY` 提交到 Git；`.env` 应在 `.gitignore` 中。  
- 密钥轮换时：在 YunGouOS 重置密钥 → 更新服务器环境变量 → 重启 API → 确认旧密钥失效后无业务影响。  
- 费率、结算周期、发票等商务问题以 **YunGouOS 合同与控制台说明** 为准。

---

## 八、相关项目文档

- 部署与环境变量总表：[云部署指南](./云部署指南.md)  
- 支付接口说明：[API契约](./API契约.md)（`/payment` 一节）  
- 数据表结构：[数据模型](./数据模型.md)（`payment_orders`）

---

*文档维护：若 YunGouOS 控制台菜单更名，请以官网为准更新本文「第三节」中的菜单叫法，不必改动代码中的环境变量名。*
