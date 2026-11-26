# 场景接口

写场景需要的全部约定。各函数的完整签名在 `film/src/core/` 各文件的开头注释里；能直接用的完整例子见 [`moves/INDEX.md`](moves/INDEX.md)。

## 场景模块

一场戏是一个默认导出的对象，一个文件：

```js
import { C } from '../core/color.js';
import { txt } from '../core/text.js';
import { F } from '../core/fonts.js';

export default {
  id: 'intro', // 唯一；--scene 按前缀匹配
  name: '开场', // 预览器和接触表标签用
  en: 'INTRO', // 可选

  draw(ctx, f, env) {
    // 必需。本地帧号 f 的纯函数：同样的 f 永远画出同样的画面
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 0, env.W, env.H);
    txt(ctx, 'intro', env.W / 2, env.H / 2, { font: F.en(80, 800), color: C.bone, align: 'center' });
  },

  fx(f, fx) {}, // 可选：这一帧的后期参数（见"后期"）
  mb: (f) => 4, // 可选：运动模糊子采样数，1–8
  cues(add) {}, // 可选：音效提示，add(本地帧, 类型, 参数)
};
```

在 `film/src/timeline.js` 里 import 并按 `edl.js` 的顺序放进场景数组。两处数量不一致会在启动时报错。

模块顶层保持纯粹：配乐和校验工具会在 Node 里（没有 DOM）加载时间轴，所以会用到 `document` 的准备工作——点云、离屏图层、位图——放进 `draw` 里按需做一次：

```js
let cloud = null;
// …draw 里：
cloud ??= textPoints('FIN', F.en(300, 900));
```

## 时钟

- **本地帧号 = 全局帧号 − 本场起点。本地第 0 帧就是切点本身。**
- 转场 `dur` 帧以切点为中心：上一场在转场接手时还在演，一直画到本地 `dur_本场 + dur_转场/2`；本场从本地 `−dur_转场/2` 起就被画出来，所以开场的头几帧是在被揭开的过程中演的。
- `cues()` 用同一个时钟：`add(局部帧, …)`，可以是负数。
- 运动模糊会让 `f` 带小数（在半帧里多次采样）。按帧取下标的地方记得夹住范围。
- `env.gf` 是全局帧号，画面上要显示"现在是第几帧"时用它。

`draw` 收到的 `env`：`{ W, H, f, t, gf, fx, clip }`——画幅宽高、本地帧号、本地秒数、全局帧号、本帧的后期参数（只读）、本场在时间轴上的记录 `{ id, name, en, start, end, dur }`。

布局从 `env.W` / `env.H` 推（常用 `U = Math.min(W, H)` 作字号单位），同一场戏就适配任何画幅。

## 时间与缓动

| 用途 | 写法 |
| --- | --- |
| 线性进度（0..1，区间外钳住） | `p(f, start, dur)` |
| 缓动进度，区间外**精确**为 0 或 1 | `e(f, start, dur, ease)` |
| 两个值之间的缓动 | `tw(f, start, dur, ease, a, b)` |
| `[a, b)` 内为 1，两端各淡入淡出 `fade` 帧 | `gate(f, a, b, fade)` |
| 确定性随机 | `hash(n)`；`mulberry32(seed)` 生成器 |
| 噪声 | `noise1/2/3`、`fbm2/3`、`curl2`（无散度漂移） |
| 像人一样不均匀的时间点 | `rhythm(n, seed, start, mean, jitter)` |

入场和出场一律走 `e()`：`ease(p(…))` 在起点会留下 `5e-17` 这样的浮点残差，让"还没出场"的元素以极小的尺寸或透明度漏进画面。

缓动库 `E`：`out`（outExpo，默认入场：先快后慢地落定）、`in`（inExpo，默认出场）、`io`（镜头与揭示）、`outQuint` / `inQuint` / `ioQuint`、`outBackS` / `outBackM`（回弹）、`softOut`、`softIo`、`snappy`（界面）、`silk`（长镜头）。另有全部标准曲线、`steps(n)`（离散跳变）、`bezier(x1, y1, x2, y2)`、`springStep` / `makeSpring` / `springEase`。

`inExpo` 九成的时间只走一成的路程。需要看得清的收拢动作换 `inQuart`，或者更早起步，并在动作完成后留一拍停留。

## 文字

| 函数 | 做什么 |
| --- | --- |
| `txt(ctx, str, x, y, o)` | 画一行。`o`：`font` `color` `align` `baseline` `alpha` `ls`（字距）`stroke` `shadow` `maxW`（超宽时横向压到这个宽度）。返回宽度 |
| `charReveal(ctx, str, x, y, o)` | 逐字入场。`font` 可以是函数 `(i, k) => 字体串`，用 `k` 驱动可变字体轴。`o`：`f` `start` `dur` `stagger` `ease` `dy` `dx` `scale` `spread`（由大到小的额外字距）`alpha` `fadeIn` `origin` `align` |
| `lineMask(ctx, str, x, y, k, o)` | 在自身的墨迹框内从下往上升起。`k` 是已缓动的进度 |
| `wipeMask(ctx, str, x, y, k, o)` | 在墨迹框内横向擦出，`from`: `'left'` `'right'` `'center'` |
| `width` `ink` `metrics` | 宽度、墨迹范围、字高（cap / x / 中文字框） |
| `wrap(ctx, str, font, maxW)` | 按字符换行（中文没有空格），拉丁单词不拆 |
| `textPoints(str, font, { step })` | 把字的墨迹采样成点云 `{ pts, n, w, h }`，中心在原点 |
| `fmtInt` `fmtFixed` | 千分位、定点 |

透明度走助手或 `ga(alpha)`：它们乘上了 `pushAlpha` / `popAlpha` 的组透明度栈，整组淡出时每个元素都跟着走。原生绘制紧挨着写 `ctx.globalAlpha = ga(k)`——`txt()` 返回时会把 `globalAlpha` 复位成 1。

## 字体

`F` 生成 Canvas 字体串，字重会被取整并钳制在合法范围——越界的字重会让整条字体串失效，浏览器随即悄悄沿用上一个字体，测量和绘制从此对不上。

| 调用 | 字族 | 默认字重 |
| --- | --- | --- |
| `F.zh(size, w)` | Noto Sans SC（可变字重 100–900） | 400 |
| `F.en(size, w)` · `F.enIt` | Archivo（可变字重） | 700 |
| `F.enX(size, wdth, w)` | Archivo Black，字宽轴 62–125 | 900 |
| `F.mono(size, w)` · `F.monoIt` | JetBrains Mono | 400 |
| `F.serifIt(size)` | Instrument Serif Italic | — |
| `F.enZh` · `F.monoZh` | 西文在前、中文回退在后 | — |

Canvas 的 `fontStretch` 够不到字宽轴，所以 `enX` 的每个整数宽度各注册成了一个字族（`fonts.js` 的 `WIDTH_INSTANCES`）。

换一款字体：把开源字体放进 `fonts/dl/`，在 `FONT_FILES` 加一行，照着写一个 `F` 助手。运行时才拼出来的字符用环境变量 `FILM_EXTRA_CHARS` 补进子集。

## 画布、颜色、图标

- `cam(ctx, W, H, { x, y, zoom, rot, sx, sy })`：镜头。放在 `ctx.save()` 和 `restore()` 之间，之后画的内容都在以画面中心为原点的世界里。
- `make(w, h)` 离屏画布；`rr` `fillRR` `strokeRR` 圆角矩形；`circle` `fillCircle` `strokeCircle`；`line` `poly` `polyPartial`（画到路径的前 `k` 段）；`dashDraw`；`lin` `rad` 渐变；`drawQuad` 把一张位图贴到任意四边形上（伪 3D）。
- `C` 调色板（`ink` `bone` `paper` `red` 强调色，以及 `mist` `dim` 等次级文字色）；`rgba(hex, a)`、`mix(h1, h2, t)`、`ramp(h1, h2, n)`。
- `icon(ctx, name, x, y, size, color, { lw, k, alpha })`：线性图标，`k` 是描画进度。名字见 `core/icons.js` 的 `ICONS`。
- `tokenize` `typedCode` `SYNTAX`：屏幕上展示代码用的小型语法高亮。

## 后期

场景的 `fx(f, fx)` 改这一帧的后期参数，从 `BASE_FX()` 的默认值出发：

| 参数 | 默认 | 作用 |
| --- | --- | --- |
| `bloom` `threshold` `knee` | 0.5 · 0.72 · 0.35 | 线性光辉光 |
| `ca` | 0 | 色差 |
| `zoom` `dirX` `dirY` `n` | 0 · 0 · 0 · 1 | 径向模糊、方向模糊；`n` 是采样数（≤ 32），有模糊时才调高 |
| `flash` | `[0, 0, 0]` | 叠加的闪光色 |
| `glitch` | 0 | 故障位移 |
| `grain` | 0.028 | 30 Hz 胶片颗粒，暗部最明显，同时抖动掉色带 |
| `vig` | 0.26 | 暗角 |
| `sat` `contrast` `exposure` `lift` `hue` `fade` | 1 · 1.06 · 1 · 0 · 0 · 1 | 调色 |

浅色主题的经验值（原片的纸色场景）：`threshold 0.98, bloom 0.22, vig 0.2, contrast 1.03, grain 0.024`。

转场窗口内，两场各自的 `fx` 按进度插值，所以从深色场切进浅色场时，浅色场不会被前一场的辉光设置处理。

径向和变焦模糊会把贴着画面上下边缘的水平元素拖成一条"地板线"。模糊只放在动作的那几帧，或者让强水平元素离开边缘。

## 运动模糊

`mb: (f) => n`：这一帧按 180° 快门采样 `n` 次叠加。只在快速运动的区间返回 4–6，其余返回 1。转场自带采样数。

## 转场

`timeline.js` 的 `CUTS` 以**出场场的序号**为键。`dur` 以帧计、以切点为中心。

| 类型 | 专用选项 | 说明 |
| --- | --- | --- |
| `flash` | `gain`（默认 2.4）`color` `pow` `silent` | 闪白或闪色；默认自带一声冲击，`silent: true` 关掉 |
| `dip` | — | 压黑 |
| `push` | `dir` `[dx, dy]` `ease` `blur` `aberration` `pinch` | 推镜，带方向模糊 |
| `wipe` | `angle` `ease` `pad` `bar` `barW` | 划像，边界带一条亮线 |
| `iris` | `from [x, y]` `r0` `rim` `rimW` `ease` | 光圈，从画面上的某个元素展开 |
| `rect` | `from [x, y, w, h]` `r0` `ease` | 矩形展开 |
| `zoom` | `amount` `blur` | 冲镜 |
| `glitch` | `amount` | 故障切换 |
| `slice` | `rows` `stagger` `rowDur` `alternate` `ease` | 横向切片交错飞走 |
| `lines` | `bands` | 横带交错推入 |
| `fn` | `run(ctx, a, b, q, fx, o)` | 自己写：`a` `b` 是两场的位图，`q` 为 0..1 |

任何转场都可以带 `bg`（底色）、`fx(fx, f)`（随进度改后期参数）、`samples`（运动模糊采样数）。

## 声音提示

`cues(add)` 里 `add(本地帧, 类型, 参数)`。带 `dur` 的类型里 `dur` 以帧计。

| 类型 | 声音 | 参数 |
| --- | --- | --- |
| `key` | 键盘按键 | `soft` |
| `enter` | 回车：较重的点击加一声低音 | — |
| `tick` | 短促高音；`hard` 时是硬点击 | `note` `hard` `soft` |
| `blip` | 柔和的提示音 | `note` `soft` |
| `pop` | 带滑音的弹出音 | `note` `vel` |
| `note` | 一个音：钟琴或拨弦 | `note`（MIDI 音高）`inst`: `'bell'` `'pluck'` `vel` |
| `success` | 钟琴琶音加一声闪光；`small` 时只有两声 | `small` |
| `impact` | 低频冲击 | `power`: 0.5 或 1 |
| `crash` | 镲片 | — |
| `riser` | 上升的噪声 | `dur` `power` |
| `whoosh` | 呼啸，`dir` 决定声像 | `dur` `dir` `soft` |
| `swell` | 渐强 | `dur` |
| `suck` | 抽吸 | `dur` |
| `gather` | 粒子汇聚 | `dur` |
| `shine` | 高频的闪光 | `dur` `soft` |
| `downlift` | 下坠 | `dur` |
| `dissolve` | 溶解 | `dur` |
| `stab` | 锯齿和弦的一击，`i` 选和弦 | `i` `soft` |
| `wave` | 一次波浪般的起伏 | — |
| `error` | 错误蜂鸣 | — |
| `scan` | 扫描音加等间隔的哔声 | `dur` |
| `lock` | 锁定的咔哒 | — |
| `typing` | 一串按键声铺满 `dur` | `dur` |
| `stamp` | 盖章的闷响 | `soft` |
| `snap` | 响指 | `note` |
| `click` | 界面点击（两声） | — |
| `counter` | 快速计数的滴滴声铺满 `dur` | `dur` |
| `scrub` | 拖动时间轴的刮擦声加随机哔声 | `dur` |
| `drag` | 拖拽 | `dur` |
| `chime` | 钟琴和弦 | — |
| `cut` | 无声 | — |

转场会自动加提示：每个切点一个 `cut`；`push` / `zoom` / `lines` / `wipe` 在窗口打开时一声 `whoosh`，`iris` 一声 `swell`，`flash` 在切点一声 `impact`。所以白闪转场接的场面里不用再自己加冲击。

每场在 `edl.js` 里用 `mix` 选一档伴奏（`tools/synth/arrange.js` 的 `LEVELS`）：`intro` 只有铺底 · `hit` 鼓组进入 · `full` 主题 · `light` 抽掉底鼓 · `build` 军鼓推进 · `stomp` 只有底鼓和踩镲 · `calm` 慢段 · `outro` 收尾。带覆盖的写法：`mix: ['full', { arp: 0.5, hat: 0 }]`，可覆盖的开关有 `drums` `bass` `arp` `pad` `hat` `shaker` `rim` `roll` `recap` `calmBass` `outro`，以及铺底亮度 `bright`。

音效总线按峰值归一化：最响的那一个提示决定了其余提示的电平。增删冲击音之后重读逐场响度表。

和弦进行和鼓型是固定的一套（D 小调，120 BPM 时一拍半秒）：档位和覆盖只决定开哪些声部、各有多响。要换曲风，改 `tools/synth/score.js` 里的编曲和 `arrange.js` 里的和弦表。

## 素材

`assets/manifest.json` 登记两类素材，路径相对 `assets/`：

```json
{
  "images": { "logo": "logo.svg", "photo": "photo.png" },
  "sequences": { "demo": "demo/" }
}
```

- `image('logo')` → 已加载的图片，直接 `drawImage`。
- `sequence('demo')` → `{ frames, fps, width, height, at(秒, loop = true) }`。片段保留自己的帧率，`at(t)` 负责换算；`loop` 为 `false` 时停在末帧。
- `node tools/import.mjs <视频> [--name x] [--height 1080] [--png] [--audio] [--from 秒] [--to 秒]` 把外部视频转成帧序列并自动登记。渲染器按需计算任意一帧，所以视频是当图片序列用的，`<video>` 元素在无头浏览器里既不能逐帧精确 seek，也不能稳定截图。`--height` 封顶高度（默认等于画面高度，不放大）。
- 外部音轨写在 `edl.js` 的 `FILM.stems`：`['audio/voice.wav']` 或 `[{ file, gainDb: 0, start: 秒 }]`，与代码合成的配乐一起过限幅器。

## 片子自己的数据

要在画面上陈述这支片子本身的事，用构建时量出来的数（`film/src/_data.js`）：

- `STATS`：`frames` `seconds` `fps` `scenes` `linesFilm` `linesTools` `linesTotal` `files`。
- `RENDER`：`node tools/render.mjs --record` 之后才有——一次完整渲染的 `seconds` `workers` `frames` `fps`。
- `SOURCE`：真实的源码摘录。在 `film/src/excerpts.json` 里按名字声明，`npm run build` 抽取：

```json
[
  { "name": "renderFrame", "file": "film/src/film.js" },
  { "name": "orbit", "file": "film/src/scenes/title.js", "section": ["// orbit dial", "// one accent"], "lines": true }
]
```

## 量，而不是猜

- 单帧计时：`node tools/profile.mjs <帧> <帧> …`，给出首次和热身后的毫秒数。
- 某帧某区域的像素统计（均值、标准差、最小最大）：`node tools/lib/png.mjs <png> x0 y0 x1 y1 [x0 y0 x1 y1 …]`。核对黑位、判断色带时用。
