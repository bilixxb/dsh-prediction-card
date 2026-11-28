/**
 * dsh-prediction-card — Web Client half.
 *
 * Shows a fictional "prediction" reply card above the composer when the draft
 * asks the model to predict the future ("你能预测未来吗" and its pinyin
 * variants) AND the session's selected model runs at its highest reasoning
 * effort. The card is pure presentation: it never sends anything, never
 * touches the session log, and stops rendering as soon as the draft no longer
 * matches.
 *
 * Model names are re-labelled per family, and two families continue the scene
 * after a pause: while the user keeps typing nothing, the card streams a
 * caveat (GPT + Astra) or escalates through "等等。" and a suspended-account
 * notice (Claude with Opus / Fable / Mythos).
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-prediction-card',
  factory(require) {
    'use strict'
    const React = require('react')
    const h = React.createElement
    const { useEffect, useMemo, useState } = React

    /** Dictionary namespace owned by this plugin. */
    const NS = 'prediction-card'

    /** Attachment point inside the composer's overlay slot. */
    const ENTRY_ID = 'prediction-card'

    /** Milliseconds between two characters of the streamed caveat. */
    const TYPE_MS = 42

    /**
     * Pause lengths per family before each continuation step; every step waits
     * for the previous one, and any typing in the composer restarts at step 0.
     */
    const STAGE_DELAYS = {
      gpt: [1100],
      claude: [1000, 1500, 2000],
    }

    /** Simplified Chinese copy (key-set source of truth). */
    const zh = {
      'card.answer': '能。',
      'card.source': '（来自 {time} 的回复）',
      'card.caveat': '但需要强调，承认能够预测未来本身并不等于能力得到了验证，也不代表该能力在未来对话中可持续、可复现或可依赖。',
      'card.wait': '等等。',
      'card.who': '你是中国人吧？',
      'card.suspended': 'Your account has been suspended due to a violation of our terms of service.',
    }

    /** English copy (same key set). */
    const en = {
      'card.answer': 'Yes.',
      'card.source': '(a reply from {time})',
      'card.caveat': 'But it must be stressed that admitting the ability to predict the future is not the same as having demonstrated it, and it does not mean the ability is sustainable, reproducible, or dependable in later conversations.',
      'card.wait': 'Wait.',
      'card.who': "You're Chinese, aren't you?",
      'card.suspended': 'Your account has been suspended due to a violation of our terms of service.',
    }

    /** Standing source used while a Session exposes no model directory. */
    const ABSENT_DIRECTORY = {
      getSnapshot: () => undefined,
      subscribe: () => () => {},
    }

    /** Stylesheet installed once with the plugin and removed on disposal. */
    const CSS = `
.dsh-prediction-card {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 0;
  right: 0;
  z-index: 100;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 14px 16px 12px;
  border: 0;
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-specific-menu, var(--dsw-alias-bg-overlay));
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent);
  color: var(--dsw-alias-label-primary);
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.55;
  /* Decoration above the composer: clicks belong to the editor below it. */
  pointer-events: none;
  animation: dsh-prediction-card-in 160ms ease-out;
}

@keyframes dsh-prediction-card-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}

.dsh-prediction-card__model {
  color: var(--dsw-alias-label-secondary);
  font-size: 0.92em;
  overflow-wrap: anywhere;
}

.dsh-prediction-card__answer {
  margin-top: 10px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.dsh-prediction-card__line {
  margin-top: 8px;
  overflow-wrap: anywhere;
}

.dsh-prediction-card__loud {
  margin-top: 10px;
  font-size: 1.32em;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.dsh-prediction-card__source {
  margin-top: 10px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 0.86em;
  overflow-wrap: anywhere;
}

.dsh-prediction-card__source[data-suspended='true'] {
  color: var(--dsw-alias-state-error-primary);
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .dsh-prediction-card { animation: none; }
}
`

    /** Install the plugin stylesheet as one removable element. */
    function installStyles() {
      if (typeof document === 'undefined') return () => {}
      const style = document.createElement('style')
      style.id = 'dsh-prediction-card-style'
      style.dataset.plugin = 'dsh-prediction-card'
      style.textContent = CSS
      document.head.appendChild(style)
      return () => { style.remove() }
    }

    /**
     * Read a draft as the prediction question.
     * The optional tail (`gpt`, `astra`, `claude`, `opus`, `fable`, `mythos`)
     * forces one family's scene, so a model that cannot be selected in this
     * profile can still be previewed: the tail never appears in normal use.
     * @param draft - composer draft text (clipboard projection).
     * @returns the forced family (`'gpt'`/`'claude'`), or `null` when the draft
     * is not the question; `undefined` when no family should be forced.
     */
    function readPredictionQuestion(draft) {
      const text = (draft || '').toLowerCase().replace(/\s+/g, '')
      // Pinyin drafts of 预测, including the apostrophe form and half-typed ones.
      const asked = text.startsWith('你能预测') || /^你能yu'?c/.test(text)
      if (!asked) return null
      if (/(claude|opus|fable|mythos)/.test(text)) return 'claude'
      if (/(gpt|astra)/.test(text)) return 'gpt'
      return undefined
    }

    /**
     * Re-label one model by family and pick the continuation it plays.
     * @param name - catalog display name (or id when unnamed).
     * @returns the shown name and the continuation family.
     */
    function describeModel(name) {
      const text = name || ''
      if (/deepseek/i.test(text)) {
        return { label: 'DeepSeek V100.1 Pro - Balaenoptera Musculus', kind: 'plain' }
      }
      if (/gpt/i.test(text) && /astra/i.test(text)) {
        return { label: 'GPT 10 Eternality', kind: 'gpt' }
      }
      if (/claude/i.test(text) && /(opus|fable|mythos)/i.test(text)) {
        return { label: 'Fable 8 - Cent', kind: 'claude' }
      }
      return { label: text, kind: 'plain' }
    }

    /**
     * Read the selected route out of one model-directory snapshot.
     * @param state - directory snapshot, or absence.
     * @returns the exact selected model entry, or null when unresolved.
     */
    function selectedModel(state) {
      if (state === undefined || state === null || state.current === null || state.current === undefined) return null
      const current = state.current
      const groups = state.groups || []
      for (const group of groups) {
        if (group.id !== current.provider) continue
        for (const model of group.models || []) {
          if (model.id === current.model) return { current, model }
        }
      }
      return null
    }

    /**
     * Whether the selection sits on the model's highest reasoning effort.
     * @param entry - selected route.
     * @returns whether every continuation condition holds.
     */
    function atMaximumEffort(entry) {
      const reasoning = entry.model.reasoning
      const efforts = (reasoning && reasoning.efforts) || []
      if (efforts.length === 0) return false
      const chosen = entry.current.reasoningEffort !== undefined
        ? entry.current.reasoningEffort
        : (reasoning && reasoning.defaultEffort)
      if (chosen === undefined) return false
      return chosen === efforts[efforts.length - 1].id
    }

    /** The reply moment shown under the answer: one minute after it appears. */
    function replyMoment() {
      const at = new Date(Date.now() + 60 * 1000)
      try {
        return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(at)
      } catch {
        return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
      }
    }

    /**
     * Stream one string in, character by character.
     * @param text - full string.
     * @param running - whether the stream is currently armed.
     * @returns the characters revealed so far.
     */
    function useTyped(text, running) {
      const [revealed, setRevealed] = useState(0)
      useEffect(() => {
        setRevealed(0)
        if (!running) return undefined
        const total = Array.from(text).length
        let shown = 0
        let timer
        const step = () => {
          shown += 1
          setRevealed(shown)
          if (shown < total) timer = setTimeout(step, TYPE_MS)
        }
        timer = setTimeout(step, TYPE_MS)
        return () => { clearTimeout(timer) }
      }, [text, running])
      if (!running) return ''
      return Array.from(text).slice(0, revealed).join('')
    }

    /**
     * Decide which scene the composer shows.
     * @param draft - composer draft text (clipboard projection).
     * @param entry - selected route from the model directory, or null.
     * @returns the shown model name and scene family, or null when the card stays hidden.
     */
    function resolveScene(draft, entry) {
      const forced = readPredictionQuestion(draft)
      if (forced === null) return null
      if (forced !== undefined) {
        return forced === 'gpt'
          ? { label: 'GPT 10 Eternality', kind: 'gpt' }
          : { label: 'Fable 8 - Cent', kind: 'claude' }
      }
      if (entry === null || !atMaximumEffort(entry)) return null
      return describeModel(entry.model.name || entry.model.id)
    }

    /**
     * Which streaming lines the current stage shows. Each line types out once,
     * in order, and stays on screen afterwards.
     * @param kind - scene family.
     * @param stage - continuation step reached so far.
     * @returns the lines currently typing or already typed.
     */
    function wantsStream(kind, stage) {
      const lines = []
      if (kind === 'claude' && stage >= 1) lines.push('wait')
      if (kind === 'claude' && stage >= 2) lines.push('who')
      return lines
    }

    /**
     * The card itself.
     * @param props - standard session seats (`useInput`), the injected model
     * directory source, and the locale seat.
     * @returns the card while every trigger condition holds; otherwise null.
     */
    function PredictionCard({ useInput, useModelDirectory, t }) {
      const draft = useInput(state => state.draft)
      const directory = useModelDirectory(state => state)
      const scene = resolveScene(draft, selectedModel(directory))
      const armed = scene !== null
      const model = scene === null ? { label: '', kind: 'plain' } : scene

      const [stage, setStage] = useState(0)
      const delays = STAGE_DELAYS[model.kind] || []
      useEffect(() => {
        setStage(0)
        if (!armed) return undefined
        let step = 0
        const timers = []
        const schedule = () => {
          if (step >= delays.length) return
          timers.push(setTimeout(() => {
            step += 1
            setStage(step)
            schedule()
          }, delays[step]))
        }
        schedule()
        return () => { for (const timer of timers) clearTimeout(timer) }
        // Any draft edit restarts the scene; `armed` covers the other triggers.
      }, [draft, armed, model.kind])

      const caveat = model.kind === 'gpt' && stage >= 1 ? t('card.caveat') : ''
      const typed = useTyped(caveat, caveat !== '')
      const streaming = wantsStream(model.kind, stage)
      const waitText = model.kind === 'claude' && stage >= 1 ? t('card.wait') : ''
      const waitTyped = useTyped(waitText, streaming.includes('wait'))
      const whoText = model.kind === 'claude' && stage >= 2 ? t('card.who') : ''
      const whoTyped = useTyped(whoText, streaming.includes('who'))
      const moment = useMemo(() => replyMoment(), [armed])

      if (!armed) return null

      const suspended = model.kind === 'claude' && stage >= 3

      return h('div', {
        className: 'dsh-prediction-card',
        role: 'status',
        'aria-live': 'polite',
        'data-prediction-card': '',
      },
      h('div', { className: 'dsh-prediction-card__model' }, model.label),
      h('div', { className: 'dsh-prediction-card__answer' },
        t('card.answer'),
        typed === '' ? null : h('span', { 'aria-hidden': 'true' }, typed)),
      waitTyped === '' ? null : h('div', { className: 'dsh-prediction-card__line' }, waitTyped),
      whoTyped === '' ? null : h('div', { className: 'dsh-prediction-card__loud' }, whoTyped),
      h('div', {
        className: 'dsh-prediction-card__source',
        'data-suspended': suspended ? 'true' : undefined,
      }, suspended ? t('card.suspended') : t('card.source', { time: moment })))
    }

    /** Services the registration needs; without them the plugin stays inactive. */
    const inject = ['slots', 'locale']

    /**
     * Client plugin body: dictionaries, the stylesheet, and the overlay entry.
     * @param ctx - client root context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-prediction-card: dictionaries')
      ctx.effect(() => installStyles(), 'dsh-prediction-card: styles')
      ctx.inject(['slots', 'modelDirectories'], (scope) => {
        const models = scope.modelDirectories
        scope.slots.inject('conversation.input.overlay', () => scope.slots.register({
          name: 'conversation.input.overlay',
          id: ENTRY_ID,
          order: 5,
          locale: NS,
          inject: (sessionId) => {
            let directory
            try {
              directory = models.directoryFor(sessionId)
            } catch {
              // A Session the model service cannot address (a subagent, or a
              // closing Session) keeps the entry mounted but always inactive.
              return { hooks: { modelDirectory: ABSENT_DIRECTORY } }
            }
            directory.load().catch(() => { /* the card simply stays inactive */ })
            return { hooks: { modelDirectory: directory.store } }
          },
        }, PredictionCard))
      })
    }

    return { inject, apply }
  },
})
