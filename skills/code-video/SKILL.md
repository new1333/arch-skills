---
name: code-video
description: 用纯代码生成视频的完整工具链，题材与画幅不限（片头、宣传片、产品介绍、讲解动画、竖屏短片、motion graphics）。画面是帧号的纯函数，无头 Chrome 逐帧 GPU 渲染，ffmpeg 合成，配乐音效由代码合成，可接入图片、录屏和外部音轨。Use when asked to make a video, animated short, title sequence, promo or explainer from code, or to change and re-render a film built on this engine.
---

# 纯代码视频

画面是**帧号的纯函数**：整支片子只有一个入口 `renderFrame(frame)`，任何一帧都能直接算出来。于是预览、拖动、运动模糊、转场和并行渲染都只是"多算几次"；声音按同一张帧号提示表合成，音画天然对齐。

这套工具链管的是**怎么搭、按什么顺序做、在哪里检查**。题材、结构、画幅、帧率、节奏、配色、字体、素材，都由每一支片子自己决定。

每一步以完成判据收尾，判据满足再进下一步。写第一个场景之前把 [`reference/scene-api.md`](reference/scene-api.md) 读一遍；出现症状、或要改动管线之前读 [`reference/pitfalls.md`](reference/pitfalls.md)。

## 1. 搭建，拿到基线

```bash
node <本 skill 目录>/scripts/new.mjs <工程目录>     # 空目录；工作区为空时用 .
```

它复制引擎、安装依赖（ffmpeg 二进制取自本地缓存）、裁剪字体子集，并渲染一张示例片的接触表 `preview/smoke.png`。依赖已缓存时约 10 秒；第一次要从 GitHub 下载 ffmpeg，约 1 分钟。

**看这张图**：画面方向正确、中英文字体清晰、每格标着帧号和场景名。日志里 `renderer:` 一行写明渲染用的是谁——一块显卡，或者 `Microsoft Basic Render Driver`（软件光栅，每帧约慢 40 倍，效果完整）。

完成判据：这张图看过且无异常，输出里没有 `PAGE ERRORS`。

## 2. 立起配置和剪辑表

配置集中在三个文件：`film/src/config.js`（画幅、帧率）、`film/src/edl.js`（片名、输出文件名、节奏 BPM、外部音轨，以及场景表——每场的帧数和配乐档位）、`film/src/timeline.js`（场景顺序与转场）。配色在 `core/color.js`，保留键名、改值；字体在 `core/fonts.js` 的 `FONT_FILES`，源文件放 `fonts/dl/`。

素材走 `assets/`：图片放进目录并登记在 `assets/manifest.json`；录屏或实拍片段用 `node tools/import.mjs <视频> [--audio]` 转成帧序列并自动登记；配音或现成音乐写进 `FILM.stems`。

先把剪辑表立起来：每场放一个只有底色和场名的[最小场景](reference/scene-api.md#场景模块)，然后 `node tools/build.mjs && node tools/still.mjs` 出一张全片接触表。

完成判据：接触表上各场的顺序和长度与设想一致，总帧数是对的。

## 3. 逐场制作

每场一个文件：`film/src/scenes/<id>.js`。对每一场：

1. 写 `draw`（按需加 `fx`、`mb`、`cues`），整份一次写完。
2. `node tools/still.mjs --scene <id> --lt <关键帧,逗号分隔>` 看这一场的接触表——挑动作的起点、中点、终点和停留。
3. 至少一帧看全尺寸：`node tools/still.mjs <帧号> --full`。压字、溢出、错位只有在这个尺寸下才看得见。
4. 有问题就改，回到第 2 步。

改了文案或新加了字，先 `node tools/build.mjs`：字体子集是按实际用字裁剪的。

完成判据：每一场都看过自己的接触表和至少一张全尺寸帧，并且都干净。

## 4. 复查转场

```bash
node tools/still.mjs --cuts
```

每个切点前后各几帧排在一起，标签里的 `→ <下一场> lf<n>` 是下一场自己的帧号。逐个切点看：

- 切点前有没有空镜。
- 出场的内容是不是在转场接手之前就自己走掉了。
- 下一场的开场是不是在还看不见的时候就已经演完。
- 两场的先后有没有反。
- `lf` 跨过切点是否连续递增。

完成判据：每个切点的表都看过，五项都成立。

## 5. 配乐

声音来自两处声明：场景的 `cues()` 给每个画面事件一个音效，`EDL` 里每场的 `mix` 决定这一段铺什么伴奏。

```bash
npm run synth
```

它打印提示音计数和逐场响度表。你听不到声音，这些数字就是检查：计数与写下的 cue 对得上；推进段约 −13 到 −15 dB、舒缓段约 −21 dB（按这支片子的设计读）；没有 `no sound for cue type` 报错——类型名写错会直接失败。

完成判据：synth 成功退出，计数和响度表都读过且符合设计。

## 6. 扫描、渲染、校验、复查

```bash
npm run scan      # 逐帧渲染一遍，列出会抛错的帧
npm run render    # 并行渲染 → x264 → 响度归一化 → 混流 → out/<slug>.mp4
npm run verify    # 流参数、帧数、时长、响度、音画偏移
```

`npm run film` 把构建、配乐、扫描、渲染、校验一次跑完。1080p60 下渲染耗时约为片长的 5 倍（参考机器：12 秒的片约 1 分钟），长片放后台跑。校验结果不合理时，先怀疑校验方法，再怀疑成片。

校验通过后从**成片文件**里抽帧看：`node tools/mp4sheet.mjs` 出 12 帧的一张表，改动过的场再抽全尺寸帧（`node tools/mp4sheet.mjs out/<slug>.mp4 <帧号> --full`）。

完成判据：verify 输出 `all checks passed`；每一处修改都在成片抽出的帧里确认过生效。

## 交付

给出成片路径和修改入口（`npm run play` 预览；文案在 `film/src/scenes/`，顺序与时长在 `edl.js`），并写明两类结论：哪些靠数据核对过（帧数、响度、音画偏移、各场静帧），哪些需要对方亲眼看和听（运动中的手感、配乐是否好听）。连续播放过的才说连续播放过。

## 省 token

原片 90 秒用了 257 次模型请求、1.12 亿 token，其中 95% 是对同一上下文的重复读取。成本约等于**请求数 × 上下文长度**，所以：

- 一次命令做完一个阶段，一次看图回答一个问题。接触表一格 480 像素宽、一张十来格；全尺寸只看要紧的单帧。
- 输出长的命令（渲染日志、扫描）用 `tail` / `grep` 只取要读的几行。`film/src/generated/` 下是数据文件，不读出来。
- 验证改动用 `--scene … --lt …` 只看相关的几帧。
- 长渲染放后台，等待时写文档或做下一场。
- 工具脚本和测试脚本写成文件再运行：内联的 `node -e` 和带嵌套引号的 heredoc 会被 shell 转义改写，原会话和整理这套工具链时各因此失败过两次。

## 参考

- [`reference/scene-api.md`](reference/scene-api.md) — 场景模块、时钟、后期参数、转场、音效提示表、素材接入。
- [`reference/pitfalls.md`](reference/pitfalls.md) — 按"症状 → 原因 → 处理"排列，分"制作时要留意"和"引擎已处理好"两部分。
- [`reference/moves/INDEX.md`](reference/moves/INDEX.md) — 用这套接口做出来的第一支片子（16 场）的源码，按手法索引；是接口的实例，不是片子的模板。
