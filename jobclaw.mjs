#!/usr/bin/env node

/**
 * jobclaw.mjs — JobClaw CLI 入口
 *
 * AI 驱动的国内求职 Pipeline
 * 用法:
 *   node jobclaw.mjs          → 显示帮助
 *   node jobclaw.mjs eval     → 评估职位
 *   node jobclaw.mjs pdf      → 生成定制简历
 *   node jobclaw.mjs tracker  → 查看求职追踪
 *   node jobclaw.mjs config   → 初始化配置
 */

import chalk from 'chalk';
import inquirer from 'inquirer';
import { readFile, writeFile, mkdir, copyFile, access } from 'fs/promises';
import { resolve, dirname } from 'path';
import { existsSync } from 'fs';
import { createAgent, checkSetup, PROJECT_ROOT } from './lib/agent.mjs';

// ─── 品牌 ───────────────────────────────────────────────────

const BRAND = `
     ╦╔═╗╔╗  ╔═╗╦  ╔═╗╦ ╦
     ║║ ║╠╩╗ ║  ║  ╠═╣║║║
    ╚╝╚═╝╚═╝ ╚═╝╩═╝╩ ╩╚╩╝
`;

function showBanner() {
  console.log(chalk.cyan(BRAND));
  console.log(chalk.gray('  AI 驱动的求职 Pipeline · DeepSeek / Kimi'));
  console.log();
}

// ─── 帮助 ───────────────────────────────────────────────────

function showHelp() {
  showBanner();
  console.log(chalk.bold('  命令:'));
  console.log();
  console.log(`  ${chalk.green('jobclaw eval')}      评估一个职位（粘贴 JD）`);
  console.log(`  ${chalk.green('jobclaw pdf')}       生成定制简历 PDF`);
  console.log(`  ${chalk.green('jobclaw tracker')}   查看求职追踪表`);
  console.log(`  ${chalk.green('jobclaw config')}    初始化/编辑个人配置`);
  console.log();
  console.log(chalk.gray('  首次使用请先运行: node jobclaw.mjs config'));
  console.log();
}

// ─── Config 命令 ─────────────────────────────────────────────

async function cmdConfig() {
  showBanner();
  console.log(chalk.bold('⚙️  初始化配置\n'));

  const configDir = resolve(PROJECT_ROOT, 'config');
  const dataDir = resolve(PROJECT_ROOT, 'data');
  const reportsDir = resolve(PROJECT_ROOT, 'reports');
  const outputDir = resolve(PROJECT_ROOT, 'output');

  // 创建目录
  for (const dir of [configDir, dataDir, reportsDir, outputDir]) {
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true });
      console.log(chalk.green(`  ✓ 创建目录: ${dir.replace(PROJECT_ROOT, '.')}`));
    }
  }

  // 复制 profile 模板
  const profileDest = resolve(configDir, 'profile.yml');
  const profileSrc = resolve(configDir, 'profile.example.yml');
  if (!existsSync(profileDest) && existsSync(profileSrc)) {
    await copyFile(profileSrc, profileDest);
    console.log(chalk.green('  ✓ 创建 config/profile.yml（请编辑填入你的信息）'));
  } else if (!existsSync(profileDest)) {
    console.log(chalk.yellow('  ⚠ config/profile.example.yml 不存在，跳过'));
  } else {
    console.log(chalk.gray('  · config/profile.yml 已存在'));
  }

  // 复制 models 模板
  const modelsDest = resolve(configDir, 'models.yml');
  const modelsSrc = resolve(configDir, 'models.example.yml');
  if (!existsSync(modelsDest) && existsSync(modelsSrc)) {
    await copyFile(modelsSrc, modelsDest);
    console.log(chalk.green('  ✓ 创建 config/models.yml（请填入你的 API Key）'));
  } else if (!existsSync(modelsDest)) {
    console.log(chalk.yellow('  ⚠ config/models.example.yml 不存在，跳过'));
  } else {
    console.log(chalk.gray('  · config/models.yml 已存在'));
  }

  // 检查 cv.md
  const cvPath = resolve(PROJECT_ROOT, 'cv.md');
  if (!existsSync(cvPath)) {
    console.log(chalk.yellow('\n  ⚠ 还没有简历文件 cv.md'));
    const { createCV } = await inquirer.prompt([{
      type: 'confirm',
      name: 'createCV',
      message: '是否现在创建一个简历模板？',
      default: true,
    }]);
    if (createCV) {
      const cvTemplate = `# 你的姓名

## 个人信息
- 手机：138-xxxx-xxxx
- 邮箱：your@email.com
- 城市：上海
- 微信：your_wechat

## 专业概述
在此描述你的职业概要，3-4 句话。

## 工作经历

### 高级工程师 — 某公司
*2022.06 - 至今*
- 负责 xxx 系统的架构设计与开发
- 带领 x 人团队完成 xxx 项目
- xxx 指标提升 xx%

### 工程师 — 某公司
*2019.07 - 2022.05*
- 参与 xxx 项目开发
- 负责 xxx 模块

## 项目经验

### 项目名称
- 技术栈：xxx
- 职责：xxx
- 成果：xxx

## 教育背景
- 某大学 · 计算机科学 · 本科 · 2015-2019

## 技能
- 编程语言：Python, JavaScript, Go
- 框架：React, Node.js, FastAPI
- 工具：Docker, K8s, Git
- 语言：中文（母语）、英文（流利）
`;
      await writeFile(cvPath, cvTemplate, 'utf-8');
      console.log(chalk.green('  ✓ 创建 cv.md 模板（请编辑填入你的真实信息）'));
    }
  } else {
    console.log(chalk.gray('  · cv.md 已存在'));
  }

  // 初始化 tracker
  const trackerPath = resolve(dataDir, 'applications.md');
  if (!existsSync(trackerPath)) {
    const trackerTemplate = `# 求职追踪表

| # | 日期 | 公司 | 职位 | 评分 | 状态 | PDF | 报告 | 备注 |
|---|------|------|------|------|------|-----|------|------|
`;
    await writeFile(trackerPath, trackerTemplate, 'utf-8');
    console.log(chalk.green('  ✓ 创建 data/applications.md'));
  }

  // 状态检查
  console.log();
  const setup = checkSetup();
  console.log(chalk.bold('  状态检查:'));
  console.log(`    简历 cv.md:        ${setup.cv ? chalk.green('✓') : chalk.red('✗')}`);
  console.log(`    个人配置 profile:  ${setup.profile ? chalk.green('✓') : chalk.red('✗')}`);
  console.log(`    模型 API Key:      ${setup.models ? chalk.green('✓') : chalk.red('✗')}`);
  console.log();

  if (setup.ready) {
    console.log(chalk.green.bold('  ✅ 配置完成！可以开始使用:'));
    console.log(chalk.gray('     node jobclaw.mjs eval   ← 评估你的第一个职位'));
  } else {
    console.log(chalk.yellow('  ⚠ 请完成以上未完成的配置项'));
  }
  console.log();
}

// ─── Eval 命令 ──────────────────────────────────────────────

async function cmdEval() {
  showBanner();

  // 前置检查
  const setup = checkSetup();
  if (!setup.models) {
    console.log(chalk.red('❌ 未配置 AI 模型 API Key'));
    console.log(chalk.gray('   请先运行: node jobclaw.mjs config'));
    console.log(chalk.gray('   然后编辑 config/models.yml 填入你的 DeepSeek 或 Kimi API Key'));
    return;
  }

  if (!setup.cv) {
    console.log(chalk.yellow('⚠ 未找到 cv.md，评估结果的简历匹配部分将为空'));
    console.log(chalk.gray('  建议先运行: node jobclaw.mjs config'));
    console.log();
  }

  // 选择模型
  const { provider } = await inquirer.prompt([{
    type: 'list',
    name: 'provider',
    message: '选择 AI 模型:',
    choices: [
      { name: '🔥 DeepSeek V3（推荐，性价比高）', value: 'deepseek' },
      { name: '🌙 Kimi 128K（超长上下文）', value: 'kimi' },
    ],
  }]);

  // 输入 JD
  console.log();
  console.log(chalk.cyan('📋 请粘贴职位描述（JD）'));
  console.log(chalk.gray('   支持：直接粘贴 JD 文本'));
  console.log(chalk.gray('   输入完成后，在新行输入 END 结束'));
  console.log();

  const { jd } = await inquirer.prompt([{
    type: 'editor',
    name: 'jd',
    message: '职位描述:',
    waitForUseInput: false,
  }]);

  if (!jd || jd.trim().length < 20) {
    console.log(chalk.red('❌ JD 内容太短，请提供完整的职位描述'));
    return;
  }

  console.log();
  console.log(chalk.cyan('🤖 正在分析职位...'));
  console.log(chalk.gray(`   模型: ${provider === 'deepseek' ? 'DeepSeek V3' : 'Kimi 128K'}`));
  console.log(chalk.gray('─'.repeat(60)));
  console.log();

  try {
    const agent = await createAgent(provider);

    const response = await agent.chat('eval',
      `请对以下职位描述进行完整的 A-F 六模块评估：\n\n${jd}`
    );

    // 保存报告
    console.log();
    console.log(chalk.gray('─'.repeat(60)));

    const { saveReport } = await inquirer.prompt([{
      type: 'confirm',
      name: 'saveReport',
      message: '是否保存评估报告？',
      default: true,
    }]);

    if (saveReport) {
      const reportsDir = resolve(PROJECT_ROOT, 'reports');
      if (!existsSync(reportsDir)) await mkdir(reportsDir, { recursive: true });

      // 生成报告编号
      const { readdirSync } = await import('fs');
      const existing = readdirSync(reportsDir).filter(f => f.endsWith('.md'));
      const nextNum = String(existing.length + 1).padStart(3, '0');
      const date = new Date().toISOString().split('T')[0];

      // 简单提取公司名
      const companyMatch = jd.match(/公司[名称：:]\s*(.+)/i)
        || jd.match(/(?:company|企业)[：:]\s*(.+)/i);
      const company = companyMatch ? companyMatch[1].trim().slice(0, 20).replace(/\s+/g, '-') : 'unknown';

      const filename = `${nextNum}-${company}-${date}.md`;
      const reportPath = resolve(reportsDir, filename);
      await writeFile(reportPath, response, 'utf-8');
      console.log(chalk.green(`✅ 报告已保存: reports/${filename}`));

      // 更新 tracker
      const trackerPath = resolve(PROJECT_ROOT, 'data/applications.md');
      if (existsSync(trackerPath)) {
        const tracker = await readFile(trackerPath, 'utf-8');
        const scoreMatch = response.match(/(?:评分|Score|综合评分)[：:]\s*([\d.]+)/i);
        const score = scoreMatch ? scoreMatch[1] : '-';
        const roleMatch = jd.match(/(?:职位|岗位|title)[名称：:]\s*(.+)/i);
        const role = roleMatch ? roleMatch[1].trim().slice(0, 30) : '待确认';

        const newRow = `| ${nextNum} | ${date} | ${company} | ${role} | ${score}/5 | 已评估 | ❌ | [${nextNum}](../reports/${filename}) | - |`;
        await writeFile(trackerPath, tracker.trimEnd() + '\n' + newRow + '\n', 'utf-8');
        console.log(chalk.green('✅ 已更新求职追踪表'));
      }
    }
  } catch (err) {
    console.error(chalk.red(`\n❌ 评估失败: ${err.message}`));
    if (err.message.includes('API Key')) {
      console.log(chalk.gray('   请检查 config/models.yml 中的 api_key 是否正确'));
    }
  }
}

// ─── PDF 命令 ────────────────────────────────────────────────

async function cmdPdf() {
  showBanner();

  const setup = checkSetup();
  if (!setup.cv) {
    console.log(chalk.red('❌ 未找到 cv.md，无法生成简历'));
    console.log(chalk.gray('   请先运行: node jobclaw.mjs config'));
    return;
  }
  if (!setup.models) {
    console.log(chalk.red('❌ 未配置 AI 模型 API Key'));
    return;
  }

  const { provider } = await inquirer.prompt([{
    type: 'list',
    name: 'provider',
    message: '选择 AI 模型:',
    choices: [
      { name: '🔥 DeepSeek V3', value: 'deepseek' },
      { name: '🌙 Kimi 128K', value: 'kimi' },
    ],
  }]);

  console.log();
  console.log(chalk.cyan('📋 请粘贴目标职位的 JD（用于定制简历）'));
  console.log(chalk.gray('   输入完成后，在新行输入 END 结束'));
  console.log();

  const { jd } = await inquirer.prompt([{
    type: 'editor',
    name: 'jd',
    message: '职位描述:',
  }]);

  if (!jd || jd.trim().length < 20) {
    console.log(chalk.red('❌ JD 内容太短'));
    return;
  }

  console.log();
  console.log(chalk.cyan('🤖 正在生成定制简历...'));
  console.log(chalk.gray('─'.repeat(60)));
  console.log();

  try {
    const agent = await createAgent(provider);

    const cv = await readFile(resolve(PROJECT_ROOT, 'cv.md'), 'utf-8');
    const template = await readFile(resolve(PROJECT_ROOT, 'templates/cv-template.html'), 'utf-8');

    const prompt = `请根据以下 JD 和我的简历，生成一份针对该职位定制的完整 HTML 简历。

要求：
1. 基于模板结构，替换所有 {{占位符}} 为实际内容
2. 从 JD 中提取 15-20 个关键词，自然融入简历
3. Professional Summary 针对该职位重写，突出匹配点
4. 工作经历按与 JD 的相关度重新排序
5. 选择最相关的 3-4 个项目
6. 不要发明我没有的经验，只基于真实内容重新措辞
7. 输出完整的 HTML（不要代码块包裹，直接输出 HTML）

---目标职位 JD---
${jd}

---我的简历---
${cv}

---HTML 模板结构---
${template}`;

    const htmlContent = await agent.chatComplete('pdf', prompt);

    // 保存 HTML 并生成 PDF
    const outputDir = resolve(PROJECT_ROOT, 'output');
    if (!existsSync(outputDir)) await mkdir(outputDir, { recursive: true });

    const date = new Date().toISOString().split('T')[0];
    const htmlPath = resolve(outputDir, `cv-${date}.html`);
    const pdfPath = resolve(outputDir, `cv-${date}.pdf`);

    // 清理 HTML（移除可能的代码块标记）
    let cleanHtml = htmlContent;
    if (cleanHtml.startsWith('```')) {
      cleanHtml = cleanHtml.replace(/^```html?\n?/, '').replace(/\n?```$/, '');
    }

    await writeFile(htmlPath, cleanHtml, 'utf-8');
    console.log(chalk.green(`\n✅ HTML 已保存: output/cv-${date}.html`));

    // 尝试生成 PDF
    console.log(chalk.cyan('📄 正在生成 PDF...'));
    try {
      const { execSync } = await import('child_process');
      execSync(`node "${resolve(PROJECT_ROOT, 'generate-pdf.mjs')}" "${htmlPath}" "${pdfPath}"`, {
        stdio: 'inherit',
        cwd: PROJECT_ROOT,
      });
    } catch {
      console.log(chalk.yellow('⚠ PDF 生成失败（可能需要安装 Playwright 浏览器）'));
      console.log(chalk.gray('  运行: npx playwright install chromium'));
      console.log(chalk.gray(`  然后: node generate-pdf.mjs "${htmlPath}" "${pdfPath}"`));
    }
  } catch (err) {
    console.error(chalk.red(`\n❌ 简历生成失败: ${err.message}`));
  }
}

// ─── Tracker 命令 ────────────────────────────────────────────

async function cmdTracker() {
  showBanner();

  const trackerPath = resolve(PROJECT_ROOT, 'data/applications.md');
  if (!existsSync(trackerPath)) {
    console.log(chalk.yellow('  ⚠ 暂无求职记录'));
    console.log(chalk.gray('  先用 node jobclaw.mjs eval 评估一个职位'));
    return;
  }

  const content = await readFile(trackerPath, 'utf-8');
  const lines = content.trim().split('\n');

  // 解析表格
  const dataLines = lines.filter(l => l.startsWith('|') && !l.includes('---'));
  if (dataLines.length <= 1) {
    console.log(chalk.yellow('  📭 暂无求职记录'));
    console.log(chalk.gray('  先用 node jobclaw.mjs eval 评估一个职位'));
    return;
  }

  console.log(chalk.bold('  📊 求职追踪表\n'));

  // 统计
  const records = dataLines.slice(1); // 去掉表头
  const total = records.length;
  const evaluated = records.filter(r => r.includes('已评估')).length;
  const applied = records.filter(r => r.includes('已投递')).length;
  const interview = records.filter(r => r.includes('面试中')).length;
  const offer = records.filter(r => r.includes('已拿offer')).length;

  console.log(chalk.cyan(`  总计: ${total}  |  已评估: ${evaluated}  |  已投递: ${applied}  |  面试中: ${interview}  |  Offer: ${offer}`));
  console.log();

  // 打印表格
  console.log(chalk.gray(content));
}

// ─── 主入口 ──────────────────────────────────────────────────

const command = process.argv[2];

switch (command) {
  case 'eval':
    await cmdEval();
    break;
  case 'pdf':
    await cmdPdf();
    break;
  case 'tracker':
    await cmdTracker();
    break;
  case 'config':
    await cmdConfig();
    break;
  case '--help':
  case '-h':
  case undefined:
    showHelp();
    break;
  default:
    console.log(chalk.red(`未知命令: ${command}`));
    showHelp();
}
