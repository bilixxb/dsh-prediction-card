<h1 align="center">dsh-prediction-card</h1>

<p align="center">预测卡：在 DeepSeek Harness 输入框上方显示一条虚构的「预测未来」回复</p>

<p align="center">
  <a href="README.md">English</a> | 简体中文
</p>

<p align="center">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="DSH plugin" src="https://img.shields.io/badge/DSH-plugin-4f7cff.svg">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Web%20client-lightgrey.svg">
</p>

当输入框里的草稿在问模型「你能预测未来吗」，且当前会话选中的模型正处于最高推理等级时，输入框上方会出现一张虚构的回复卡。它是纯装饰：不发消息、不写会话日志，草稿一旦不再匹配就立刻消失。

## 亮点

- **跟着草稿走。** 通过标准 `useInput` 座位读取实时草稿，随你打的字出现和消失，任何时候都不会真的发送。
- **受推理等级约束。** 只有选中模型停在它目录里公布的最高推理档位时才出现，数据直接来自输入框本来就在用的模型目录。
- **按模型家族改名。** DeepSeek 模型显示为 `DeepSeek V100.1 Pro - Balaenoptera Musculus`；名字同时带 GPT 和 Astra 的显示为 `GPT 10 Eternality`；Claude 且带 Opus / Fable / Mythos 的显示为 `Fable 8 - Cent`。
- **定时续写。** 你继续不输入时，两个家族会往下演：一个用打字机节奏流出那段免责声明，另一个再追加两行并以红色封号提示收尾。
- **贴合主题。** 一份使用宿主 `--dsw-*` token 的样式表，菜单表面、投影、圆角与文字色都与周边界面一致，深浅色自动跟随。
- **不吃点击。** `pointer-events: none`，卡片永远不会抢走下方编辑器的点击。

## 各条分支

| 家族 | 显示的模型名 | 表现 |
| --- | --- | --- |
| 任意模型，无家族关键词 | 名字含 `DeepSeek` 时为 `DeepSeek V100.1 Pro - Balaenoptera Musculus`，否则为目录原名 | `能。` 与 `（来自 {当前时间 + 1 分钟} 的回复）` |
| GPT + Astra | `GPT 10 Eternality` | 停顿后，那段「但需要强调……」逐字流出 |
| Claude + Opus / Fable / Mythos | `Fable 8 - Cent` | 停顿 → `等等。` 逐字打出 → 停顿 → `你是中国人吧？` 以更大字号逐字打出 → 停顿 → 来源行变红字封号提示 |

出现后续行之后，只要你在输入框里再敲一个字，整段场景就从头开始。

## 快速安装

本插件是一个 DSH bundle：`package.json` 里声明了 `dsh.bundle.patch`。安装会把包写进你的 profile，并把它注册为 bundle 层，下次客户端启动时卡片就会生效。

### 从 GitHub 安装（推荐）

```bash
dsh plugin --profile <profile> add github:bilixxb/dsh-prediction-card
```

`<profile>` 填拥有你客户端的那份 profile——比如 `dsh web` 启动用的那份，或者 `$DSH_PROFILE` 里的名字。该命令把剩余参数原样转给 profile 目录里的 pnpm，所以任何 pnpm spec 都能用：标签（`github:bilixxb/dsh-prediction-card#v1.0.0`）、某个 commit，或者 tarball 地址。

### 从本地目录安装

```bash
dsh plugin --profile <profile> add /path/to/dsh-prediction-card
```

想让 pnpm 建立链接、从而改完 `client.js` 下次刷新就生效，就直接给目录路径，不要用 `file:` 前缀。

### 在桌面端安装

```text
插件 → 添加插件 → 选择插件目录
```

桌面版自己管理保留的 `desktop` profile，命令行执行 `dsh plugin --profile desktop` 会被明确拒绝，所以在桌面端请走插件页。

### 确认安装成功

重新打开或刷新客户端，确认插件页里列出了这个 bundle。行标题取 `locale/en.json` 的 `Prediction card` 或 `locale/zh.json` 的「预测卡」，取决于界面语言。

## 快速开始

1. 在 DSH Web 界面或桌面端打开一个会话。
2. 把模型的推理等级调到最高一档（推理等级列表的最后一项，例如 `Max`）。
3. 在输入框里打出 `你能预测未来吗`，**不要发送**。卡片就会出现在输入框上方。

拼音草稿 `你能yu'c`、`你能yu'ce` 等半成品同样匹配，所以输入法还在组词时卡片就能出现。

## 预览你选不到的分支

GPT 与 Claude 两条分支按选中模型的名字判断，而这在多数配置里够不着：没有对应订阅就选不到这类模型，这两段场景永远看不到。在问题后面补一个家族词，就能用任意已选模型预览：

| 输入 | 结果 |
| --- | --- |
| `你能预测未来吗` | 走你实际选中模型的等级门控分支 |
| `你能预测未来吗gpt` | 显示 `GPT 10 Eternality` 并流出免责声明，与模型和推理等级无关 |
| `你能预测未来吗claude` | 显示 `Fable 8 - Cent` 并演完整段升级流程，与模型和推理等级无关 |

这两个尾巴词不会出现在正常的问句里，所以日常输入不会误触发强制分支。

## 实现方式

```text
┌──────────────────────────────────────────────┐
│  输入框草稿（conversation.input.overlay）     │
│        │                                     │
│        ├── 是否在问预测？ ──否──▶ 隐藏        │
│        │                                     │
│        └── 是否带家族词？ ──是──▶ 强制该分支  │
│                 │                            │
│                 否                           │
│                 ▼                            │
│        模型目录快照（选中模型 + 推理等级）    │
│                 │                            │
│                 ▼                            │
│        是否最高档？ ──否──▶ 隐藏              │
└──────────────────────────────────────────────┘
```

卡片在输入框的 `conversation.input.overlay` 槽里注册一个条目，通过标准 `useInput` 座位读草稿，通过 `ctx.inject(['slots', 'modelDirectories'])` 取会话的模型目录。续写步骤是一条由 React effect 托管的 `setTimeout` 链，条目卸载或草稿变化时所有定时器都会被清掉。

## 环境要求

- 声明了 `conversation.input.overlay` 槽与 `modelDirectories` 服务的 DSH Web 客户端或桌面版——两者都由 Harness Web 应用自带。
- 不需要联网、不需要凭据、没有任何配置项。

## 文件

```text
index.js            Host 半边（空的 apply，界面全在 Client 模块里）
client.js           浏览器模块：槽注册、场景判定、样式表
cordis.patch.yml    bundle 补丁，插入 Client 行
locale/en.json      插件管理页元信息（英文）
locale/zh.json      插件管理页元信息（中文）
icon.svg            插件图标
```

## 已知限制

- 卡片只对输入框草稿有反应，不会去读已发送的消息或对话记录。
- 推理等级取自模型目录。模型若没有公布推理元数据就永远过不了门控，不带家族词时卡片保持隐藏。
- `（来自 … 的回复）` 里的时间是卡片出现那一刻计算的，不是会话开始时间。
- 卡片正文提供了英文文案，但触发词本身是中文问句（及其拼音），与原始需求一致。

## 许可证

MIT，见 [LICENSE](LICENSE)。
