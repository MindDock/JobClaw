/**
 * agent.mjs — 轻量 AI Agent 核心
 *
 * 读取 Markdown 提示词 → 组装 System Prompt → 调用 DeepSeek/Kimi API → 流式输出
 */

import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { existsSync } from 'fs';
import OpenAI from 'openai';
import { getModelConfig } from './models.mjs';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');

/**
 * 读取一个 mode 提示词文件
 */
async function loadMode(modeName) {
  const modePath = resolve(PROJECT_ROOT, 'modes', `${modeName}.md`);
  try {
    return await readFile(modePath, 'utf-8');
  } catch {
    throw new Error(`提示词文件不存在: modes/${modeName}.md`);
  }
}

/**
 * 加载共享上下文
 */
async function loadSharedContext() {
  return loadMode('_shared');
}

/**
 * 加载用户简历（如果存在）
 */
async function loadCV() {
  const cvPath = resolve(PROJECT_ROOT, 'cv.md');
  try {
    return await readFile(cvPath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * 加载用户 profile（如果存在）
 */
async function loadProfile() {
  const profilePath = resolve(PROJECT_ROOT, 'config/profile.yml');
  try {
    return await readFile(profilePath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * 组装完整的 System Prompt
 */
async function buildSystemPrompt(modeName) {
  const parts = [];

  // 1. 系统身份
  parts.push('你是 JobClaw — 一个专业的 AI 求职助手。你会帮助用户评估职位、定制简历、准备面试。你的回答应该专业、直接、可执行，不要空话废话。');

  // 2. 共享上下文
  try {
    const shared = await loadSharedContext();
    parts.push('--- 共享上下文 ---');
    parts.push(shared);
  } catch {
    // _shared.md 不存在时跳过
  }

  // 3. 当前模式指令
  try {
    const mode = await loadMode(modeName);
    parts.push(`--- 当前模式: ${modeName} ---`);
    parts.push(mode);
  } catch {
    // 模式文件不存在时跳过
  }

  // 4. 用户简历
  const cv = await loadCV();
  if (cv) {
    parts.push('--- 用户简历 (cv.md) ---');
    parts.push(cv);
  }

  // 5. 用户 profile
  const profile = await loadProfile();
  if (profile) {
    parts.push('--- 用户配置 (profile.yml) ---');
    parts.push(profile);
  }

  return parts.join('\n\n');
}


/**
 * 创建 Agent 实例
 */
export async function createAgent(preferredProvider) {
  const config = await getModelConfig(preferredProvider);

  const client = new OpenAI({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
  });

  return {
    config,
    client,

    /**
     * 流式对话 — 将 AI 回复实时打印到终端
     * @param {string} modeName - 模式名（eval/pdf 等）
     * @param {string} userMessage - 用户输入
     * @param {Array} history - 对话历史
     * @returns {string} 完整回复
     */
    async chat(modeName, userMessage, history = []) {
      const systemPrompt = await buildSystemPrompt(modeName);

      const messages = [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: userMessage },
      ];

      const stream = await client.chat.completions.create({
        model: config.model,
        messages,
        stream: true,
        temperature: 0.7,
        max_tokens: config.modelInfo.maxTokens,
      });

      let fullResponse = '';
      for await (const chunk of stream) {
        const content = chunk.choices?.[0]?.delta?.content || '';
        if (content) {
          process.stdout.write(content);
          fullResponse += content;
        }
      }
      process.stdout.write('\n');

      return fullResponse;
    },

    /**
     * 非流式对话 — 返回完整回复（用于需要后处理的场景）
     */
    async chatComplete(modeName, userMessage, history = []) {
      const systemPrompt = await buildSystemPrompt(modeName);

      const messages = [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: userMessage },
      ];

      const response = await client.chat.completions.create({
        model: config.model,
        messages,
        temperature: 0.7,
        max_tokens: config.modelInfo.maxTokens,
      });

      return response.choices?.[0]?.message?.content || '';
    },
  };
}

/**
 * 检查系统是否已初始化
 */
export function checkSetup() {
  const checks = {
    cv: existsSync(resolve(PROJECT_ROOT, 'cv.md')),
    profile: existsSync(resolve(PROJECT_ROOT, 'config/profile.yml')),
    models: existsSync(resolve(PROJECT_ROOT, 'config/models.yml'))
      || !!process.env.DEEPSEEK_API_KEY
      || !!process.env.MOONSHOT_API_KEY,
  };

  return {
    ...checks,
    ready: checks.cv && checks.profile && checks.models,
  };
}

export { PROJECT_ROOT };
