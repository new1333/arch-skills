# 核验（live checks）

对每个候选跑，分两步：先筛后查。每一项记**通过 / 红旗 / 否决 / 未核实**四者之一；查不到就记未核实。标「否决」的项一命中，该候选即出局；其余红旗带进对比。

`<pkg>` 换成包名，scoped 包原样写（`@tanstack/react-query`）。命令在 bash 类 shell 里跑，依赖 `npm`、`curl`、`gh`（已 `gh auth login`）。`npm view` / `npm search` 走本机 npm 配置的 registry（国内多为镜像）；下载量接口 `api.npmjs.org` 要能直连 npmjs。

## 找候选

```sh
npm search --searchlimit=5 "<keywords>" --parseable
```

给出名称、简介、发布日期、版本、关键词。排序不保证按热度，所以名字先从记忆里想，这里用来补漏。

## 先筛：一条命令过完所有候选

3 个候选约 12 秒：

```sh
for p in <pkg1> <pkg2> <pkg3>; do
  echo "== $p"
  npm view "$p" version deprecated repository dist.unpackedSize --json
  curl -s "https://api.npmjs.org/downloads/point/last-week/$p"; echo
  npm view "$p" time --json | tail -3
done
```

- **弃用**：输出里有 `deprecated` 字段 → 否决。
- **下载量**：和同需求的其他候选比量级。低两个量级以上 → 否决：模型见得少的库，写出的 API 更容易是编的。所有候选都很小众时，手写往往是更好的选择。版本不到 1.0 或发布不满 2 年的库，要和主流候选同一量级才入围。
- **最近发布**（`time` 末尾几行，看最新正式版本）：距今超过一年 → 红旗，后查仓库状态。
- **体积**（`dist.unpackedSize`，解压后字节数）：只作粗略对比。
- **仓库地址**（`repository`，字符串和对象都有）：记下 `owner/repo`，后查要用。为空就 `gh search repos <pkg> --limit 1 --json fullName --jq '.[0].fullName'`。

## 后查：留下的候选逐项过

**类型声明、peer 依赖、依赖数、模块格式**：一条命令出四项。

```sh
npm view <pkg> --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s),ex=JSON.stringify(p.exports||"");console.log("types:",p.types||p.typings||ex.includes("types")?"declared":"none declared");console.log("peers:",JSON.stringify(p.peerDependencies||{}));console.log("deps:",Object.keys(p.dependencies||{}).join(", ")||"none");console.log("format:","type="+p.type,"module="+p.module,"exports="+(p.exports?"yes":"no"));console.log("sideEffects:",p.sideEffects===false?"none (tree-shakable)":p.sideEffects)})'
```

- `types: none declared` 时再查社区类型：`npm view @types/<pkg> version`（scoped 包写成 `@types/<scope>__<name>`）。两处都没有 → 否决：没有类型，agent 只能猜 API。
- `peers:` 的范围不含项目当前框架的大版本（如 React 19）→ 否决。
- `deps:` 比同需求的其他候选明显更长 → 红旗。
- `format:` 与 `sideEffects:`：`type=module` 或有 `module`/`exports`，且 `sideEffects: none`，才是 ESM、可摇树；否则红旗（体积进 bundle）。

**仓库状态与维护人数**：

```sh
gh api repos/<owner>/<repo> --jq '{archived, pushed_at, stars: .stargazers_count}'
gh api "repos/<owner>/<repo>/contributors?per_page=100" --jq 'length'
```

`archived: true` → 否决。一年内没有推送 → 红旗。贡献者只有 1–2 人 → 红旗。

**测试与 CI**：

```sh
gh api repos/<owner>/<repo>/contents/.github/workflows --jq '.[].name'
gh api repos/<owner>/<repo>/contents --jq '.[].name'
```

工作流清单 404，或工作流和根目录都看不出有测试 → 红旗。测试在子包里、从这里看不到 → 记未核实。

**README**：是否自称维护模式，有没有示例。

```sh
npm view <pkg> readme | head -40 | grep -i -n -E "maintenance mode|legacy|no longer maintained|deprecat|instead|in favor of|consider using"
f=$(printf '\140\140\140'); npm view <pkg> readme | grep -c "^$f"
```

前 40 行出现 maintenance mode、legacy、no longer maintained，或建议改用别的库 → 否决，下载量再大也一样（moment.js 即是）。只看前 40 行：正文里把自己称作某个库的 alternative 是自我介绍，不是弃用声明。第二行数的是代码块（`f` 即三个反引号），为 0 → 红旗。

**安全公告**：

```sh
gh api "/advisories?ecosystem=npm&affects=<pkg>@<version>" --jq '.[] | select(.summary | startswith("Withdrawn") | not) | "\(.severity): \(.summary) [\(.vulnerabilities[0].vulnerable_version_range) -> \(.vulnerabilities[0].first_patched_version)]"'
```

接口返回的是「该版本及以上」的公告，只看范围覆盖候选版本的条目：有 high 或 critical、且修复版本尚未发布 → 红旗。

**SSR / RSC / 无障碍**：项目用到服务端渲染，或候选是组件库时，读文档站，搜 RSC、Server Components、SSR、accessibility——README 通常不写这些。没有提及 → 记未核实，装上后写最小页面验证。

## 权衡

红旗带进对比时，两类最重：agent 能否可靠地用它（类型声明、文档示例、下载量），以及代码质量（测试、维护状态、安全公告）。包体积排在这两类之后。
