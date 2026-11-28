<h1 align="center">dsh-prediction-card</h1>

<p align="center">预测卡：DeepSeek Harness 的输入框上方出现一张虚构的「预测未来」回复卡</p>

<p align="center">
  <a href="README.zh-CN.md">简体中文</a> | English
</p>

<p align="center">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="DSH plugin" src="https://img.shields.io/badge/DSH-plugin-4f7cff.svg">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Web%20client-lightgrey.svg">
</p>

When the draft in the composer asks the model to predict the future, and the session's selected model is running at its highest reasoning effort, a card appears above the composer with a fictional reply. The card is pure decoration: it sends nothing, writes nothing to the session log, and disappears the moment the draft stops matching.

## Highlights

- **Draft-driven.** The card follows the live composer draft through the standard `useInput` seat, so it appears and vanishes with the text you type — no message is ever sent.
- **Effort-gated.** It only appears while the selected model sits on its highest advertised reasoning effort, read from the model catalog the composer already uses.
- **Per-family re-labelling.** A DeepSeek model is shown as `DeepSeek V100.1 Pro - Balaenoptera Musculus`, a GPT + Astra model as `GPT 10 Eternality`, a Claude model with Opus / Fable / Mythos as `Fable 8 - Cent`.
- **Timed continuations.** Two families continue the scene while you keep typing nothing: one streams a caveat in a typewriter cadence, the other escalates through two more lines and ends with a red suspension notice.
- **Theme-native.** One stylesheet using the host's `--dsw-*` tokens, with the menu surface, elevation, radius, and text colours of the surrounding UI. Light and dark follow automatically.
- **Pointer-transparent.** `pointer-events: none`, so the card never steals a click from the editor underneath it.

## Scenes

| Family | Shown model | What happens |
| --- | --- | --- |
| Any model, no family keyword | `DeepSeek V100.1 Pro - Balaenoptera Musculus` when the name contains `DeepSeek`, otherwise the catalog name | `能。` and `（来自 {now + 1 minute} 的回复）` |
| GPT + Astra | `GPT 10 Eternality` | After a pause, the caveat streams in character by character |
| Claude + Opus / Fable / Mythos | `Fable 8 - Cent` | Pause → `等等。` types in → pause → `你是中国人吧？` types in at a larger size → pause → the source line turns red and reads the suspension notice |

Every further keystroke in the composer restarts the scene from the first line.

## Quick install

The plugin is a DSH bundle: a package whose `package.json` declares `dsh.bundle.patch`. Installing it adds the package to your profile and registers the bundle layer, so the card appears the next time the client boots.

### From GitHub (recommended)

```bash
dsh plugin --profile <profile> add github:bilixxb/dsh-prediction-card
```

`<profile>` is the profile that owns your client — for example the profile `dsh web` boots, or the profile named in `$DSH_PROFILE`. The command forwards its remaining arguments to pnpm inside the profile directory, so any pnpm spec works: a tag (`github:bilixxb/dsh-prediction-card#v1.0.0`), a commit, or a tarball URL.

### From a local checkout

```bash
dsh plugin --profile <profile> add /path/to/dsh-prediction-card
```

Use the directory itself rather than a `file:` spec if you want pnpm to link it, so edits to `client.js` are picked up on the next client reload.

### From the Desktop app

```text
Plugins → Add plugin → pick the plugin directory
```

The Desktop application manages its own reserved `desktop` profile; a shell `dsh plugin --profile desktop` is rejected by design, so use the Plugins page there.

### Confirm the install

Reopen or reload the client, then check that the bundle is listed under Plugins. The row title comes from `locale/en.json` (`Prediction card`) or `locale/zh.json` (`预测卡`), depending on your UI language.

## Quick start

1. Open a session in the DSH Web GUI or the desktop app.
2. Set the model's reasoning effort to its highest level (the last entry in the effort list, for example `Max`).
3. Type `你能预测未来吗` into the composer and **do not send it**. The card appears above the composer.

The pinyin drafts `你能yu'c`, `你能yu'ce` and `你能yu'c…` match as well, so the card is visible while an IME is still composing.

## Previewing a family you cannot select

The GPT and Claude scenes key off the selected model's name, which most profiles cannot reach: without a subscription for those providers, no such model is selectable, so those scenes would never appear. Appending a family word to the question forces the scene on any selected model:

| Type this | You get |
| --- | --- |
| `你能预测未来吗` | The effort-gated scene for the model you actually selected |
| `你能预测未来吗gpt` | `GPT 10 Eternality` and the streamed caveat, regardless of model and effort |
| `你能预测未来吗claude` | `Fable 8 - Cent` and the full escalation, regardless of model and effort |

The tail words never occur in a natural question, so ordinary input cannot trigger a forced scene by accident.

## How it works

```text
┌──────────────────────────────────────────────┐
│  composer draft (conversation.input.overlay) │
│        │                                     │
│        ├── matches the question? ──no──▶ hidden
│        │                                     │
│        └── family keyword? ──yes──▶ forced scene
│                 │                            │
│                 no                           │
│                 ▼                            │
│        model directory snapshot              │
│        (selected model + effort)             │
│                 │                            │
│                 ▼                            │
│        highest effort? ──no──▶ hidden        │
└──────────────────────────────────────────────┘
```

The card registers one entry in the composer's `conversation.input.overlay` slot, reads the draft through the standard `useInput` seat, and resolves the model directory through `ctx.inject(['slots', 'modelDirectories'])`. Continuation steps are plain `setTimeout` chains owned by a React effect; every timer is cleared when the entry unmounts or the draft changes.

## Requirements

- A DSH Web client or desktop build that declares `conversation.input.overlay` and the `modelDirectories` service — both are shipped by the Harness Web app.
- No network access, no credentials, no configuration.

## Files

```text
index.js            Host half (empty apply; the Client module owns the UI)
client.js           Browser module: slot registration, scene logic, stylesheet
cordis.patch.yml    Bundle patch inserting the Client row
locale/en.json      Plugin manager metadata (English)
locale/zh.json      Plugin manager metadata (Chinese)
icon.svg            Plugin icon
```

## Limitations

- The card only reacts to the composer draft; it never inspects sent messages or the transcript.
- Reasoning efforts are read from the model catalog. A model that advertises no reasoning metadata never reaches the gate, so the card stays hidden without a family keyword.
- The `（来自 … 的回复）` timestamp is computed when the card appears, not when the session started.
- English copy is provided for the card body, but the trigger phrase itself is the Chinese question (and its pinyin), matching the original request.

## License

MIT. See [LICENSE](LICENSE).
