# 选型段（selection section）

写给任何读到目标项目 AGENTS.md / CLAUDE.md 的 agent：自足，不提本 skill，不假设安装。纪律属于仓库，skill 只是查证工具。

## 写入规则（带 `package.json` 的项目首次触发本 skill、且没有此段时执行）

- **目标文件**：有 AGENTS.md 追加至 AGENTS.md；只有 CLAUDE.md 追加至 CLAUDE.md；皆无 → 新建 AGENTS.md（本模板 + 一行文件用途说明；语言取仓库 README 主导语言，无则英文）。
- **位置**：紧跟标题 / Overview 的第一个正文章节（顶部注意力最高，此段每 session 加载）。已有代码地图的硬门槛段时排在它后面：先找项目内的，再找项目外的。
- **语言**：匹配目标文件既有语言（下方英文模板按需转写，语义不变）。
- **纯追加**：一字不动既有内容。
- **预算**：~10 行 / ~120 tokens 量级。
- **措辞**：正向（reuse / verify），统一 leading word "library"。
- **收尾**：在输出里报告写了哪个文件、加了什么。

## 模板

以下 fenced block 的内容即要追加的原文：

```markdown
# Libraries

Before hand-rolling non-domain functionality (anything another project
would also need) or adding a dependency, look for a mature, agent-friendly
npm library:

1. Already in `package.json`? Reuse it.
2. Nothing there? Search npm; take at most 3 candidates.
3. Verify each live — deprecation, weekly downloads, latest release,
   repository activity, peer dependencies, types, advisories — never from
   memory.
4. Use the one that passes; say which you chose, which you rejected and
   why in the commit message. None passes? Hand-roll it, and leave a
   one-line comment naming the libraries you ruled out.
```
