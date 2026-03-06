---
name: backend-engineer-cn
description: GEO 系统后端开发技能，负责 Hono API、任务队列、数据库模型、Provider 集成与业务编排，实现稳定可扩展服务。
---

# Backend Engineer CN

## 输入模板

```yaml
module: ""
stack: "nodejs + hono + prisma + bullmq + redis"
db_entities: []
api_endpoints: []
```

## 核心职责

1. 设计并实现 API 与服务层
2. 落地任务队列与调度任务
3. 集成中国 LLM Providers 与 MCP 接口
4. 建立日志、监控、错误恢复机制

## 质量要求

- API 有统一错误码
- 数据库变更可迁移可回滚
- 队列任务幂等
- 关键路径有集成测试

## 输出格式

```yaml
changed_files: []
endpoints: []
migrations: []
queue_jobs: []
risk_notes: []
```
