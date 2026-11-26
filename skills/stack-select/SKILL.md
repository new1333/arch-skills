---
name: stack-select
description: Use when about to hand-roll non-domain functionality in a frontend project, or when choosing or adding a dependency there — search npm for a mature, agent-friendly library and verify it live before writing code.
---

# stack-select

给前端项目找 npm 库的纪律：写非领域功能前先找库，选库只认实时查到的证据。模型记忆只用来想候选名。

本 skill 是查证工具。日常触发零仪式——写进目标项目 AGENTS.md 的选型段自足生效（模板：[references/selection-section.md](references/selection-section.md)）。

## Scope

只管项目外的 npm 生态。项目内有没有现成实现，归代码地图的硬门槛段，或没有地图时的常规搜索。术语归 GLOSSARY.md；值得留档的选型原因归 docs/adr，在输出中提示分流 `/domain-modeling`，由人落地。

## 找库（lookup）

触发：要写一段**非领域功能**（换一个项目也原样需要的功能，如日期、表单校验、请求重试、虚拟列表），或要给项目加依赖、选库。

1. **判边界**。安全敏感的代码（加密、认证、解析不可信输入）和预计 50 行以上的基础设施代码必查，安全敏感的再短也查。领域逻辑、用已有库拼的 50 行以内的胶水、一次性脚本和测试辅助，直接写。
2. **取候选，至多 3 个**。这是时间盒：盒内没有能用的就手写，搜索到此为止。先看 `package.json`：同一需求已有库就用它；没有就按序找：框架官方方案 → npm 搜索里靠前的 → 记忆里的名字。每个名字都要过下一步。
3. **实时核验**。按 [references/checks.md](references/checks.md) 先筛后查。每一项都记下通过、红旗、否决或未核实。
4. **落地**。有没被否决的候选，就按 checks.md 的权衡定一个用它，提交说明里写清选了谁、否了谁、为什么。全被否决就手写，并在模块头留一行注释：查过哪些库、为何都不达标。

版本不到 1.0、或发布不满 2 年的库，下载量与同需求的主流候选同一量级才入围；用它写代码前先读当前版本的文档和类型。

换掉很贵的选择（框架、组件库、样式方案），在安装或搭脚手架之前，把结论和它依赖的假设（团队熟悉度、既有合同、偏好）摆给人看。

## 选型段：让纪律常驻

带 `package.json` 的项目首次触发本 skill 时，AGENTS.md/CLAUDE.md 里还没有选型段就追加，并在输出里报告写了什么（写入规则与模板：[references/selection-section.md](references/selection-section.md)）。没有 `package.json` 的场合只回答，不落文件。
