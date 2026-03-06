# API 契约与错误码

> 版本：v1.2 | 日期：2026-03-03  
> Base URL: `/api/v1`  
> 认证方式: `Authorization: Bearer <JWT Token>`  
> 内容类型: `application/json`  
> 变更：  
> - v1.2 同步实际实现，新增 subscription、payment、gallery、admin、llm-config、dashboard 接口；补充 publish 扩展接口（ack/confirm/url/cancel）  
> - v1.1 新增关键词蒸馏、收录验证、Persona、一键流水线、重新生成、LLM 性能指标接口

---

## 1. 统一响应格式

### 成功响应

```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "pageSize": 20,
    "total": 100
  }
}
```

### 错误响应

```json
{
  "success": false,
  "error": {
    "code": "AUTH_TOKEN_EXPIRED",
    "message": "Token 已过期，请重新登录",
    "details": {}
  }
}
```

---

## 2. API 接口清单

### 2.1 认证模块 `/auth`

| 方法 | 路径 | 说明 | 认证 |
|---|---|---|---|
| POST | `/auth/register` | 注册（发送验证码） | 否 |
| POST | `/auth/verify` | 验证码校验并完成注册/登录 | 否 |
| POST | `/auth/login` | 登录（发送验证码） | 否 |
| POST | `/auth/refresh` | 刷新 Token | 是 |
| POST | `/auth/logout` | 登出 | 是 |

#### POST /auth/register

```
Request:
{
  "email": "user@example.com"
}

Response 200:
{
  "success": true,
  "data": {
    "message": "验证码已发送"
  }
}
```

#### POST /auth/verify

```
Request:
{
  "email": "user@example.com",
  "code": "123456",
  "type": "register" | "login"
}

Response 200:
{
  "success": true,
  "data": {
    "accessToken": "eyJ...",
    "refreshToken": "eyJ...",
    "expiresIn": 3600,
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "role": "owner",
      "companyId": "uuid" | null
    }
  }
}
```

### 2.2 账户管理 `/accounts`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/accounts` | 获取子账户列表 | owner |
| POST | `/accounts` | 创建子账户 | owner |
| PATCH | `/accounts/:id` | 更新子账户（权限/状态） | owner |
| DELETE | `/accounts/:id` | 禁用子账户 | owner |

#### POST /accounts

```
Request:
{
  "email": "member@example.com",
  "role": "operator" | "viewer"
}

Response 201:
{
  "success": true,
  "data": {
    "id": "uuid",
    "email": "member@example.com",
    "role": "operator",
    "status": "invited"
  }
}
```

### 2.3 企业配置 `/company`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/company` | 获取企业信息 | all |
| POST | `/company` | 创建/更新企业信息 | owner |
| GET | `/company/products` | 获取产品列表 | all |
| POST | `/company/products` | 添加产品 | owner, operator |
| PATCH | `/company/products/:id` | 更新产品 | owner, operator |
| DELETE | `/company/products/:id` | 删除产品 | owner |

#### POST /company

```
Request:
{
  "name": "示例科技有限公司",
  "industry": "technology",
  "description": "专注于 AI 解决方案",
  "website": "https://example.com"
}

Response 200:
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "示例科技有限公司",
    "industry": "technology",
    "description": "专注于 AI 解决方案",
    "website": "https://example.com"
  }
}
```

### 2.4 知识库 `/knowledge`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/knowledge` | 获取知识库文档列表 | all |
| POST | `/knowledge/upload` | 上传文档（PDF/Word/MD） | owner, operator |
| POST | `/knowledge/url` | 导入网页 URL | owner, operator |
| GET | `/knowledge/:id` | 获取文档详情 | all |
| DELETE | `/knowledge/:id` | 删除文档 | owner |

#### POST /knowledge/upload

```
Request: multipart/form-data
  file: <文件>

Response 202:
{
  "success": true,
  "data": {
    "id": "uuid",
    "filename": "产品手册.pdf",
    "status": "processing",
    "message": "文档正在处理中，完成后可查看提取结果"
  }
}
```

### 2.5 选题 `/topics`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/topics/generate` | 自动生成选题 | owner, operator |
| GET | `/topics` | 获取选题列表 | all |
| GET | `/topics/:id` | 获取选题详情 | all |
| PATCH | `/topics/:id` | 编辑选题 | owner, operator |
| DELETE | `/topics/:id` | 删除选题 | owner, operator |

#### POST /topics/generate

```
Request:
{
  "productId": "uuid",
  "count": 10
}

Response 202:
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "status": "processing",
    "message": "正在生成选题，请稍候"
  }
}
```

选题生成完成后通过轮询 `GET /topics?jobId=xxx` 获取结果。

### 2.6 内容 `/content`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/content/generate` | 生成内容 | owner, operator |
| POST | `/content/generate-batch` | 批量生成 | owner, operator |
| GET | `/content` | 获取内容列表 | all |
| GET | `/content/:id` | 获取内容详情 | all |
| PATCH | `/content/:id` | 编辑内容 | owner, operator |
| DELETE | `/content/:id` | 删除内容 | owner, operator |

#### POST /content/generate

```
Request:
{
  "topicId": "uuid"
}

Response 202:
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "status": "processing"
  }
}
```

#### GET /content/:id

```
Response 200:
{
  "success": true,
  "data": {
    "id": "uuid",
    "topicId": "uuid",
    "title": "如何提升 AI 搜索可见度？",
    "content": "...(Markdown 格式)",
    "contentHtml": "...(HTML 格式)",
    "schemaOrg": { ... },
    "wordCount": 1200,
    "qualityCheck": {
      "status": "passed" | "failed" | "pending",
      "score": 85,
      "checkedAt": "2026-02-26T10:00:00Z"
    },
    "status": "draft" | "checked" | "published",
    "createdAt": "2026-02-26T10:00:00Z"
  }
}
```

### 2.7 质量检查 `/quality`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/quality/check` | 执行质量检查 | owner, operator |
| GET | `/quality/report/:contentId` | 获取检查报告 | all |

#### GET /quality/report/:contentId

```
Response 200:
{
  "success": true,
  "data": {
    "contentId": "uuid",
    "overallScore": 85,
    "passed": true,
    "checks": [
      {
        "rule": "title_direct_answer",
        "name": "标题直答",
        "passed": true,
        "detail": "标题包含疑问句式并直接回答"
      },
      {
        "rule": "first_paragraph",
        "name": "首段核心观点",
        "passed": true,
        "detail": "首段 98 字包含核心观点"
      },
      {
        "rule": "schema_org",
        "name": "Schema.org 标记",
        "passed": false,
        "detail": "缺少 dateModified 字段",
        "fix": "添加 dateModified 字段"
      }
    ],
    "originalityScore": 92,
    "sensitiveWords": [],
    "checkedAt": "2026-02-26T10:00:00Z"
  }
}
```

### 2.8 发布 `/publish`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/publish` | 创建发布任务 | owner, operator |
| GET | `/publish` | 获取发布记录列表 | all |
| GET | `/publish/:id` | 获取发布详情 | all |
| POST | `/publish/:id/ack` | 确认开始发布（插件调用） | owner, operator |
| POST | `/publish/:id/confirm` | 确认发布成功 | owner, operator |
| POST | `/publish/:id/url` | 补填发布链接 | owner, operator |
| POST | `/publish/:id/retry` | 重试失败的发布 | owner, operator |
| POST | `/publish/:id/cancel` | 取消发布任务 | owner, operator |
| DELETE | `/publish/:id` | 删除发布记录 | owner |

#### POST /publish

```
Request:
{
  "contentId": "uuid",
  "platform": "zhihu",
  "accountId": "uuid"
}

Response 202:
{
  "success": true,
  "data": {
    "id": "uuid",
    "status": "queued",
    "message": "发布任务已加入队列"
  }
}
```

### 2.9 引用监测 `/citations`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/citations` | 获取引用记录 | all |
| GET | `/citations/stats` | 获取引用统计 | all |
| GET | `/citations/trend` | 获取引用趋势 | all |
| POST | `/citations/check` | 手动触发引用监测 | owner, operator |
| GET | `/citations/analysis` | 高级引用分析（位置评分/竞品/建议） | all |

#### GET /citations/stats

```
Request Query: ?startDate=2026-02-01&endDate=2026-02-26

Response 200:
{
  "success": true,
  "data": {
    "totalCitations": 45,
    "byModel": {
      "doubao": 15,
      "deepseek": 20,
      "qwen": 10
    },
    "byContent": [
      {
        "contentId": "uuid",
        "title": "如何提升 AI 搜索可见度？",
        "citations": 12
      }
    ],
    "citationRate": 0.15
  }
}
```

#### GET /citations/trend

```
Request Query: ?period=daily&startDate=2026-02-01&endDate=2026-02-26

Response 200:
{
  "success": true,
  "data": {
    "period": "daily",
    "points": [
      { "date": "2026-02-01", "citations": 3 },
      { "date": "2026-02-02", "citations": 5 }
    ]
  }
}
```

### 2.10 关键词蒸馏 `/keywords`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/keywords/distill` | 从行业大词蒸馏长尾关键词 | owner, operator |
| GET | `/keywords/:productId` | 获取产品的关键词树 | all |

#### POST /keywords/distill

```
Request:
{
  "productId": "uuid",
  "seedKeywords": ["AI 搜索优化"]  // 可选，不传则自动从行业库提取
}

Response 202:
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "status": "processing"
  }
}
```

#### GET /keywords/:productId

```
Response 200:
{
  "success": true,
  "data": {
    "productId": "uuid",
    "tree": [
      {
        "level": "industry",
        "keyword": "AI 搜索优化",
        "children": [
          {
            "level": "mid",
            "keyword": "GEO 内容优化",
            "children": [
              { "level": "longtail", "keyword": "如何让豆包引用我的文章" },
              { "level": "longtail", "keyword": "DeepSeek 品牌可见度提升方法" }
            ]
          }
        ]
      }
    ],
    "updatedAt": "2026-02-26T10:00:00Z"
  }
}
```

### 2.11 收录验证 `/indexing`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/indexing/verify` | 手动触发收录验证 | owner, operator |
| GET | `/indexing/:publicationId` | 获取收录状态 | all |

#### POST /indexing/verify

```
Request:
{
  "publicationId": "uuid"
}

Response 202:
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "status": "processing"
  }
}
```

#### GET /indexing/:publicationId

```
Response 200:
{
  "success": true,
  "data": {
    "publicationId": "uuid",
    "results": [
      { "aiModel": "doubao", "indexed": true, "verifiedAt": "2026-02-26T10:00:00Z" },
      { "aiModel": "deepseek", "indexed": false, "verifiedAt": "2026-02-26T10:00:00Z", "suggestion": "建议增加 Schema.org 标记" },
      { "aiModel": "qwen", "indexed": true, "verifiedAt": "2026-02-26T10:00:00Z" }
    ],
    "overallStatus": "partial"
  }
}
```

### 2.12 Persona `/personas`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/personas` | 获取 Persona 列表 | all |
| POST | `/personas` | 创建自定义 Persona | owner, operator |
| DELETE | `/personas/:id` | 删除 Persona | owner |

#### POST /personas

```
Request:
{
  "name": "采购经理",
  "description": "负责企业采购决策的中层管理者",
  "systemPrompt": "你是一名大型企业的采购经理，正在为公司寻找合适的解决方案。"
}

Response 201:
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "采购经理",
    "description": "负责企业采购决策的中层管理者",
    "type": "custom"
  }
}
```

### 2.13 一键流水线 `/pipeline`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/pipeline/run` | 一键执行：生成→检查→发布 | owner, operator |
| GET | `/pipeline/:id` | 查询流水线状态 | all |

#### POST /pipeline/run

```
Request:
{
  "topicIds": ["uuid1", "uuid2"],
  "platform": "zhihu",
  "accountId": "uuid",
  "autoPublish": true  // false 则检查通过后暂停等待确认
}

Response 202:
{
  "success": true,
  "data": {
    "pipelineId": "uuid",
    "status": "running",
    "steps": [
      { "step": "generate", "status": "processing" },
      { "step": "quality_check", "status": "pending" },
      { "step": "publish", "status": "pending" }
    ]
  }
}
```

### 2.14 重新生成 `/content/regenerate`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/content/:id/regenerate` | 重新生成内容 | owner, operator |
| GET | `/content/:id/versions` | 获取内容历史版本 | all |

#### POST /content/:id/regenerate

```
Request:
{
  "angle": "case_study",  // problem_solving | comparison | case_study | data_insight
  "provider": "deepseek"  // 可选，指定 LLM
}

Response 202:
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "version": 2,
    "status": "processing"
  }
}
```

### 2.15 LLM 性能指标 `/llm-metrics`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/llm-metrics` | 获取 LLM 调用聚合指标 | owner |
| GET | `/llm-metrics/detail` | 获取单次调用明细 | owner |

#### GET /llm-metrics

```
Request Query: ?startDate=2026-02-01&endDate=2026-02-26

Response 200:
{
  "success": true,
  "data": {
    "byProvider": [
      {
        "provider": "deepseek",
        "totalCalls": 150,
        "successRate": 0.97,
        "avgLatencyMs": 3200,
        "totalTokens": 450000,
        "estimatedCost": 450
      },
      {
        "provider": "qwen",
        "totalCalls": 80,
        "successRate": 0.95,
        "avgLatencyMs": 2800,
        "totalTokens": 200000,
        "estimatedCost": 200
      }
    ],
    "period": { "start": "2026-02-01", "end": "2026-02-26" }
  }
}
```

### 2.16 计费 `/billing`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/billing/balance` | 查询余额 | owner |
| POST | `/billing/recharge` | 充值 | owner |
| GET | `/billing/transactions` | 消费记录 | owner |

#### GET /billing/balance

```
Response 200:
{
  "success": true,
  "data": {
    "balance": 5000,
    "currency": "CNY",
    "unit": "分"
  }
}
```

### 2.17 任务状态 `/jobs`

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/jobs/:id` | 查询异步任务状态 | all |

```
Response 200:
{
  "success": true,
  "data": {
    "id": "uuid",
    "type": "topic_generate" | "content_generate" | "publish",
    "status": "pending" | "processing" | "completed" | "failed",
    "progress": 60,
    "result": { ... },
    "error": null,
    "createdAt": "2026-02-26T10:00:00Z",
    "completedAt": "2026-02-26T10:01:00Z"
  }
}
```

### 2.18 插件协同 `/extension`

#### 网页端接口（JWT 认证）

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/extension/web/token` | 生成/获取插件配对 Token | owner, operator |
| POST | `/extension/web/token/reset` | 重置插件 Token | owner, operator |
| GET | `/extension/web/status` | 查看插件连接状态 | all |
| GET | `/extension/web/accounts` | 获取平台账号列表 | all |
| POST | `/extension/web/accounts` | 添加平台账号 | owner, operator |
| DELETE | `/extension/web/accounts/:id` | 删除平台账号 | owner |

#### POST /extension/web/token

```
Response 201:
{
  "success": true,
  "data": {
    "token": "随机64位hex字符串",
    "createdAt": "2026-02-28T10:00:00Z"
  }
}
```

#### GET /extension/web/status

```
Response 200:
{
  "success": true,
  "data": {
    "connected": true,
    "online": true,
    "lastSeen": "2026-02-28T10:00:00Z",
    "userAgent": "AIGEO Extension/1.0"
  }
}
```

#### 插件端接口（Extension Token 认证，Header: `X-Extension-Token`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/extension/plugin/heartbeat` | 心跳 + 获取待执行任务 |
| POST | `/extension/plugin/ack-task` | 确认领取任务 |
| POST | `/extension/plugin/publish-result` | 回报发布结果 |
| POST | `/extension/plugin/account-status` | 回报账号登录状态 |

#### GET /extension/plugin/heartbeat

```
Response 200:
{
  "success": true,
  "data": {
    "tasks": [
      {
        "publicationId": "uuid",
        "platform": "zhihu",
        "accountDisplayName": "知乎-张三",
        "title": "文章标题",
        "content": "Markdown内容",
        "contentHtml": "HTML内容"
      }
    ]
  }
}
```

#### POST /extension/plugin/publish-result

```
Request:
{
  "publicationId": "uuid",
  "success": true,
  "url": "https://zhuanlan.zhihu.com/p/123456",
  "errorMsg": ""
}

Response 200:
{
  "success": true,
  "data": { "publicationId": "uuid" }
}
```

### 2.19 订阅管理 `/subscription` (v1.2 新增)

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/subscription` | 获取当前套餐与用量 | owner |
| GET | `/subscription/plans` | 获取所有套餐列表 | all |
| POST | `/subscription/upgrade` | 升级套餐 | owner |
| POST | `/subscription/cancel` | 取消订阅 | owner |
| GET | `/subscription/boosters` | 获取充值包列表 | all |
| POST | `/subscription/boosters/buy` | 购买充值包 | owner |

### 2.20 支付 `/payment` (v1.2 新增)

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/payment/create-upgrade` | 创建套餐升级订单 | owner |
| POST | `/payment/create-booster` | 创建充值包订单 | owner |
| POST | `/payment/notify` | 支付回调（YunGouOS，无需认证） | 公开 |
| GET | `/payment/status/:outTradeNo` | 查询支付状态 | owner |
| GET | `/payment/orders` | 获取订单列表 | owner |

### 2.21 企业图库 `/gallery` (v1.2 新增)

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| POST | `/gallery/upload` | 上传图片 | owner, operator |
| GET | `/gallery` | 获取相册与图片列表 | all |
| GET | `/gallery/images` | 按相册查询图片 | all |
| DELETE | `/gallery/:id` | 删除图片 | owner |
| DELETE | `/gallery/album/:name` | 删除整个相册 | owner |

### 2.22 LLM 配置 `/llm-config` (v1.2 新增)

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/llm-config` | 获取企业 LLM 配置 | owner |
| PUT | `/llm-config` | 保存 LLM 配置（Provider 开关、首选模型等） | owner |
| PUT | `/llm-config/models` | 更新自定义模型列表 | owner |
| DELETE | `/llm-config/models` | 恢复默认模型列表 | owner |
| GET | `/llm-config/usage` | 获取 LLM 用量统计 | owner |

### 2.23 工作台 `/dashboard` (v1.2 新增)

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/dashboard/overview` | 获取工作台概览数据（选题/内容/发布/引用统计） | all |

### 2.24 管理后台 `/admin` (v1.2 新增)

> 需要 SUPER_ADMIN 角色

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/admin/stats` | 运营总览统计 |
| GET | `/admin/stats/user-trend` | 7 天用户注册趋势 |
| GET | `/admin/stats/revenue-trend` | 7 天收入趋势 |
| GET | `/admin/users` | 用户列表（分页/搜索/套餐筛选） |
| PATCH | `/admin/users/:id/status` | 禁用/启用用户 |
| PATCH | `/admin/users/:id/plan` | 修改用户套餐 |
| GET | `/admin/orders` | 支付订单列表 |
| GET | `/admin/llm-stats` | LLM 调用统计（7 天） |
| GET | `/admin/system` | 系统信息（数据库/环境/表行数） |

### 2.25 文章配置 `/company/article-config` (v1.2 新增)

| 方法 | 路径 | 说明 | 权限 |
|---|---|---|---|
| GET | `/company/article-config` | 获取文章配置 | all |
| PUT | `/company/article-config` | 保存文章配置（人设/语气/字数/受众/禁用词） | owner |

---

## 3. 错误码定义

### 3.1 通用错误（1xxx）

| 错误码 | 常量 | HTTP 状态码 | 说明 |
|---|---|---|---|
| 1000 | INTERNAL_ERROR | 500 | 服务内部错误 |
| 1001 | INVALID_PARAMS | 400 | 请求参数无效 |
| 1002 | NOT_FOUND | 404 | 资源不存在 |
| 1003 | RATE_LIMITED | 429 | 请求频率超限 |
| 1004 | SERVICE_UNAVAILABLE | 503 | 服务暂时不可用 |

### 3.2 认证错误（2xxx）

| 错误码 | 常量 | HTTP 状态码 | 说明 |
|---|---|---|---|
| 2001 | AUTH_CODE_INVALID | 401 | 验证码无效或已过期 |
| 2002 | AUTH_TOKEN_EXPIRED | 401 | Token 已过期 |
| 2003 | AUTH_TOKEN_INVALID | 401 | Token 无效 |
| 2004 | AUTH_ACCOUNT_LOCKED | 403 | 账户已锁定 |
| 2005 | AUTH_PERMISSION_DENIED | 403 | 无操作权限 |
| 2006 | AUTH_EMAIL_EXISTS | 409 | 邮箱已注册 |

### 3.3 业务错误（3xxx）

| 错误码 | 常量 | HTTP 状态码 | 说明 |
|---|---|---|---|
| 3001 | COMPANY_NOT_CONFIGURED | 400 | 未配置企业信息 |
| 3002 | KNOWLEDGE_EMPTY | 400 | 知识库为空 |
| 3003 | TOPIC_LIMIT_EXCEEDED | 400 | 选题数量超限 |
| 3004 | CONTENT_QUALITY_FAILED | 400 | 内容质量检查未通过 |
| 3005 | PUBLISH_PLATFORM_ERROR | 502 | 平台发布失败 |
| 3006 | PUBLISH_ACCOUNT_INVALID | 400 | 发布账号无效 |
| 3007 | INDEXING_VERIFY_FAILED | 502 | 收录验证查询失败 |
| 3008 | PIPELINE_STEP_FAILED | 500 | 流水线步骤执行失败 |
| 3009 | CONTENT_VERSION_NOT_FOUND | 404 | 内容版本不存在 |
| 3010 | EXTENSION_NOT_CONNECTED | 400 | 浏览器插件未连接 |
| 3011 | EXTENSION_TOKEN_INVALID | 401 | 插件 Token 无效 |
| 3012 | ACCOUNT_NOT_CONNECTED | 400 | 平台账号未登录或已过期 |

### 3.4 计费错误（4xxx）

| 错误码 | 常量 | HTTP 状态码 | 说明 |
|---|---|---|---|
| 4001 | BILLING_INSUFFICIENT | 402 | 余额不足 |
| 4002 | BILLING_RECHARGE_FAILED | 500 | 充值失败 |

### 3.5 LLM 错误（5xxx）

| 错误码 | 常量 | HTTP 状态码 | 说明 |
|---|---|---|---|
| 5001 | LLM_PROVIDER_ERROR | 502 | LLM 服务调用失败 |
| 5002 | LLM_TIMEOUT | 504 | LLM 调用超时 |
| 5003 | LLM_ALL_PROVIDERS_DOWN | 503 | 所有 LLM 服务不可用 |
| 5004 | LLM_RATE_LIMITED | 429 | LLM API 限流 |
