/** 各 LLM Provider 的元信息，供配置页与平台配置共用 */
export const PROVIDER_NAMES = ['deepseek', 'qwen', 'doubao', 'wenxin', 'kimi', 'zhipu', 'spark', 'hunyuan'] as const;
export type ProviderName = (typeof PROVIDER_NAMES)[number];

export interface ModelOption {
  id: string;
  name: string;
  desc: string;
}

export interface ProviderMeta {
  label: string;
  defaultBaseUrl: string;
  defaultModel: string;
  website: string;
  modelsDoc: string;
  models: ModelOption[];
}

export const PROVIDER_META: Record<string, ProviderMeta> = {
  deepseek: {
    label: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
    website: 'https://platform.deepseek.com',
    modelsDoc: 'https://api-docs.deepseek.com/api/list-models',
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek-V3', desc: '通用对话，性价比高' },
      { id: 'deepseek-reasoner', name: 'DeepSeek-R1', desc: '深度推理，复杂任务' },
    ],
  },
  qwen: {
    label: '通义千问',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode',
    defaultModel: 'qwen-plus',
    website: 'https://dashscope.console.aliyun.com',
    modelsDoc: 'https://help.aliyun.com/zh/model-studio/getting-started/models',
    models: [
      { id: 'qwen-turbo', name: 'Qwen Turbo', desc: '快速响应，成本低' },
      { id: 'qwen-plus', name: 'Qwen Plus', desc: '均衡性能（推荐）' },
      { id: 'qwen-max', name: 'Qwen Max', desc: '最强能力，复杂写作' },
      { id: 'qwen-long', name: 'Qwen Long', desc: '长文本，超长上下文' },
    ],
  },
  doubao: {
    label: '豆包',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: '',
    website: 'https://console.volcengine.com/ark',
    modelsDoc: 'https://www.volcengine.com/docs/82379/1330310',
    models: [
      { id: '', name: '请在下方「模型」输入框填写推理接入点 ID', desc: '火山方舟控制台创建模型单元后获得' },
    ],
  },
  wenxin: {
    label: '文心一言',
    defaultBaseUrl: 'https://qianfan.baidubce.com',
    defaultModel: 'ernie-4.0-8k',
    website: 'https://console.bce.baidu.com/qianfan',
    modelsDoc: 'https://cloud.baidu.com/doc/qianfan-api/s/3m7of64lb',
    models: [
      { id: 'ernie-3.5-8k', name: 'ERNIE 3.5 8K', desc: '基础版，成本低' },
      { id: 'ernie-4.0-8k', name: 'ERNIE 4.0 8K', desc: '旗舰版（推荐）' },
      { id: 'ernie-4.0-turbo-8k', name: 'ERNIE 4.0 Turbo', desc: '快速版旗舰' },
      { id: 'ernie-speed-128k', name: 'ERNIE Speed 128K', desc: '长文本处理' },
      { id: 'ernie-x1', name: 'ERNIE X1', desc: '深度推理' },
    ],
  },
  kimi: {
    label: 'Kimi (月之暗面)',
    defaultBaseUrl: 'https://api.moonshot.cn',
    defaultModel: 'moonshot-v1-8k',
    website: 'https://platform.moonshot.cn',
    modelsDoc: 'https://platform.moonshot.cn/docs/intro',
    models: [
      { id: 'moonshot-v1-8k', name: 'Moonshot V1 8K', desc: '标准版' },
      { id: 'moonshot-v1-32k', name: 'Moonshot V1 32K', desc: '长上下文' },
      { id: 'moonshot-v1-128k', name: 'Moonshot V1 128K', desc: '超长文档' },
      { id: 'kimi-latest', name: 'Kimi Latest', desc: '最新版（推荐）' },
    ],
  },
  zhipu: {
    label: '智谱清言',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas',
    defaultModel: 'glm-4-flash',
    website: 'https://open.bigmodel.cn',
    modelsDoc: 'https://docs.bigmodel.cn/cn/guide/start/model-overview',
    models: [
      { id: 'glm-4-flash', name: 'GLM-4 Flash', desc: '快速免费（推荐）' },
      { id: 'glm-4-air', name: 'GLM-4 Air', desc: '均衡性能' },
      { id: 'glm-4', name: 'GLM-4', desc: '旗舰能力' },
      { id: 'glm-4-plus', name: 'GLM-4 Plus', desc: '最强效果' },
      { id: 'glm-4-long', name: 'GLM-4 Long', desc: '长文本处理' },
    ],
  },
  spark: {
    label: '讯飞星火',
    defaultBaseUrl: 'https://spark-api-open.xf-yun.com',
    defaultModel: '4.0Ultra',
    website: 'https://console.xfyun.cn',
    modelsDoc: 'https://www.xfyun.cn/doc/spark/HTTP%E8%B0%83%E7%94%A8%E6%96%87%E6%A1%A3.html',
    models: [
      { id: '4.0Ultra', name: 'Spark 4.0 Ultra', desc: '最强非思考模型（推荐）' },
      { id: 'generalv3.5', name: 'Spark Max', desc: '旗舰版' },
      { id: 'generalv3', name: 'Spark Pro', desc: '专业版' },
      { id: 'lite', name: 'Spark Lite', desc: '轻量免费' },
    ],
  },
  hunyuan: {
    label: '腾讯混元',
    defaultBaseUrl: 'https://api.hunyuan.cloud.tencent.com',
    defaultModel: 'hunyuan-turbos-latest',
    website: 'https://cloud.tencent.com/product/hunyuan',
    modelsDoc: 'https://cloud.tencent.com/document/product/1729/104753',
    models: [
      { id: 'hunyuan-turbos-latest', name: '混元 TurboS', desc: '旗舰最优（推荐）' },
      { id: 'hunyuan-t1-latest', name: '混元 T1', desc: '深度推理' },
      { id: 'hunyuan-pro', name: '混元 Pro', desc: '专业版' },
      { id: 'hunyuan-turbo', name: '混元 Turbo', desc: '高性能' },
      { id: 'hunyuan-standard', name: '混元 Standard', desc: '标准版' },
      { id: 'hunyuan-lite', name: '混元 Lite', desc: '轻量快速' },
    ],
  },
};
