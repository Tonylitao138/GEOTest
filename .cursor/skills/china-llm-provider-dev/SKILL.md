---
name: china-llm-provider-dev
description: 统一实现中国 LLM Provider（豆包、DeepSeek、千问）的接口、重试、超时、容错与监控埋点。用于开发和维护 GEO 系统中的模型调用层。
---

# China LLM Provider Dev

## 输入模板

```yaml
task_type: "new_provider | refactor_provider | fix_provider"
providers: ["doubao", "deepseek", "qwen"]
runtime: "nodejs"
language: "typescript"
requirements:
  - "统一 Base 接口"
  - "重试与超时"
  - "监控埋点"
constraints:
  - "禁止硬编码密钥"
  - "仅中国 LLM"
```

## 适用场景

- 用户要求实现或修改 `doubao/deepseek/qwen` Provider
- 需要统一 `BaseProvider` 接口和工厂模式
- 需要补充重试、超时、错误分类、调用指标

## 目标

产出可维护的 Provider 层，满足：

1. 统一输入输出结构
2. 明确错误处理和重试策略
3. 记录 tokens、latency、provider、model
4. 支持快速扩展新 Provider

## 工作步骤

1. 定义统一类型：`LLMConfig`、`LLMResponse`、`ProviderError`
2. 实现 `BaseLLMProvider`（重试、退避、超时、日志钩子）
3. 分别实现 `DoubaoProvider`、`DeepSeekProvider`、`QwenProvider`
4. 实现 `ProviderFactory`（按枚举创建）
5. 为每个 Provider 添加 `validate()` 连接校验
6. 补充单元测试：成功、超时、429、5xx、鉴权失败

## 默认技术规范

- 超时：默认 60s，可配置
- 重试：默认 3 次，仅对可重试错误（429/5xx/网络超时）生效
- 退避：指数退避 + 抖动
- 日志字段：`provider`、`model`、`latencyMs`、`tokensUsed`、`status`

## 错误分级与处理

- `AuthError`：立即失败，不重试
- `RateLimitError`：退避重试
- `ServerError`：有限重试
- `ClientError`：默认不重试
- `TimeoutError`：可重试

## 验收清单

- [ ] 三个 Provider 的入参与返回结构一致
- [ ] 工厂创建逻辑覆盖非法类型
- [ ] 单元测试覆盖成功与失败路径
- [ ] 日志中无明文密钥或 Token

## 约束

- 仅使用环境变量读取密钥，禁止硬编码
- 默认中国模型优先，不引入海外模型作为主路径
- 失败信息需脱敏，不能输出完整密钥

## 输出格式

```yaml
changed_files:
  - "src/providers/base.provider.ts"
  - "src/providers/*.provider.ts"
  - "src/providers/provider.factory.ts"
provider_matrix:
  doubao: { default_model: "", retryable_errors: [] }
  deepseek: { default_model: "", retryable_errors: [] }
  qwen: { default_model: "", retryable_errors: [] }
test_summary:
  total: 0
  passed: 0
  failed: 0
known_risks: []
```
