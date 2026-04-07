# JobClaw — AI 求职 Command Center

> 基于 [career-ops](https://github.com/santifer/career-ops) 深度定制的国内扩展版。使用 DeepSeek 和 Kimi 大语言模型进行深度职位评估、定制 ATS 简历，并通过极具 Cyberpunk 风格的 Web Dashboard 进行求职全流程追踪。

![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=node.js&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat&logo=playwright&logoColor=white)
![DeepSeek](https://img.shields.io/badge/Model-DeepSeek_V3-0055ff?style=flat)
![Kimi](https://img.shields.io/badge/Model-Kimi_128K-ff007f?style=flat)

---

## What Is This

JobClaw 是一个为你打造的**本地化 AI 求职调度中心**。与其手动在表格里记录投递记录，不如交给 AI pipeline：

- 🧠 **六大模块全方位评估**：粘贴一段 JD（无论中英文），AI 将从岗位匹配度、薪资福利、简历修改策略、面试 STAR 法则准备等 6 个维度为你生成中文深度报告。
- ⚡ **无缝接入国内大模型**：内置 DeepSeek V3 和 Kimi (Moonshot) 支持。价格低廉或免费，速度极快，无需复杂的网络配置。
- 🖨️ **针对性简历生成**：根据每一次的 JD 评估，自动提取关键词并生成专属于该岗位的 PDF ATS 友好中文简历。
- 🕸️ **Cyberpunk 界面**：抛弃繁琐的命令行操作，全新的 Dashboard 提供沉浸式 3D 星云背景、发光玻璃态卡片，以及一站式配置中心（个人信息、简历 Markdown、API Keys）。

> **保留了 career-ops 原汁原味的精髓**：如果你拥有 Claude Code，你依然可以使用 `claude` 命令调用最原本的英文工作流以及批量扫描功能。

---

## ⚡ Quick Start

```bash
# 1. 克隆与安装
git clone https://github.com/MindDock/JobClaw.git
cd JobClaw && npm install
npx playwright install chromium   # PDF 生成依赖

# 2. 启动 Cyberpunk Dashboard
npm run dashboard
# 浏览器将自动打开 http://localhost:3000

# 3. 在 UI 中完成【快速设置】
# 🎈 配置你的 DeepSeek 或 Kimi API Key
# 👤 填写薪资和目标岗位
# 📄 将你的 Markdown 简历填入设置页面

# 4. 开始使用！
# 在 "评估职位" 页面粘贴任何 Boss直聘 或 猎聘 的岗位描述。
```

---

## 核心特性

| 功能 | 说明 |
|------|-------------|
| **沉浸式控制台** | 告别终端黑框，在浏览器中体验带动态 3D 网格、玻璃毛玻璃特效和赛博朋克发光的 UI。 |
| **本地化配置** | `config/profile.yml` 预设了“底线年包”、“户口”、“N薪结构”等国内求职特有标签。 |
| **一键 PDF 生成** | 专为国内 HR 视觉习惯打造的单列简历模板（`cv-template.html`），内置 Noto Sans SC 字体。 |
| **双轨运行系统** | 终端输入 `node jobclaw.mjs eval` 使用轻量 CLI，输入 `npm run dashboard` 使用 Web 端。 |

## 目录结构

```
JobClaw/
├── web/
│   └── index.html               # 核心 Dashboard UI (Cyberpunk 风格)
├── server.mjs                   # Dashboard 后端 API 服务器
├── jobclaw.mjs                  # 国内轻量 CLI 交互入口
├── lib/
│   ├── agent.mjs                # OpenAI 兼容 API 调用 (适配 DeepSeek/Kimi)
│   └── models.mjs               # 模型配置与 Key 管理
├── modes/cn/                    # 🔴 国内定制提示词：
│   ├── _shared.md               # 中文全栈/后端/产品 原型规范
│   ├── eval.md                  # 中文 A-F 模块深度评估
│   └── pdf.md                   # ATS 简历映射规则
├── templates/
│   ├── cv-template.html         # 国内审美：单栏/高对比度/衬线+无衬线混排
│   └── states.yml               # 中文求职状态枚举
├── data/                        # 追踪记录 tracker tsv
└── reports/                     # 评估报告存档
```

## 技术栈

- **Agent Framework**: Pure Node.js (Fetch API to OpenAI compatible endpoints)
- **UI & Frontend**: Vanilla HTML/JS, advanced CSS3 (backdrop-filter, masking, 3D transform, root variables)
- **PDF Generation**: Playwright
- **Configuration Management**: js-yaml

---

## 开源致谢

这是一个在 [santifer/career-ops](https://github.com/santifer/career-ops) 基础上深度重构的中国本土化版本。感谢原作者 @santifer 提供的出色的 Agent pipeline 和 `CLAUDE.md` 思路。

## License

MIT://santifer.io)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://linkedin.com/in/santifer)
[![Email](https://img.shields.io/badge/Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white)](mailto:hola@santifer.io)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/santifer)
