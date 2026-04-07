/**
 * models.mjs — 模型配置管理
 *
 * 支持 DeepSeek 和 Kimi（Moonshot）两个 provider，
 * 均使用 OpenAI 兼容格式调用。
 */

import { readFile } from 'fs/promises';
import { resolve } from 'path';
import yaml from 'js-yaml';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');

/** 内置 provider 定义 */
const PROVIDERS = {
  deepseek: {
    name: 'DeepSeek',
    baseURL: 'https://api.deepseek.com',
    models: {
      'deepseek-chat': { name: 'DeepSeek V3', maxTokens: 8192, description: '通用对话，性价比最高' },
      'deepseek-reasoner': { name: 'DeepSeek R1', maxTokens: 8192, description: '深度推理，适合复杂分析' },
    },
    defaultModel: 'deepseek-chat',
    envKey: 'DEEPSEEK_API_KEY',
  },
  kimi: {
    name: 'Kimi (Moonshot)',
    baseURL: 'https://api.moonshot.cn/v1',
    models: {
      'moonshot-v1-128k': { name: 'Kimi 128K', maxTokens: 4096, description: '超长上下文，适合长 JD 分析' },
      'moonshot-v1-32k': { name: 'Kimi 32K', maxTokens: 4096, description: '标准对话' },
      'moonshot-v1-8k': { name: 'Kimi 8K', maxTokens: 4096, description: '快速响应' },
    },
    defaultModel: 'moonshot-v1-128k',
    envKey: 'MOONSHOT_API_KEY',
  },
};

/**
 * 加载用户模型配置文件 config/models.yml
 * 如果不存在则返回 null
 */
async function loadUserConfig() {
  try {
    const content = await readFile(resolve(PROJECT_ROOT, 'config/models.yml'), 'utf-8');
    return yaml.load(content);
  } catch {
    return null;
  }
}

/**
 * 获取可用的模型配置
 * 优先级：config/models.yml > 环境变量 > 报错
 */
export async function getModelConfig(preferredProvider) {
  const userConfig = await loadUserConfig();

  // 确定使用哪个 provider
  let providerName = preferredProvider;
  if (!providerName && userConfig?.default_provider) {
    providerName = userConfig.default_provider;
  }
  if (!providerName) {
    // 自动检测：哪个有 API key 用哪个
    for (const [name, provider] of Object.entries(PROVIDERS)) {
      const key = userConfig?.providers?.[name]?.api_key || process.env[provider.envKey];
      if (key) {
        providerName = name;
        break;
      }
    }
  }
  if (!providerName) {
    providerName = 'deepseek'; // 默认
  }

  const provider = PROVIDERS[providerName];
  if (!provider) {
    throw new Error(`未知的模型 provider: ${providerName}。支持: ${Object.keys(PROVIDERS).join(', ')}`);
  }

  // 获取 API key
  const apiKey = userConfig?.providers?.[providerName]?.api_key || process.env[provider.envKey];
  if (!apiKey) {
    throw new Error(
      `未找到 ${provider.name} API Key。请执行以下任一操作：\n` +
      `  1. 创建 config/models.yml 并填入 api_key（参考 config/models.example.yml）\n` +
      `  2. 设置环境变量: export ${provider.envKey}=your-key`
    );
  }

  // 确定使用哪个模型
  const modelId = userConfig?.providers?.[providerName]?.model || provider.defaultModel;

  return {
    provider: providerName,
    providerName: provider.name,
    baseURL: provider.baseURL,
    apiKey,
    model: modelId,
    modelInfo: provider.models[modelId] || { name: modelId, maxTokens: 4096 },
  };
}

/** 列出所有可用模型 */
export function listModels() {
  const result = [];
  for (const [providerKey, provider] of Object.entries(PROVIDERS)) {
    for (const [modelId, info] of Object.entries(provider.models)) {
      result.push({
        provider: providerKey,
        providerName: provider.name,
        modelId,
        ...info,
      });
    }
  }
  return result;
}

export { PROVIDERS };
