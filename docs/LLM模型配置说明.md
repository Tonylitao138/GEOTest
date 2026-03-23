# LLM 模型配置说明

> 管理后台「LLM 配置」中，各厂商的**模型**均为手动粘贴模型 ID/名称，由管理员从对应控制台或文档获取后填写。  
> 详见：[功能与权益](功能与权益.md)、[API契约](API契约.md)。

---

## 一、入口与权限

- **入口**：使用**超级管理员**账号登录 → 管理后台 → **LLM 配置**（或 `/admin/llm-config`）。
- **权限**：仅 **SUPER_ADMIN** 可访问与保存；API Key 加密存储在系统配置中，供全平台调用。

---

## 二、配置项说明

每个厂商（DeepSeek、通义千问、豆包、文心一言、Kimi、智谱、讯飞星火、腾讯混元）均有：

| 配置项     | 说明 |
|------------|------|
| **API Key** | 从该厂商控制台或开放平台获取，粘贴到输入框；留空表示不修改已保存的 Key。 |
| **模型**    | **手动粘贴**模型 ID 或名称，**不再使用下拉选择**。具体取值见各厂商文档（下方第三节）。 |
| **接口地址** | 一般为厂商 API 基地址；留空则使用系统默认地址。 |
| **启用**    | 勾选后该厂商才会参与平台调度与「检查可用」。 |

保存时仅会更新你修改过的字段，未填写的 API Key 不会被清空。

---

## 三、各厂商模型 ID 获取方式

以下为「模型」输入框中应粘贴的取值来源与参考文档，请以各厂商最新文档为准。

| 厂商 | 模型 ID 说明 | 文档链接 |
|------|--------------|----------|
| **DeepSeek** | 模型名，如 `deepseek-chat`、`deepseek-reasoner` | [模型列表](https://api-docs.deepseek.com/api/list-models) |
| **通义千问** | 模型名，如 `qwen-plus`、`qwen-max` | [模型说明](https://help.aliyun.com/zh/model-studio/getting-started/models) |
| **豆包** | **推理接入点 ID**（在火山方舟控制台「创建模型单元」后获得，如 `doubao-seed-2-0-pro-260215`） | [模型列表](https://www.volcengine.com/docs/82379/1330310)、[快速入门](https://www.volcengine.com/docs/82379/1399008) |
| **文心一言** | 预置模型名（如 `ernie-4.0-8k`）或控制台自定义服务的 **API 名称**（如 `am-3c0d4ca1f067`） | [千帆模型](https://cloud.baidu.com/doc/qianfan-api/s/3m7of64lb)、[视觉理解等](https://cloud.baidu.com/doc/qianfan-api/s/rm7u7qdiq) |
| **Kimi** | 模型名，如 `moonshot-v1-8k`、`kimi-latest` | [平台文档](https://platform.moonshot.cn/docs/intro) |
| **智谱清言** | 模型名，如 `glm-4-flash`、`glm-4-plus` | [模型概览](https://docs.bigmodel.cn/cn/guide/start/model-overview) |
| **讯飞星火** | 模型/版本标识，如 `4.0Ultra`、`generalv3.5` | [HTTP 调用](https://www.xfyun.cn/doc/spark/HTTP%E8%B0%83%E7%94%A8%E6%96%87%E6%A1%A3.html) |
| **腾讯混元** | 模型名或接入点 ID，如 `hunyuan-turbos-latest`、`hunyuan-pro`；建议使用 OpenAI 兼容地址 | [混元 API](https://cloud.tencent.com/document/product/1729/104753) |

- **豆包**：必须使用火山方舟控制台中的**推理接入点 ID**，不能使用旧版固定模型名。  
- **文心一言（千帆）**：接口地址**留空**即使用 `https://qianfan.baidubce.com`（不要填带 `/v2` 的地址，否则会 404）；模型填控制台「服务详情」中的 API 名称或预置模型 ID。  
- **腾讯混元**：接口地址留空时默认使用 `https://api.hunyuan.cloud.tencent.com`（OpenAI 兼容），无需 `X-TC-Version` 等额外请求头。

---

## 四、保存与检查可用

1. 填写需要修改的 **API Key**、**模型**、**接口地址**，勾选**启用**。
2. 点击 **「保存配置」**，仅会更新本次有改动的字段。
3. 点击 **「检查可用」**：用当前填写的 Key 与模型发起一次最小请求，成功则提示「可用」，失败则显示中文错误原因（如欠费、Key 无效、模型不存在等）。

未填 API Key 时「检查可用」会使用已保存的 Key（若存在）进行校验。

---

## 五、常见问题

- **模型下拉没了？**  
  已统一改为**手动粘贴**模型 ID/名称，便于使用各厂商最新模型或自定义接入点（如豆包推理接入点 ID）。

- **豆包报「model or endpoint does not exist」？**  
  豆包需填写火山方舟控制台中的**推理接入点 ID**（创建模型单元后获得），不是固定字符串如 `doubao-pro-32k`。

- **腾讯混元报「MissingParameter X-TC-Version」？**  
  请将接口地址留空或设为 `https://api.hunyuan.cloud.tencent.com`，使用 OpenAI 兼容端点，无需额外请求头。

- **保存后其他厂商的 Key 丢了？**  
  不会。保存逻辑为按厂商、按字段合并，只更新本次提交的字段，未提交的 API Key 会保留。
