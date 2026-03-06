# GEO 项目本地启动与开发说明文档

> 更新日期：2026-03-05

本指南将帮助你了解如何在本地手动启动和运行此项目，以及如何排查常见的启动问题。

## 1. 环境准备

确保你的本地开发环境已经安装了以下软件：
- **Node.js**: 推荐版本 22.x（项目 Docker 使用 Node 22 Alpine）
- **pnpm**: 版本 10.30+（可通过 `npm install -g pnpm` 安装）
- **Docker Desktop**: 用于运行数据库和依赖服务（PostgreSQL 16, Redis 7, Qdrant 1.12.5）

## 2. 启动基础服务 (Docker)

项目依赖 PostgreSQL、Redis 和 Qdrant，这些服务都配置在 `docker-compose.yml` 中。

1. **确保 Docker Desktop 已运行**
   - 打开 Docker Desktop 客户端，确认状态栏显示 "Docker Desktop is running"
   - 如果未运行，从开始菜单或桌面快捷方式启动

2. **启动依赖服务**
   打开终端（PowerShell/CMD），进入项目根目录，执行：
   ```bash
   docker-compose -f docker/docker-compose.yml up -d
   ```

3. **验证服务状态**
   ```bash
   docker ps
   ```
   应看到以下容器都在 `healthy` 状态：
   - `docker-postgres-1` (端口 54320)
   - `docker-redis-1` (端口 16379)
   - `docker-qdrant-1` (端口 16333)

*注：为了避免 Windows 本地端口占用问题，`docker-compose.yml` 中将 PostgreSQL 映射端口调整为 `54320`，Redis 为 `16379`，Qdrant 为 `16333`。*

## 3. 同步数据库

在第一次运行，或者后端表结构（`prisma/schema.prisma`）发生变化时，需要推送数据库结构。

在项目根目录执行：
```bash
pnpm --filter @geo/api db:push
```

*(如果你更喜欢通过 Web UI 查看和管理数据库里的数据，可以运行 `pnpm db:studio`)*

## 4. 启动项目前后端服务

在项目根目录下，执行以下命令即可通过 TurboRepo 一键同时启动前端 Web 服务和后端 API 服务：

```bash
pnpm dev
```

启动成功后，终端会有如下输出提示：
- **前端服务地址**: [http://localhost:3000](http://localhost:3000)
- **后端 API 地址**: [http://localhost:3001](http://localhost:3001)

此时，你可以打开浏览器访问 `http://localhost:3000` 进入系统。

## 5. 验证启动成功

打开浏览器访问以下地址验证：
- 前端首页：`http://localhost:3000` (应显示登录页)
- 后端 API：`http://localhost:3001` (应返回 404 或 API 信息)

## 6. 关闭项目

当你完成开发或测试，需要关闭项目时，按照以下步骤操作：

### 6.1 停止前后端服务

在运行 `pnpm dev` 的终端窗口中：
- 按 `Ctrl + C` 停止服务
- 如果提示确认，再按一次 `Ctrl + C` 或输入 `Y` 确认

**注意**：Windows 上有时 `Ctrl+Z` 或关闭终端窗口会导致 Node 进程仍在后台运行，造成端口占用。建议始终使用 `Ctrl+C` 正常退出。

### 6.2 停止 Docker 容器

在项目根目录执行以下命令停止所有依赖服务：

```bash
# 停止容器（保留数据，下次启动更快）
docker-compose -f docker/docker-compose.yml stop

# 或者完全删除容器（下次启动需要重新创建）
docker-compose -f docker/docker-compose.yml down
```

两者的区别：
- `stop`：暂停容器，保留数据卷，下次 `up` 启动很快
- `down`：删除容器，数据仍保留在卷中，但下次需要重新创建容器

### 6.3 强制清理（端口被占用时）

如果关闭后再次启动提示端口被占用，执行：

```powershell
# 结束所有 Node.js 进程
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force

# 检查端口是否释放
Get-NetTCPConnection -LocalPort 3000,3001 -State Listen
```

---

## 常见问题排查 (FAQ)

### 0. 本地地址打不开（localhost:3000 无法访问）— 按顺序做

1. **开 Docker**：打开 Docker Desktop，确认在运行。
2. **起基础服务**（在项目根目录，如 `F:\GEOTest`）：
   ```bash
   docker-compose -f docker/docker-compose.yml up -d
   docker ps
   ```
   确认 postgres、redis、qdrant 三个容器都在且为 healthy。
3. **杀占端口的进程**（若之前没正常退出，3000/3001 可能被占）。在 PowerShell 执行：
   ```powershell
   Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
   ```
4. **确认后端有 .env**：存在 `apps/api/.env`，且内有 `DATABASE_URL="postgresql://geo:geo_dev_2026@localhost:54320/geo"` 和 `REDIS_URL="redis://localhost:16379"`（端口与 docker-compose 一致）。
5. **起前后端**（项目根目录）：
   ```bash
   pnpm dev
   ```
   等终端出现前端 3000、后端 3001 的提示后，再在浏览器打开 http://localhost:3000。

若某一步报错，请把**完整报错内容**或终端截图发出来，便于继续排查。

### 1. `Docker Desktop is not running` / `error during connect`
**现象**：执行 docker 命令时报错连接失败  
**原因**：Docker Desktop 未启动  
**解决办法**：
1. 从开始菜单或桌面启动 Docker Desktop
2. 等待状态栏显示 "Docker Desktop is running"
3. 重新执行 docker-compose 命令

### 2. `Can't reach database server at localhost...`
**现象**：启动后端时报无法连接数据库  
**原因**：PostgreSQL 容器未运行  
**解决办法**：
```bash
# 检查容器状态
docker ps

# 如果 postgres 容器未运行，重新启动
docker-compose -f docker/docker-compose.yml up -d

# 如果仍然失败，尝试重启容器
docker restart docker-postgres-1
```

### 3. `listen EADDRINUSE: address already in use :::3000` 或 `:::3001`
**现象**：启动时报端口已被占用  
**原因**：之前的 Node 进程仍在后台运行（常见于按 Ctrl+Z 或异常退出后）  
**解决办法 (Windows PowerShell)**：
```powershell
# 结束占用 3000 端口的进程
Stop-Process -Id (Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue).OwningProcess -Force

# 结束占用 3001 端口的进程  
Stop-Process -Id (Get-NetTCPConnection -LocalPort 3001 -ErrorAction SilentlyContinue).OwningProcess -Force

# 或者粗暴点：结束所有 Node.js 进程
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
```

### 4. PowerShell 执行策略限制
**现象**：运行 pnpm 命令时报 "无法加载脚本" 或 "执行策略禁止"  
**解决办法**：以管理员身份运行 PowerShell，执行：
```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### 5. Qdrant 显示 unhealthy
**现象**：`docker ps` 显示 qdrant 状态为 unhealthy  
**原因**：健康检查可能还在进行中或容器启动较慢  
**解决办法**：
```bash
# 等待几秒后检查
docker ps

# 如果仍 unhealthy，尝试重启
docker restart docker-qdrant-1
```

### 6. 如何修改环境变量配置？
后端的环境变量统一存放在 `apps/api/.env` 文件中（模板为 `apps/api/.env.example`）。需要配置的主要项：
- 数据库连接（`DATABASE_URL`）
- Redis 连接（`REDIS_URL`）
- JWT 密钥（`JWT_SECRET`、`JWT_REFRESH_SECRET`）
- SMTP 邮件配置（验证码发送，测试阶段可跳过）
- LLM API Key（支持 8 家：DeepSeek、千问、豆包、文心、Kimi、智谱、星火、混元）
- YunGouOS 支付配置（可选，测试阶段可不配）

修改后重启项目即可生效。

### 7. 项目目录结构
```
geo-system/
├── apps/web/        # Next.js 16 前端 (端口 3000)
├── apps/api/        # Hono 后端 (端口 3001)
├── apps/extension/  # Chrome 扩展「AIGEO 发布助手」
├── packages/shared/ # 共享类型、错误码、常量
├── docker/          # Docker 配置（开发 + 生产）
└── docs/            # 项目文档（PRD、架构、API 契约等）
```

### 8. 单独启动前后端（开发调试）
如果你只想启动前端或后端：

```bash
# 只启动前端
pnpm dev:web

# 只启动后端
pnpm dev:api
```

---

## 快速启动检查清单

### 启动项目
- [ ] Docker Desktop 已运行
- [ ] 执行 `docker-compose -f docker/docker-compose.yml up -d`
- [ ] 执行 `docker ps` 确认 3 个容器都 healthy
- [ ] （首次）执行 `pnpm --filter @geo/api db:push`
- [ ] 执行 `pnpm dev`
- [ ] 浏览器访问 `http://localhost:3000`

### 关闭项目
- [ ] 终端按 `Ctrl+C` 停止前后端服务
- [ ] 执行 `docker-compose -f docker/docker-compose.yml stop` 停止容器

---

## 云服务器部署（供他人测试）

若要在云服务器上部署，供其他人通过浏览器访问测试，请参考：**[docs/DEPLOY_CLOUD.md](docs/DEPLOY_CLOUD.md)**。  
其中包含：安装 Docker、配置环境变量、构建启动、放行端口等步骤。

---

*文档更新日期：2026年03月05日*
