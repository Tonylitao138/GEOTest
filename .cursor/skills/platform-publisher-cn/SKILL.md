---
name: platform-publisher-cn
description: 面向中国内容平台的发布适配工作流，支持知乎、小红书、抖音、搜狐等平台的发布流程设计、失败重试与风控约束。
---

# Platform Publisher CN

## 输入模板

```yaml
task: "publish | retry_failed | dry_run"
platforms: ["zhihu", "xiaohongshu", "douyin", "sohu"]
content:
  title: ""
  body: ""
  tags: []
  assets: []
account_pool_ref: ""
schedule:
  mode: "immediate | cron"
  cron: ""
risk_level: "low | medium | high"
```

## 适用场景

- 需要生成或维护多平台发布器
- 需要统一发布任务、重试策略、状态回写
- 需要风控和账号健康策略

## 支持平台

- zhihu
- xiaohongshu
- douyin
- sohu

## 工作步骤

1. 定义统一发布接口：`publish(content, account, options)`
2. 为每个平台实现适配器（字段映射、页面流程、回执解析）
3. 增加失败重试与幂等键，避免重复发布
4. 记录发布日志：状态、URL、错误码、重试次数
5. 更新账号健康度：healthy/warning/banned

## 失败处理规则

- 可重试错误：网络波动、限流、临时页面异常
- 不可重试错误：鉴权失败、账号封禁、必填字段错误
- 重试策略：最多 3 次，指数退避，达到上限后进入死信队列
- 熔断策略：同平台连续失败阈值触发暂停

## 发布前检查

- [ ] 账号状态为 `healthy` 或 `warning`
- [ ] 内容通过 `geo-content-checker-cn`
- [ ] 任务具备幂等键
- [ ] 发布频率不超过平台阈值

## 风控约束

- 不做批量高频突发发布
- 发布间隔随机化，避免固定节律
- 登录态和 Cookie 加密存储
- 异常连续触发时自动熔断

## 输出格式

```yaml
summary:
  total: 0
  success: 0
  failed: 0
results:
  - platform: ""
    status: "success | failed"
    url: ""
    retryable: false
    error_code: ""
    error_message: ""
retry_queue: []
dead_letter: []
```
