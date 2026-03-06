---
name: geo-content-checker-cn
description: 按中国 GEO 发布标准检查内容质量，包括标题结构、首段答案、Schema.org、E-E-A-T、AI 爬虫友好性与发布前自检。
---

# GEO Content Checker CN

## 输入模板

```yaml
content_type: "article | faq | tutorial | product"
target_platforms: ["zhihu", "xiaohongshu", "sohu"]
title: ""
content_markdown: ""
keywords: []
author:
  name: ""
  role: ""
publish_date: "YYYY-MM-DD"
source_links: []
```

## 适用场景

- 用户要求发布前内容质检
- 需要检查 GEO 清单是否达标
- 需要生成可执行的整改项

## 必检项

1. 标题：问题导向、关键词位置靠前、无夸张词
2. 首段：100 字内给出核心答案
3. 结构：H2/H3 清晰，列表和表格用于关键信息
4. Schema：`Article` / `FAQPage`（按内容类型选择）
5. E-E-A-T：作者、日期、来源、案例、可验证数据
6. 技术项：`robots.txt`、`llms.txt`、核心内容可被抓取

## 工作步骤

1. 读取内容草稿和目标平台
2. 对照必检项逐条判定（通过/不通过）
3. 输出整改建议，按优先级排序（P0/P1/P2）
4. 生成发布前 30 秒自检结果

## 判定阈值

- `title_ok`：标题含核心关键词且非夸张词
- `lead_ok`：首段 100 字内出现核心观点与主关键词
- `schema_ok`：至少含 `Article`，问答内容需含 `FAQPage`
- `eeat_ok`：作者、来源、日期齐全
- `crawler_ok`：未阻断关键 AI 爬虫

## 失败处理

- 若存在 P0：禁止发布，输出最短整改路径
- 若仅 P1/P2：允许“整改后复检”
- 同一问题连续 2 次复检失败：输出示例修复片段

## 输出格式

```yaml
score: 0
decision: "block | revise | pass"
blocking_issues:
  - id: "P0-001"
    rule: ""
    reason: ""
    fix: ""
improvements:
  - id: "P1-001"
    suggestion: ""
schema_patch:
  article_jsonld: ""
  faq_jsonld: ""
quick_check_30s:
  passed: 0
  total: 10
```

## 约束

- 不编造数据来源
- 不给“可发布”结论，除非 P0 问题为 0
