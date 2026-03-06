# GEO 系统测试记录

## 测试时间
2026-03-04

## 测试目标
启动项目进行功能测试

---

## 测试步骤与记录

### 步骤 1: 启动基础设施（Docker）
**命令**: `docker-compose -f docker/docker-compose.yml up -d`

**状态**: 已完成

**记录**:
- Docker Desktop 初始未运行，已手动启动
- 使用 `docker start` 启动已有容器（docker-postgres-1, docker-redis-1, docker-qdrant-1）
- 服务状态：
  - PostgreSQL: 端口 54320，状态 healthy
  - Redis: 端口 16379，状态 healthy
  - Qdrant: 端口 16333/16334，状态 healthy

### 步骤 2: 数据库推送
**命令**: `pnpm db:push`

**状态**: 已完成

**记录**:
- 数据库 Schema 同步成功
- Prisma Client 生成成功 (v6.19.2)
- 执行时间: 107ms

### 步骤 3: 启动后端 API
**命令**: `pnpm dev:api`

**状态**: 已完成（后台运行中）

**记录**:
- 服务运行在 http://localhost:3001
- 工作线程已启动
- 检测到 Chrome 扩展心跳请求（正常）

### 步骤 4: 启动前端 Web
**命令**: `pnpm dev:web`

**状态**: 已完成（后台运行中）

**记录**:
- 服务运行在 http://localhost:3000
- Next.js 16.1.6 (Turbopack) 启动成功
- 首次访问 / 和 /login 页面正常

---

## 错误汇总

| 序号 | 阶段 | 错误描述 | 严重级别 | 备注 |
|------|------|----------|----------|------|
| 1 | API 启动 | Docker Desktop 未运行导致初始失败 | 低 | 已手动启动 Docker Desktop |
| 2 | API 运行 | yungouos-pay-node-sdk 弃用警告 | 低 | DEP0128 警告，不影响功能 |
| 3 | API 运行 | Qdrant 客户端版本不兼容 | 中 | 客户端 v1.17.0 与服务器 v1.12.5 版本差超过 1，但功能正常 |

---

## 功能测试结果

| 模块 | 功能 | 状态 | 备注 |
|------|------|------|------|
| 基础设施 | PostgreSQL | 正常 | 端口 54320 |
| 基础设施 | Redis | 正常 | 端口 16379 |
| 基础设施 | Qdrant | 正常 | 端口 16333 |
| 后端 API | 启动 | 正常 | http://localhost:3001 |
| 前端 Web | 启动 | 正常 | http://localhost:3000 |
| Chrome 扩展 | 心跳接口 | 正常 | 检测到扩展的心跳请求 |

