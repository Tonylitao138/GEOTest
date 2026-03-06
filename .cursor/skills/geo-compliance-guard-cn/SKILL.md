---
name: geo-compliance-guard-cn
description: GEO 项目的合规与安全守卫，覆盖敏感词、版权来源、账号与平台规则、密钥管理和审计日志要求，降低法律与封禁风险。
---

# GEO Compliance Guard CN

## 输入模板

```yaml
content_id: ""
platform: "zhihu | xiaohongshu | douyin | sohu"
content_text: ""
source_links: []
author_info:
  name: ""
  organization: ""
publication_plan:
  schedule: ""
  account_id: ""
security_context:
  secrets_storage: "env | vault | other"
  cookie_encryption: true
```

## 适用场景

- 发布前需要做合规审查
- 需要检查账号与平台策略风险
- 需要建立最小权限和密钥管理规范

## 检查范围

1. 内容合规：敏感词、夸大宣传、无依据结论
2. 版权合规：引用来源、图片授权、知识库使用权
3. 平台合规：发布频率、账号行为、反作弊风险
4. 数据安全：API Key、Cookie、用户数据加密
5. 审计要求：关键操作日志可追溯

## 工作步骤

1. 对输入内容和发布计划执行规则扫描
2. 标记风险级别（High/Medium/Low）
3. 给出阻断项（必须整改）与建议项
4. 生成可审计的合规报告

## 风险分级规则

- High：违法违规风险、明文密钥、高危平台策略冲突
- Medium：来源不完整、证据不足、发布频率偏高
- Low：描述不清、建议完善项

## 阻断条件

- 命中 High 且未修复
- 无法确认版权来源
- 明文凭据或未加密 Cookie

## 处置流程

1. 先列阻断项并停止发布
2. 给出最小修复动作
3. 修复后执行复检
4. 复检通过再放行

## 输出格式

```yaml
risk_summary:
  high: 0
  medium: 0
  low: 0
blocking_findings:
  - id: ""
    category: ""
    reason: ""
    required_fix: ""
recommended_fixes: []
compliance_report:
  status: "blocked | conditional_pass | pass"
  audit_trail_id: ""
```

## 硬性规则

- 禁止明文存储密钥与 Cookie
- 禁止跳过人工复核直接发布高风险内容
- 高风险项未清零时禁止上线
