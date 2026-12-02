# arch-skills

本仓库孵化面向 agent 的工程 skills。当前 effort：`code-map` skill——给 AI agent 的代码库结构导航地图。

## Language

### code-map 域

**代码地图（code map）**:
目标项目 `docs/code-map/` 下的纯 Markdown 文件层级，索引「功能在哪」，供 agent 渐进式下钻导航。
_Avoid_: repo map、架构文档、目录树打印。

**模块（module / 功能域）**:
地图里横切技术分层（pages/components/composables/stores/server）的功能域分组；只是地图分组，代码目录不动。
_Avoid_: 把技术分层（components 层、stores 层）当作模块。

**shared 模块**:
收纳不属于任何功能域的横切基础设施（基础 UI、搜索基建、应用基建）的模块。

**功能条目（feature entry）**:
模块文件里的一条：一个可独立指认的能力，其字段指向实现它的代码文件，不描述实现。

**INDEX.md**:
地图唯一入口（模块层），每模块一行；会话常驻成本所在，须守住 token 预算。

**Coverage 块（coverage block）**:
模块文件头部的置信度统计：文件清单核对数、抽读确认条目数、未读条目与未覆盖区名单、待定归属记录。地图诚实度的载体。
_Avoid_: 条目级 ⚠️ 散标（无人擦拭会永久悬挂）；视作可省略的实现细节——它是地图结构的一部分。

**谎报（lie）**:
功能条目里与代码不符的事实性字段：指向的文件路径不存在、symbols 非该文件实际导出、目录计数失实。机械可定、发现即修（以代码为准）；干活时只修事实性字段，条目存废与归属进报告。
_Avoid_: 与覆盖缺口混用；挂条目级 stale 标记代替修正（散标无人擦拭）。

**覆盖缺口（coverage gap）**:
代码库已存在而地图未收录的实现：未映射的新文件、目录计数漂移多出的部分。补齐需功能归属判断，只报告交 update 流程或人，不代判、不顺手补。
_Avoid_: 当作谎报机械修；把 agent 新建功能走的硬门槛「顺手补条目」算进缺口处置。

**核查器（checker）**:
skill 自带的 scripts/ 四查脚本：对账地图事实字段 vs 代码，只产发现清单（MISS/BAD/DRIFT/BROKEN-LINK），零修改零生成；另守 INDEX ≤1k tokens 预算（OVER，字节近似，守门项非谎报）。裁决与修图归 agent 按处置表。凡四查处皆可用（update 深查、init 自校验）；paths/counts/links 格式驱动栈无关，symbols 挂栈检测表（v1 只装 Nuxt/TS，未识别栈仅该查降级跳过）。脚本为默认路径，指令式清单是 fallback 与四查的定义文本。
_Avoid_: 与扫描器混用；让核查器写地图（它是证据生成器，不是修图者）；栈不支持时整脚本拒绝服务（只降级 symbols 一查）。

**扫描器（scanner）**:
代判断成图的可执行生成器（python/ts 扫描器）：聚类定模块、生成条目内容——init 的判断价值所在，已划出 scope，init 保持指令式。
_Avoid_: 与核查器混用——边界在「替 agent 生成地图内容」，不在「skill 里有没有脚本」。

**硬门槛段（hard-gate section）**:
init 写进目标项目 AGENTS.md/CLAUDE.md 的自足段：动功能前必走代码地图、复用已映射实现、未命中先全局搜索再新建并补条目、地图与代码冲突以代码为准并顺手修图。
_Avoid_: 视作 code-map skill 的一部分（它自足生效，无需安装 skill）；与地图本体（`docs/code-map/`）混淆。

**分诊规则（triage rules）**:
code-map SKILL.md 里的短段（Scope）：地图管「在哪」；术语含义归 GLOSSARY.md、决策原因归 docs/adr、项目规矩归 AGENTS.md。维护地图时术语定义与决策原因一律不进地图，在输出中提示分流。
_Avoid_: 把术语定义写进功能条目；init 代写 GLOSSARY/ADR（线索只进 init 报告，由人跑 /domain-modeling 落地）。

**同笔（same-commit）**:
地图变更与引发它的代码变更落在同一提交里；agent 动过的代码，其条目同笔补齐或修正。条目是功能的出生证明，不是孕检报告——图必须后于码，先图必撒谎（条目指向不存在的文件即谎报）。
_Avoid_: 先建条目再写码；地图变更攒批延后提交。

**新鲜度头（verified 行）**:
模块文件 Coverage 块内的 `verified: <short-sha>` 行（INDEX.md 另记全图值）：上次对账四查时的 HEAD。过期机械可判：模块 scope 内 `git diff <sha>..HEAD` 非空即 stale。用 commit 不用日期——日期会谎报「查过」，commit 是证据。
_Avoid_: 日期戳；条目级时间标记。

**update（对账刷新）**:
显式维护指令：按新鲜度头把模块分成 touched/untouched——touched 深查四查、轻量重复实现扫描（只报告）、重算 Coverage 块、推进 verified；untouched 的 diff 为空即免检推头。跑完全图对新 HEAD 为真。
_Avoid_: 每次全量重扫（贵到没人跑，恰与防腐烂相反）；对职责散文做语义审读（那归干活的 agent 机会性同笔修）。

**status（新鲜度报告）**:
只读探测器：读各模块新鲜度头 + git diff 计数，输出一行「N/M 模块 stale、落后 X commits」，零写入。
_Avoid_: 当作 update 的别名——status 只看，update 才修。

### stack-select 域

**非领域功能（non-domain functionality）**:
换一个项目也原样需要的功能（日期、表单校验、请求重试、虚拟列表）；找库的触发对象。领域逻辑不在其内。
_Avoid_: 把「代码短」当作免查理由——安全敏感的代码再短也查。

**找库（lookup）**:
写非领域功能前的固定流程：看 `package.json` → 取至多 3 个候选 → 先筛后查、逐项实时核验 → 有能用的就用，全被否决才手写并留注释。
_Avoid_: 凭记忆直接推荐库；把「搜到了」当作「核验过」；核验项查不到时用记忆补结论（应记未核实）。

**选型段（selection section）**:
带 `package.json` 的项目首次触发时写进其 AGENTS.md/CLAUDE.md 的自足段：找库纪律的常驻版。
_Avoid_: 视作 stack-select skill 的一部分（它自足生效，无需安装 skill）；与 code-map 的硬门槛段混用——那段管项目内复用，这段管项目外的库。

### idea-forge 域

**2023 反事实（2023 counterfactual）**:
发散阶段每条候选必答的一句话检验：为何在 AI 写代码普及前单人不会立项。用来识别真正吃到零开发成本红利的机会（极高交互/规则代码密度、长尾专精、一次性超个性化）。
_Avoid_: 把「现在能接大模型 API」当作 2023 反事实——那只是套壳，不是零代码成本红利。

**重客户端 / 轻运维（heavy-client, low-ops）**:
`idea-forge` 的架构红线与优先落点：把复杂度压进浏览器/本地客户端代码（纯前端、插件、WASM、本地优先、BYOK 或极轻单机），避开重后端、24/7 运维与持续代付算力账单。
_Avoid_: 把「零开发成本」混同于「零运维/零算力成本」。

**破框透镜（lens）**:
从「过去被研发人天杀死的区域」挖矿的 6 个发散视角（长尾深水区、重客户端/零运维、反妥协重建、一次性超个性化、脏活规则编码化、AI 工作流副产物）；每次按入口挑 2–3 个撞击，不机械全套。
_Avoid_: 拿同一透镜换皮产出 5 个变体。

**一晚抄袭测试（overnight-clone test）**:
对外产品压力测试的核心拷问：别人用同样 prompt 一晚也能写出壳子时，靠什么留住用户（交互完成度、垂直深规则、工作流寄生位、本地数据沉淀或先发渠道）。
_Avoid_: 用「功能多」或「界面好看」搪塞。

**决策卡（Idea Brief）**:
通过压力测试后在对话中输出的一页纸收口产物，聚焦 2023 反事实、轻量架构草图、竞品缺口、最大致命假设与 48 小时最小验证动作；默认不写盘。
_Avoid_: 写成动辄数页的完整 PRD 或擅自往当前仓库新建文档。
