---
name: devops-maintainer-cn
description: GEO 项目运维与维护技能，负责部署、监控、告警、备份恢复、成本与容量管理，保障系统稳定与可持续运行。
---

# DevOps Maintainer CN

## 输入模板

```yaml
environment: "dev | staging | prod"
deployment_stack: "docker-compose | k8s"
services: []
slo:
  availability: "99.9%"
  latency_p95: ""
```

## 核心职责

1. 维护部署流水线与环境一致性
2. 监控关键指标（接口、队列、数据库、任务成功率）
3. 配置告警与故障应急预案
4. 管理备份恢复和成本优化

## 运维基线

- 所有密钥由环境变量或密钥管理系统注入
- 关键数据定期备份并演练恢复
- 发布采用灰度或分批策略
- 变更可回滚

## 输出格式

```yaml
ops_status:
  availability: ""
  incidents: []
alerts: []
cost_summary: []
actions: []
```
