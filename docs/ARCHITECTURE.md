# 系统架构设计

> 版本：v1.2 | 日期：2026-03-03  
> 变更：  
> - v1.2 同步实际技术栈（Next.js 16/React 19/Tailwind 4/Node 22）、目录结构、模块边界，反映真实实现  
> - v1.1 新增 KeywordService、IndexingService、PersonaService、PipelineService、LLMMetricsService 模块

---

## 1. 技术选型确认

| 层级 | 规划 | 实际使用 | 说明 |
|---|---|---|---|
| **前端框架** | Next.js 14 (App Router) | **Next.js 16 + React 19** (App Router) | 升级到最新版 |
| **UI 库** | shadcn/ui + Tailwind CSS | **Tailwind CSS 4**（原生 CSS，无 shadcn/ui） | 使用 `@tailwindcss/postcss` 插件，手写组件 |
| **状态管理** | Zustand | **React useState + useEffect** | 未引入 Zustand，使用 React 原生状态管理 |
| **图表** | Recharts | **Recharts** | ✅ 如规划 |
| **表单** | React Hook Form + Zod | **原生 useState 表单**（后端用 Zod 校验） | 前端未引入 React Hook Form |
| **后端框架** | Hono | **Hono** | ✅ 如规划 |
| **运行时** | Node.js 20+ | **Node.js 22** (Docker Alpine) | 升级到 22 |
| **关系数据库** | PostgreSQL | **PostgreSQL 16** | ✅ 如规划 |
| **ORM** | Prisma | **Prisma** | ✅ 如规划 |
| **向量数据库** | Qdrant | **Qdrant v1.12.5**（已部署，**Embedding 代码未接入**） | 容器运行中，但知识库向量化功能未实现 |
| **缓存/队列** | Redis + BullMQ | **Redis 7**（缓存/限流），**无 BullMQ**（Job 表 + `.catch()` 异步） | 任务队列未使用 BullMQ，改用简易异步方案 |
| **LLM 接入** | DeepSeek / 千问 / 豆包 | **8 家**：DeepSeek / 千问 / 豆包 / 文心 / Kimi / 智谱 / 星火 / 混元 | 超出规划，统一接口 + Fallback |
| **浏览器插件** | Chrome Extension (Manifest V3) | **Chrome Extension (Manifest V3)** | ✅ 如规划，名称「AIGEO 发布助手」 |
| **容器化** | Docker + Docker Compose | **Docker + Docker Compose** | ✅ 如规划，含生产 Nginx 配置 |
| **认证** | JWT + 邮箱验证码 | **JWT + 邮箱验证码 (nodemailer)** | ✅ 如规划 |
| **支付** | 未规划 | **YunGouOS** | 新增，支持微信/支付宝 |
| **Monorepo** | Turborepo | **Turborepo + pnpm workspaces** | ✅ 如规划 |
| **包管理** | 未明确 | **pnpm 10.30** | — |

---

## 2. 项目结构（Monorepo）

```
geo-system/
├── apps/
│   ├── web/                     # Next.js 16 前端 (端口 3000)
│   │   ├── src/
│   │   │   ├── app/             # App Router 页面
│   │   │   │   ├── (main)/      # 主业务页面（dashboard, content, publish, analytics 等）
│   │   │   │   ├── (admin)/     # 管理后台页面
│   │   │   │   └── login/       # 登录页
│   │   │   ├── components/      # UI 组件
│   │   │   │   ├── layout/      # MainLayout 主布局
│   │   │   │   └── onboarding/  # 新手引导组件
│   │   │   └── lib/             # 前端工具（auth, api, china-regions）
│   │   ├── Dockerfile           # 多阶段构建 (standalone)
│   │   ├── next.config.ts       # API 代理配置
│   │   └── postcss.config.mjs   # Tailwind 4 PostCSS 插件
│   ├── api/                     # Hono 后端 (端口 3001)
│   │   ├── src/
│   │   │   ├── app.ts           # 应用入口 + 路由注册
│   │   │   ├── routes/          # 22 个 API 路由模块
│   │   │   ├── services/        # 业务服务（选题/内容/质量/引用监测）
│   │   │   ├── lib/llm/         # 8 家 LLM Provider 统一接口
│   │   │   └── middleware/      # auth, admin-auth, extension-auth, quota-guard, rate-limiter, error-handler
│   │   ├── prisma/              # 数据库 Schema + 迁移
│   │   ├── Dockerfile           # Node 22 Alpine
│   │   └── .env.example         # 环境变量模板
│   └── extension/               # Chrome 扩展「AIGEO 发布助手」
│       ├── manifest.json        # Manifest V3, 覆盖 6 个平台
│       ├── background.js        # Service Worker (轮询/任务调度)
│       ├── content.js           # Content Script (登录检测/内容注入)
│       ├── popup.html/js        # 配置 + 任务列表 UI
│       └── icons/               # 图标
├── packages/
│   └── shared/                  # 共享类型(types)、错误码(errors)、常量(constants)
├── docker/
│   ├── docker-compose.yml       # 开发环境（PostgreSQL/Redis/Qdrant）
│   ├── docker-compose.prod.yml  # 生产环境（含 API/Web/Nginx）
│   ├── .env.production          # 生产环境变量模板
│   ├── nginx/nginx.conf         # Nginx 反向代理
│   └── seed.sql                 # 测试数据
├── docs/                        # 项目文档
├── turbo.json                   # Turborepo 配置
├── pnpm-workspace.yaml          # pnpm workspace
├── STARTUP_GUIDE.md             # 本地开发指南
└── DEPLOY_GUIDE.md              # 生产部署指南
```

---

## 3. 模块架构与边界

```
┌─────────────────────────────────────────────────────┐
│                    前端界面层                          │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐  │
│  │ 登录/注册 │ │ 企业配置  │ │ 工作流   │ │ 数据看板│  │
│  │          │ │ 知识库   │ │ 选题→发布 │ │ 引用监测│  │
│  └──────────┘ └──────────┘ └──────────┘ └────────┘  │
│  ┌──────────┐ ┌──────────┐                           │
│  │ 账户管理  │ │ 充值/账单 │                           │
│  └──────────┘ └──────────┘                           │
└───────────────────────┬─────────────────────────────┘
                        │ HTTP API (JSON)
┌───────────────────────┴─────────────────────────────┐
│                   API 网关层                          │
│  认证中间件 → 限流中间件 → 路由分发 → 日志中间件       │
└───────────────────────┬─────────────────────────────┘
                        │
┌───────────────────────┴─────────────────────────────┐
│                   业务逻辑层                          │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ │
│  │ AuthService   │ │ CompanyService│ │ TopicService  │ │
│  │ 认证/账户/权限 │ │ 企业/产品/知识 │ │ 选题生成     │ │
│  └──────────────┘ └──────────────┘ └──────────────┘ │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ │
│  │ContentService │ │QualityService │ │PublishService │ │
│  │ 内容生成      │ │ 质量检查      │ │ 平台发布     │ │
│  └──────────────┘ └──────────────┘ └──────────────┘ │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ │
│  │CitationService│ │BillingService │ │ LLMService   │ │
│  │ 引用监测      │ │ 计费/充值     │ │ 模型调度     │ │
│  └──────────────┘ └──────────────┘ └──────────────┘ │
└───────────────────────┬─────────────────────────────┘
                        │
┌───────────────────────┴─────────────────────────────┐
│                  基础设施层                            │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐  │
│  │PostgreSQL │ │  Qdrant  │ │  Redis   │ │Job 表  │  │
│  │(业务数据) │ │(向量检索) │ │(缓存/限流)│ │(异步任务)│  │
│  └──────────┘ └──────────┘ └──────────┘ └────────┘  │
│  ┌──────────────────────┐ ┌──────────────┐           │
│  │ LLM Providers (8家)   │ │Chrome Extension│           │
│  │ DS/千问/豆包/文心/Kimi │ │  AIGEO发布助手 │           │
│  │ /智谱/星火/混元        │ │  (6平台发布)  │           │
│  └──────────────────────┘ └──────────────┘           │
└─────────────────────────────────────────────────────┘
```

---

## 4. 模块边界定义

| 模块 | 职责 | 状态 | 对外接口 |
|---|---|---|---|
| AuthService | 注册、登录、Token 管理、主子账户、权限 | ✅ 已实现 | `/auth/*`, `/accounts/*` |
| CompanyService | 企业信息 CRUD、产品管理、文章配置 | ✅ 已实现 | `/company/*` |
| KnowledgeService | 知识库文档上传/管理 | ⚠️ 上传已实现，**向量化未接入** | `/knowledge/*` |
| KeywordService | 关键词蒸馏（行业→中→长尾三级）、关键词树 CRUD | ✅ 已实现 | `/keywords/*` |
| TopicService | 选题生成（基于蒸馏关键词）、选题 CRUD | ✅ 已实现 | `/topics/*` |
| ContentService | 调用 LLM 生成内容、重新生成、版本管理、批量生成 | ✅ 已实现 | `/content/*` |
| QualityService | GEO 8 项规则检查、质量报告 | ✅ 已实现 | `/quality/*` |
| PublishService | Chrome 扩展协同发布、状态跟踪、重试 | ✅ 已实现 | `/publish/*` |
| ExtensionService | 插件 Token、心跳、平台账号、任务下发/回报 | ✅ 已实现 | `/extension/*` |
| IndexingService | 收录验证 | ⚠️ **模拟实现** | `/indexing/*` |
| PersonaService | Persona CRUD（系统预置+自定义） | ✅ 已实现 | `/personas/*` |
| CitationService | AI 引用监测、高级分析（位置/竞品/建议） | ✅ 已实现 | `/citations/*` |
| PipelineService | 一键流水线编排（生成→检查→发布） | ✅ 已实现 | `/pipeline/*` |
| SubscriptionService | 订阅套餐管理、用量统计、充值包 | ✅ 已实现（**PRD 外新增**） | `/subscription/*` |
| PaymentService | YunGouOS 支付、订单管理、支付回调 | ✅ 已实现（**PRD 外新增**） | `/payment/*` |
| BillingService | 钱包余额、充值、消费记录 | ✅ 已实现 | `/billing/*` |
| GalleryService | 企业图库、相册管理 | ✅ 已实现（**PRD 外新增**） | `/gallery/*` |
| LLMService | 8 家 Provider 统一调用、Fallback、日志采集 | ✅ 已实现 | 内部服务 |
| LLMMetricsService | LLM 调用指标聚合 | ✅ 已实现 | `/llm-metrics/*` |
| LLMConfigService | 用户自定义 LLM Provider 配置 | ✅ 已实现（**PRD 外新增**） | `/llm-config/*` |
| DashboardService | 工作台概览统计 | ✅ 已实现（**PRD 外新增**） | `/dashboard/*` |
| AdminService | 管理后台（用户/订单/LLM/系统） | ✅ 已实现（**PRD 外新增**） | `/admin/*` |

---

## 5. 核心数据流

### 5.1 内容生产流（主流程）

```
客户选择产品 → KeywordService.distill()                    [✅ 已实现]
                  ├─ 行业大词提取
                  ├─ 调用 LLM 蒸馏中间词
                  └─ 调用 LLM 蒸馏长尾词 (支持区域筛选)
                      ↓
              TopicService.generate()                       [✅ 已实现]
                  ├─ 读取蒸馏关键词(KeywordTree)
                  ├─ 读取企业配置(articleConfig)
                  └─ 调用 LLM 生成选题(LLMService → LLMCallLog)
                      ↓
              客户确认选题
                      ↓
              ContentService.generate()                     [✅ 已实现]
                  ├─ 读取知识库内容(PostgreSQL，⚠️ Qdrant 语义检索未接入)
                  ├─ 构建 GEO Prompt (含引用反馈/质量反馈)
                  ├─ 调用 LLM 生成内容(LLMService → LLMCallLog)
                  └─ 可插入企业图库图片
                      ↓
              [不满意?] → ContentService.regenerate(angle, provider)  [✅ 已实现]
                  └─ 保存新版本(ContentVersion)
                      ↓
              QualityService.check()                        [✅ 已实现]
                  ├─ GEO 8 项规则检查
                  └─ 生成 QualityReport
                      ↓ (通过)
              PublishService.publish() [Extension 协同]     [✅ 已实现]
                  ├─ 创建发布任务 (QUEUED → PENDING_EXTENSION)
                  ├─ Chrome 插件心跳轮询拉取任务
                  ├─ 插件 ack → 复制内容到剪贴板 → 跳转平台发布页
                  └─ 插件回报结果，更新发布状态
                      ↓
              IndexingService.verify()                      [⚠️ 模拟实现]
                  ├─ 当前为 simulateIndexingVerify
                  └─ 需接入真实 AI 模型查询
                      ↓
              CitationService.monitor()                     [✅ 已实现]
                  ├─ 向豆包/DeepSeek/千问发送关键词查询
                  ├─ 检测 AI 回复是否引用了企业内容
                  ├─ 高级分析（位置评分/竞品/建议）
                  └─ 存储 Citation 记录
```

### 5.2 计费流

```
操作触发 → BillingService.checkBalance()
              ├─ 余额充足 → 执行操作 → 扣费
              └─ 余额不足 → 拒绝操作 → 提示充值
```

### 5.3 一键流水线

```
PipelineService.run(topicIds, platform)
    ├─ Step 1: ContentService.generate() [逐个]
    │     └─ 失败 → Pipeline 标记 FAILED
    ├─ Step 2: QualityService.check()
    │     └─ 不通过 → Pipeline 标记 PAUSED，等待用户处理
    └─ Step 3: PublishService.publish()
          └─ 完成 → Pipeline 标记 COMPLETED
```
