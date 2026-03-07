# AGENTS.md

## Cursor Cloud 专用说明

### 项目概览
GEO（智荐通）— Turborepo monorepo，包含三个应用：Next.js 16 前端（`apps/web`，端口 3000）、Hono API 后端（`apps/api`，端口 3001）、Chrome 插件（`apps/extension`）。完整启动指南见 `STARTUP_GUIDE.md`。

### 基础服务（Docker）
启动命令：`sudo docker compose -f docker/docker-compose.yml up -d`
- **PostgreSQL 16** 端口 54320
- **Redis 7** 端口 16379
- **Qdrant** 端口 16333（可选，启动失败会优雅降级）

Docker 守护进程需先启动：`sudo dockerd &>/tmp/dockerd.log &`（等待约 3 秒再执行 docker 命令）。

### 数据库
- 容器启动后执行 `pnpm --filter @geo/api db:push` 同步表结构。
- 后端 `.env` 必须存在于 `apps/api/.env`（不存在时从 `.env.example` 复制）。

### 开发服务器
- `pnpm dev` 通过 Turborepo 同时启动前后端。
- `pnpm dev:api` / `pnpm dev:web` 单独启动。

### 测试
- `pnpm --filter @geo/api test` 运行 Vitest（9 个测试在 `src/lib/*.test.ts`）。
- 各包暂未配置 lint 脚本（turbo lint 执行 0 个任务）。

### 开发环境认证
- 开发环境短信验证码固定为 `888888`（`NODE_ENV=development`）。
- 未配置阿里云凭证时跳过短信发送（仅打印日志）。
- 登录流程需先获取滑块 token：`GET /api/v1/auth/captcha-token`，再传入 `send-code` 请求体。

### 自动发布流程
- 文章生成完成后，BullMQ worker 调用 `tryAutoPublish()`（`services/auto-publisher.ts`），自动质检并创建 `PENDING_EXTENSION` 发布任务。
- 配置存储在 `Company.autoPublishConfig` JSON 字段，通过 `GET/PUT /company/auto-publish-config` 管理。
- Chrome 插件轮询心跳获取任务，popup 直接调 API 并打开平台编辑页，content script 自动填充标题和正文。
- **MV3 注意事项**：popup.js 已改为直接调用 API + `chrome.tabs.create`，不依赖 service worker（避免 worker 休眠导致静默失败）。任务数据通过 `chrome.storage.local` 传递给 content script。
- `scripts/init-super-admin.ts` 创建的 `SUPER_ADMIN` 账户默认 `FREE` 套餐（0 配额），测试文章生成前需升级为 `YEARLY_ULTIMATE`。

### 已知问题
- `@geo/shared` 的 build（`tsc`）会失败，因为没有本地 `typescript` devDependency。不影响 `pnpm dev`，因为 `tsx` 和 `next dev` 直接消费 `.ts` 源文件。
- `pnpm.onlyBuiltDependencies` 已在根 `package.json` 配置；`msgpackr-extract` 的构建脚本被故意忽略。
- Cloud Agent VM 网络无法访问 CSDN（`passport.csdn.net`）。

### 语言规范
- **所有输出一律使用中文**，包括界面文字、注释说明、提交信息、文档等。
- 代码中的变量名、函数名、技术术语（如 API、token、service worker 等）保持英文原样，不强制翻译。
