---
name: citation-monitor-cn
description: 监测中国大模型（豆包、DeepSeek、千问）对品牌与内容的引用情况，输出引用位置、上下文与趋势分析，用于 GEO 持续优化。
---

# Citation Monitor CN

## 输入模板

```yaml
brand_name: ""
models: ["doubao", "deepseek", "qwen"]
keywords:
  - ""
monitor_window: "daily | weekly"
match_rules:
  url_list: []
  unique_phrases: []
  similarity_threshold: 0.82
```

## 适用场景

- 用户需要监测品牌在中国大模型中的曝光与引用
- 需要周期性采样与趋势报表
- 需要对选题和发布时间做效果归因

## 监测对象

- 模型：doubao、deepseek、qwen
- 查询词：品牌词、品牌+业务词、核心业务词

## 工作步骤

1. 生成查询计划（关键词、模型、频率）
2. 调用模型接口获取回答
3. 识别引用命中（URL、品牌短语、相似度）
4. 落库：模型、关键词、位置、上下文、时间
5. 输出日报/周报：趋势、TOP 内容、异常波动

## 判定规则

- 强命中：包含目标 URL
- 中命中：包含唯一短语
- 弱命中：语义相似度超过阈值

## 异常处理

- 模型接口超时：记录失败并重试一次
- 数据解析失败：标记为 `parse_error` 并保留原始响应摘要
- 连续失败达到阈值：触发告警并降级采样频率

## 验收清单

- [ ] 每个模型至少 1 组有效查询结果
- [ ] 强/中/弱命中判定可追溯
- [ ] 报表包含同比或环比变化
- [ ] 输出下周行动建议

## 输出格式

```yaml
citations_total: 0
by_model:
  doubao: { strong: 0, medium: 0, weak: 0 }
  deepseek: { strong: 0, medium: 0, weak: 0 }
  qwen: { strong: 0, medium: 0, weak: 0 }
by_keyword: []
top_cited_content: []
anomalies: []
actions_next_week: []
```
