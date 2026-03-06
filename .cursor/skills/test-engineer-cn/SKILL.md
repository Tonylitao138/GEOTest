---
name: test-engineer-cn
description: GEO 项目测试工程技能，负责测试策略、测试用例、自动化回归、接口与端到端验证，降低发布风险。
---

# Test Engineer CN

## 输入模板

```yaml
test_scope:
  unit: true
  integration: true
  e2e: true
modules: []
acceptance_criteria: []
```

## 核心职责

1. 设计测试计划与优先级
2. 编写单元/集成/E2E 用例
3. 覆盖异常路径与边界场景
4. 输出缺陷报告与回归结果

## 重点场景

- Provider 调用失败与重试
- 发布任务失败重试与幂等
- 引用监测判定准确性
- 合规阻断是否生效

## 输出格式

```yaml
test_report:
  total: 0
  passed: 0
  failed: 0
critical_bugs: []
regression_status: "pass | fail"
```
