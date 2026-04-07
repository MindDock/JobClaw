/**
 * server.mjs — JobClaw Web Dashboard 服务
 *
 * 在 career-ops 原版基础上增加 Web 界面，支持：
 * - 浏览原版 modes + 中国区扩展
 * - AI 评估（DeepSeek/Kimi 流式输出）
 * - 查看报告、追踪记录
 * - 系统配置状态
 *
 * 用法: node server.mjs [--port=3000]
 */

import { createServer } from 'http';
import { readFile, writeFile, readdir, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { resolve, extname } from 'path';
import yaml from 'js-yaml';
const { load: parseYaml, dump: dumpYaml } = yaml;

const PROJECT_ROOT = resolve(import.meta.dirname || '.');
const PORT = parseInt(process.argv.find(a => a.startsWith('--port='))?.split('=')[1] || '3000');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

async function safeRead(p) { try { return await readFile(p, 'utf-8'); } catch { return null; } }

/** 系统状态 */
async function apiStatus() {
  return {
    hasCv: existsSync(resolve(PROJECT_ROOT, 'cv.md')),
    hasProfile: existsSync(resolve(PROJECT_ROOT, 'config/profile.yml')),
    hasModels: existsSync(resolve(PROJECT_ROOT, 'config/models.yml'))
      || !!process.env.DEEPSEEK_API_KEY || !!process.env.MOONSHOT_API_KEY,
    hasPortals: existsSync(resolve(PROJECT_ROOT, 'portals.yml')),
    hasClaude: existsSync(resolve(PROJECT_ROOT, 'CLAUDE.md')),
  };
}

/** 追踪表 */
async function apiTracker() {
  const content = await safeRead(resolve(PROJECT_ROOT, 'data/applications.md'));
  if (!content) return { records: [], raw: '' };
  const lines = content.trim().split('\n').filter(l => l.startsWith('|'));
  if (lines.length <= 2) return { records: [], raw: content };
  const headers = lines[0].split('|').map(h => h.trim()).filter(Boolean);
  const records = lines.slice(2).map(line => {
    const cells = line.split('|').map(c => c.trim()).filter(Boolean);
    const r = {}; headers.forEach((h, i) => r[h] = cells[i] || ''); return r;
  });
  return { records, raw: content, headers };
}

/** 报告列表 */
async function apiReports() {
  const d = resolve(PROJECT_ROOT, 'reports');
  if (!existsSync(d)) return [];
  const files = (await readdir(d)).filter(f => f.endsWith('.md')).sort().reverse();
  const out = [];
  for (const f of files) {
    const c = await readFile(resolve(d, f), 'utf-8');
    out.push({ filename: f, preview: c.slice(0, 300), content: c });
  }
  return out;
}

/** Modes列表（原版+中文） */
async function apiModes() {
  const original = []; const cn = [];
  const modesDir = resolve(PROJECT_ROOT, 'modes');
  for (const f of (await readdir(modesDir)).filter(f => f.endsWith('.md'))) {
    original.push({ name: f.replace('.md', ''), file: f, lang: 'es/en' });
  }
  const cnDir = resolve(modesDir, 'cn');
  if (existsSync(cnDir)) {
    for (const f of (await readdir(cnDir)).filter(f => f.endsWith('.md'))) {
      cn.push({ name: f.replace('.md', ''), file: `cn/${f}`, lang: 'zh' });
    }
  }
  return { original, cn };
}

/** 读取配置 GET /api/config */
async function apiConfigGet() {
  const modelsRaw = await safeRead(resolve(PROJECT_ROOT, 'config/models.yml'));
  const profileRaw = await safeRead(resolve(PROJECT_ROOT, 'config/profile.yml'));
  const cvRaw = await safeRead(resolve(PROJECT_ROOT, 'cv.md'));

  let models = null;
  let profile = null;
  try { if (modelsRaw) models = parseYaml(modelsRaw); } catch {}
  try { if (profileRaw) profile = parseYaml(profileRaw); } catch {}

  // Also expose env-based keys (redacted)
  const envDeepseek = process.env.DEEPSEEK_API_KEY ? '(env: DEEPSEEK_API_KEY)' : null;
  const envKimi = process.env.MOONSHOT_API_KEY ? '(env: MOONSHOT_API_KEY)' : null;

  return {
    models: {
      parsed: models,
      raw: modelsRaw,
      envDeepseek,
      envKimi,
    },
    profile: {
      parsed: profile,
      raw: profileRaw,
    },
    cv: cvRaw,
    exampleModels: await safeRead(resolve(PROJECT_ROOT, 'config/models.example.yml')),
    exampleProfile: await safeRead(resolve(PROJECT_ROOT, 'config/profile.example.yml')),
  };
}

/** 写入 models.yml POST /api/config/models */
async function apiConfigModels(req, res) {
  const body = JSON.parse(await readBody(req));
  // build yml from form fields
  const cfg = {
    default_provider: body.default_provider || 'deepseek',
    providers: {
      deepseek: {
        api_key: body.deepseek_key || '',
        model: body.deepseek_model || 'deepseek-chat',
      },
      kimi: {
        api_key: body.kimi_key || '',
        model: body.kimi_model || 'moonshot-v1-128k',
      },
    },
  };
  const dir = resolve(PROJECT_ROOT, 'config');
  if (!existsSync(dir)) await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, 'models.yml'), dumpYaml(cfg), 'utf-8');
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true }));
}

/** 写入 profile.yml POST /api/config/profile */
async function apiConfigProfile(req, res) {
  const body = JSON.parse(await readBody(req));
  // Map flat form fields → YAML structure
  const cfg = {
    candidate: {
      full_name: body.full_name || '',
      email: body.email || '',
      phone: body.phone || '',
      wechat: body.wechat || '',
      location: body.location || '',
      github: body.github || '',
      portfolio_url: body.portfolio_url || '',
    },
    target_roles: {
      primary: (body.primary_roles || '').split(',').map(s => s.trim()).filter(Boolean),
    },
    narrative: {
      headline: body.headline || '',
      exit_story: body.exit_story || '',
    },
    compensation: {
      target_range: body.target_range || '',
      currency: 'CNY',
      structure: body.structure || '',
      minimum: body.minimum || '',
    },
    location: {
      city: body.location || '',
      timezone: 'UTC+8',
      hukou: body.hukou || '',
      relocation: body.relocation || '',
      remote_preference: body.remote_preference || '',
    },
  };
  const dir = resolve(PROJECT_ROOT, 'config');
  if (!existsSync(dir)) await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, 'profile.yml'), dumpYaml(cfg), 'utf-8');
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true }));
}

/** 写入 cv.md POST /api/config/cv */
async function apiConfigCv(req, res) {
  const body = JSON.parse(await readBody(req));
  const content = body.content || '';
  await writeFile(resolve(PROJECT_ROOT, 'cv.md'), content, 'utf-8');
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true }));
}

/** 流式评估 */
async function apiEval(req, res) {
  const body = await readBody(req);
  const { jd, provider, locale } = JSON.parse(body);
  if (!jd || jd.trim().length < 20) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'JD 内容太短' }));
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache',
    'Connection': 'keep-alive', 'Access-Control-Allow-Origin': '*',
  });

  try {
    const { getModelConfig } = await import('./lib/models.mjs');
    const OpenAI = (await import('openai')).default;
    const config = await getModelConfig(provider || 'deepseek');
    const client = new OpenAI({ baseURL: config.baseURL, apiKey: config.apiKey });

    // 组装 prompt — 根据 locale 选择模式
    const useCn = locale === 'cn' || locale === 'zh';
    const parts = [];

    if (useCn) {
      parts.push('你是 JobClaw — 一个专业的 AI 求职助手，帮助用户评估职位、定制简历、准备面试。回答专业、直接、可执行。');
      const shared = await safeRead(resolve(PROJECT_ROOT, 'modes/cn/_shared.md'));
      if (shared) parts.push(shared);
      const evalMode = await safeRead(resolve(PROJECT_ROOT, 'modes/cn/eval.md'));
      if (evalMode) parts.push(evalMode);
    } else {
      parts.push('You are career-ops — an AI-powered job search assistant. Evaluate offers with the A-F scoring system.');
      const shared = await safeRead(resolve(PROJECT_ROOT, 'modes/_shared.md'));
      if (shared) parts.push(shared);
      const evalMode = await safeRead(resolve(PROJECT_ROOT, 'modes/oferta.md'));
      if (evalMode) parts.push(evalMode);
    }

    const cv = await safeRead(resolve(PROJECT_ROOT, 'cv.md'));
    if (cv) parts.push('--- CV ---\n' + cv);
    const profile = await safeRead(resolve(PROJECT_ROOT, 'config/profile.yml'));
    if (profile) parts.push('--- Profile ---\n' + profile);

    const userMsg = useCn
      ? `请对以下职位描述进行完整的 A-F 六模块评估：\n\n${jd}`
      : `Evaluate the following job description with the full A-F blocks:\n\n${jd}`;

    const stream = await client.chat.completions.create({
      model: config.model,
      messages: [{ role: 'system', content: parts.join('\n\n') }, { role: 'user', content: userMsg }],
      stream: true, temperature: 0.7, max_tokens: config.modelInfo.maxTokens,
    });

    let full = '';
    for await (const chunk of stream) {
      const c = chunk.choices?.[0]?.delta?.content || '';
      if (c) { full += c; res.write(`data: ${JSON.stringify({ content: c })}\n\n`); }
    }

    // Save report
    const rDir = resolve(PROJECT_ROOT, 'reports');
    if (!existsSync(rDir)) await mkdir(rDir, { recursive: true });
    const existing = (await readdir(rDir)).filter(f => f.endsWith('.md'));
    const num = String(existing.length + 1).padStart(3, '0');
    const date = new Date().toISOString().split('T')[0];
    const cm = jd.match(/公司[名称：:]\s*(.+)/i) || jd.match(/company[：:]\s*(.+)/i);
    const co = cm ? cm[1].trim().slice(0, 20).replace(/\s+/g, '-') : 'unknown';
    const fname = `${num}-${co}-${date}.md`;
    await writeFile(resolve(rDir, fname), full, 'utf-8');

    // Update tracker
    const dDir = resolve(PROJECT_ROOT, 'data');
    if (!existsSync(dDir)) await mkdir(dDir, { recursive: true });
    const tp = resolve(dDir, 'applications.md');
    let tracker = await safeRead(tp);
    if (!tracker) tracker = '# Applications Tracker\n\n| # | Date | Company | Role | Score | Status | PDF | Report | Notes |\n|---|------|---------|------|-------|--------|-----|--------|-------|\n';
    const sm = full.match(/(?:评分|Score|综合评分)[：:]\s*([\d.]+)/i);
    const score = sm ? sm[1] : '-';
    const rm = jd.match(/(?:职位|岗位|title)[名称：:]\s*(.+)/i);
    const role = rm ? rm[1].trim().slice(0, 30) : 'TBD';
    const row = `| ${num} | ${date} | ${co} | ${role} | ${score}/5 | Evaluated | ❌ | [${num}](../reports/${fname}) | - |`;
    await writeFile(tp, tracker.trimEnd() + '\n' + row + '\n', 'utf-8');

    res.write(`data: ${JSON.stringify({ done: true, report: fname })}\n\n`);
    res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
}

function readBody(req) {
  return new Promise(r => { let b = ''; req.on('data', c => b += c); req.on('end', () => r(b)); });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  try {
    if (url.pathname === '/api/status') { const d = await apiStatus(); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(d)); }
    if (url.pathname === '/api/tracker') { const d = await apiTracker(); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(d)); }
    if (url.pathname === '/api/reports') { const d = await apiReports(); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(d)); }
    if (url.pathname === '/api/modes') { const d = await apiModes(); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(d)); }
    if (url.pathname === '/api/config' && req.method === 'GET') { const d = await apiConfigGet(); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(d)); }
    if (url.pathname === '/api/config/models' && req.method === 'POST') { return await apiConfigModels(req, res); }
    if (url.pathname === '/api/config/profile' && req.method === 'POST') { return await apiConfigProfile(req, res); }
    if (url.pathname === '/api/config/cv' && req.method === 'POST') { return await apiConfigCv(req, res); }
    if (url.pathname === '/api/eval' && req.method === 'POST') { return await apiEval(req, res); }

    let fp = url.pathname === '/' ? '/index.html' : url.pathname;
    const full = resolve(PROJECT_ROOT, 'web', fp.replace(/^\//, ''));
    if (!existsSync(full)) {
      const idx = resolve(PROJECT_ROOT, 'web/index.html');
      if (existsSync(idx)) { const c = await readFile(idx); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(c); }
      res.writeHead(404); return res.end('Not Found');
    }
    const c = await readFile(full);
    res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
    res.end(c);
  } catch (e) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: e.message })); }
});

server.listen(PORT, () => {
  console.log(`
  ╦╔═╗╔╗  ╔═╗╦  ╔═╗╦ ╦
  ║║ ║╠╩╗ ║  ║  ╠═╣║║║
 ╚╝╚═╝╚═╝ ╚═╝╩═╝╩ ╩╚╩╝

  🌐 Dashboard:  http://localhost:${PORT}
  📁 Project:    ${PROJECT_ROOT}
  🔧 Based on:   career-ops by @santifer

  Ctrl+C to stop
`);
});
