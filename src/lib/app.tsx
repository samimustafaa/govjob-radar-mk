import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { buildJob } from './extract'
import { matchSource } from './capture'
import { db } from './db'
import { addDays, closesWithin, deadlineInfo, formatDate, isActive, todayKey } from './deadline'
import { hashJob, isScannable, relatedExisting, scanSource, sameJob } from './engine'
import { useI18n } from './i18n'
import { ensureServiceWorker, notificationsSupported, permissionState, playChime, requestPermission, showNotification, type PermissionState } from './notify'
import { builtinSources, MUNICIPALITY_NAMES, PRIORITY_INTERVALS } from './sources'
import type { Job, NotificationRecord, Priority, SavedJob, ScanRecord, Source, SourceState, SourceStatus } from './types'

export type Prefs = {
  sound: boolean
  reminders: boolean
  theme: 'light' | 'system' | 'dark'
  notificationLang: 'sq' | 'mk' | 'en'
}

const PREFS_KEY = 'govjob:prefs'
const DEFAULT_PREFS: Prefs = { sound: true, reminders: true, theme: 'light', notificationLang: 'sq' }

export type MonitoringStatus = 'idle' | 'running' | 'paused'

export type AppState = {
  ready: boolean
  jobs: Job[]
  sources: Source[]
  states: Record<string, SourceState>
  scans: ScanRecord[]
  notifications: NotificationRecord[]
  saved: string[]
  prefs: Prefs
  monitoring: MonitoringStatus
  scanning: boolean
  current: { done: number; total: number } | null
  permission: PermissionState
  installAvailable: boolean
  nextRun: number | null
  storageError: string | null
  lastScanAt: number | null
}

type AppApi = {
  state: AppState
  start: () => Promise<void>
  pause: () => void
  resume: () => Promise<void>
  scanNow: (sourceIds?: string[]) => Promise<void>
  testSource: (source: Source) => Promise<ScanOutcomeSummary>
  toggleSaved: (jobId: string) => void
  isSaved: (jobId: string) => boolean
  setPrefs: (patch: Partial<Prefs>) => void
  enableNotifications: () => Promise<PermissionState>
  sendTestNotification: () => Promise<void>
  clearNotifications: () => Promise<void>
  saveSource: (source: Source) => Promise<void>
  deleteSource: (id: string) => Promise<void>
  setSourceEnabled: (id: string, enabled: boolean) => Promise<void>
  clearScans: () => Promise<void>
  exportJson: () => Promise<void>
  exportCsv: () => Promise<void>
  importJson: (file: File) => Promise<boolean>
  resetAll: () => Promise<void>
  install: () => Promise<void>
  removeJob: (id: string) => Promise<void>
  capturePage: (input: CapturePageInput) => Promise<CaptureOutcome>
}

export type CapturePageInput = {
  url: string
  text: string
  title?: string
  sourceId?: string
}

export type CaptureOutcome = {
  ok: boolean
  job?: Job
  sourceName?: string
  duplicate?: boolean
  /** 'invalid-url', 'unknown-source' or a storage error message. */
  error?: string
}

export type ScanOutcomeSummary = {
  ok: boolean
  status: SourceStatus
  cors: 'unknown' | 'allowed' | 'blocked'
  message?: string
  found: number
  added: number
}

const AppContext = createContext<AppApi | null>(null)

const municipalities = MUNICIPALITY_NAMES.map(([mk, sq, domain]) => ({ mk, sq, domain }))

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Prefs>
      return { ...DEFAULT_PREFS, ...parsed }
    }
  } catch {
    // blocked storage
  }
  return DEFAULT_PREFS
}

function defaultStates(sources: Source[]): Record<string, SourceState> {
  const out: Record<string, SourceState> = {}
  for (const source of sources) {
    out[source.id] = {
      id: source.id,
      status: source.verified && source.url ? 'idle' : 'manual',
      cors: 'unknown',
      found: 0,
      added: 0,
    }
  }
  return out
}

function initialState(): AppState {
  return {
    ready: false,
    jobs: [],
    sources: [],
    states: {},
    scans: [],
    notifications: [],
    saved: [],
    prefs: loadPrefs(),
    monitoring: 'idle',
    scanning: false,
    current: null,
    permission: notificationsSupported() ? permissionState() : 'unsupported',
    installAvailable: false,
    nextRun: null,
    storageError: null,
    lastScanAt: null,
  }
}

function mergeSources(builtin: Source[], stored: Source[]): Source[] {
  const byId = new Map(builtin.map((s) => [s.id, s]))
  const custom: Source[] = []
  for (const source of stored) {
    if (byId.has(source.id)) {
      const base = byId.get(source.id)!
      byId.set(source.id, {
        ...base,
        // User edits win, but the official identity and priority stay stable.
        url: source.url || base.url,
        jobsUrl: source.jobsUrl || base.jobsUrl,
        domain: source.domain || base.domain,
        adapter: source.adapter,
        verified: source.verified || base.verified,
        institution: source.institution,
        institutionSq: source.institutionSq,
      })
    } else {
      custom.push(source)
    }
  }
  return [...byId.values(), ...custom]
}

function sourcePriorityOrder(a: Source, b: Source): number {
  if (a.priority !== b.priority) return a.priority - b.priority
  if (a.note === 'primary' && b.note !== 'primary') return -1
  if (b.note === 'primary' && a.note !== 'primary') return 1
  return a.institution.localeCompare(b.institution)
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const [state, setState] = useState<AppState>(initialState)
  const stateRef = useRef(state)
  const scanningRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const installEvent = useRef<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null)

  const update = useCallback((fn: (prev: AppState) => AppState) => {
    setState((prev) => {
      const next = fn(prev)
      stateRef.current = next
      return next
    })
  }, [])

  /* ---------- load ---------- */
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [storedSources, storedStates, jobs, scans, notifications, saved] = await Promise.all([
          db.sources(),
          db.sourceStates(),
          db.jobs(),
          db.scans(),
          db.notifications(),
          db.saved(),
        ])
        if (cancelled) return
        const defaults = builtinSources()
        const sources = storedSources.length ? mergeSources(defaults, storedSources) : defaults
        if (!storedSources.length) await db.saveSources(sources)
        const states = { ...defaultStates(sources) }
        for (const record of storedStates) if (states[record.id]) states[record.id] = { ...states[record.id], ...record, status: record.status === 'scanning' ? 'idle' : record.status }
        await db.saveSourceStates(Object.entries(states).map(([id, s]) => ({ ...s, id })))
        update((prev) => ({
          ...prev,
          ready: true,
          sources: sources.sort(sourcePriorityOrder),
          states,
          jobs: jobs.sort((a, b) => b.detectedAt - a.detectedAt),
          scans: scans.sort((a, b) => b.at - a.at).slice(0, 400),
          notifications: notifications.sort((a, b) => b.at - a.at).slice(0, 200),
          saved: saved.map((s) => s.jobId),
          lastScanAt: scans.reduce<number | null>((max, s) => (max === null || s.at > max ? s.at : max), null),
        }))
      } catch (error) {
        if (!cancelled) {
          update((prev) => ({
            ...prev,
            ready: true,
            storageError: error instanceof Error ? error.message : 'Local storage is not available.',
          }))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [update])

  /* ---------- install prompt ---------- */
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      installEvent.current = event as unknown as { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
      update((prev) => ({ ...prev, installAvailable: true }))
    }
    const onInstalled = () => update((prev) => ({ ...prev, installAvailable: false }))
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    void ensureServiceWorker()
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [update])

  /* ---------- prefs persistence ---------- */
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs))
    } catch {
      // ignore
    }
  }, [state.prefs])

  useEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const dark =
        state.prefs.theme === 'dark' ||
        (state.prefs.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
      root.classList.toggle('dark', Boolean(dark))
    }
    apply()
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')
    media?.addEventListener('change', apply)
    return () => media?.removeEventListener('change', apply)
  }, [state.prefs.theme])

  /* ---------- notification helper ---------- */
  const pushNotification = useCallback(
    async (record: Omit<NotificationRecord, 'id' | 'at' | 'shown'>): Promise<void> => {
      const entry: NotificationRecord = { ...record, id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), shown: false }
      const result = await showNotification({ title: record.title, body: record.body, url: record.jobId ? `/?job=${record.jobId}` : undefined, tag: record.jobId ?? entry.id })
      entry.shown = result.ok
      if (result.error) entry.error = result.error
      update((prev) => ({ ...prev, notifications: [entry, ...prev.notifications].slice(0, 200) }))
      await db.saveNotification(entry)
      if (stateRef.current.prefs.sound) playChime()
    },
    [update],
  )

  const newJobNotification = useCallback(
    async (job: Job) => {
      if (stateRef.current.permission !== 'granted') return
      const notifLang = stateRef.current.prefs.notificationLang
      const label = {
        sq: { head: 'NJOFtim i ri për punë në sektorin publik', inst: 'Institucioni', pos: 'Pozicioni', loc: 'Vendndodhja', dl: 'Afati i aplikimit' },
        mk: { head: 'Нов оглас за вработување во јавниот сектор', inst: 'Институција', pos: 'Позиција', loc: 'Локација', dl: 'Рок за пријавување' },
        en: { head: 'NEW GOVERNMENT JOB DETECTED', inst: 'Institution', pos: 'Position', loc: 'Location', dl: 'Application deadline' },
      }[notifLang]
      const lines = [
        `${label.inst}: ${job.institution}`,
        `${label.pos}: ${job.title}`,
        `${label.loc}: ${job.municipality ?? t('value.notSpecified')}`,
        `${label.dl}: ${job.deadline ? formatDate(job.deadline, notifLang) : t('deadline.unknown')}`,
      ]
      await pushNotification({ title: `🚨 ${label.head}!`, body: lines.join('\n'), jobId: job.id })
    },
    [pushNotification, t],
  )

  /* ---------- deadline reminders ---------- */
  const reminderRef = useRef<string>('')
  const checkReminders = useCallback(async () => {
    const current = stateRef.current
    if (!current.prefs.reminders || current.permission !== 'granted') return
    const key = todayKey()
    if (reminderRef.current === key) return
    const due = current.jobs.filter(
      (job) => isActive(job) && closesWithin(job, 3) && (current.saved.includes(job.id) || deadlineInfo(job.deadline).days === 0),
    )
    if (!due.length) {
      reminderRef.current = key
      return
    }
    reminderRef.current = key
    await pushNotification({
      title: t('toast.reminder'),
      body: t('toast.reminderBody', { n: due.length }),
      jobId: due[0]?.id,
    })
  }, [pushNotification, t])

  /* ---------- core scan ---------- */
  const persistOutcome = useCallback(
    async (source: Source, outcome: Awaited<ReturnType<typeof scanSource>>) => {
      const current = stateRef.current
      const known = current.jobs
      const newJobs: Job[] = []
      const updates: Job[] = []
      const seenIds = new Set(known.map((j) => j.id))

      for (const candidate of outcome.jobs) {
        if (seenIds.has(candidate.id)) continue
        const duplicate = known.find((job) => sameJob(job, candidate))
        if (duplicate) continue
        const related = relatedExisting(known, candidate)
        if (related) {
          const updated: Job = {
            ...related,
            deadline: candidate.deadline ?? related.deadline,
            updatedAt: Date.now(),
            updateNote:
              candidate.category === 'extension'
                ? `${t('cat.extension')}: ${candidate.title}`
                : `${t('cat.correction')}: ${candidate.title}`,
          }
          updates.push(updated)
          seenIds.add(updated.id)
          continue
        }
        newJobs.push(candidate)
        seenIds.add(candidate.id)
      }

      let nextJobs = current.jobs
      if (updates.length) {
        const byId = new Map(updates.map((j) => [j.id, j]))
        nextJobs = nextJobs.map((job) => byId.get(job.id) ?? job)
        await db.saveJobs(updates)
      }
      if (newJobs.length) {
        nextJobs = [...newJobs, ...nextJobs]
        await db.saveJobs(newJobs)
      }

      const scan: ScanRecord = {
        id: `scan-${Date.now()}-${source.id}`,
        sourceId: source.id,
        sourceName: source.institution,
        at: Date.now(),
        ok: outcome.status === 'active',
        status: outcome.status,
        found: outcome.found,
        added: newJobs.length,
        cors: outcome.cors,
        message: outcome.message,
        ms: outcome.ms,
      }
      await db.saveScan(scan)

      const stateEntry: SourceState = {
        ...(current.states[source.id] ?? { id: source.id, found: 0, added: 0, cors: 'unknown', status: 'idle' }),
        id: source.id,
        status: outcome.status,
        cors: outcome.cors,
        lastChecked: Date.now(),
        lastSuccess: outcome.status === 'active' ? Date.now() : current.states[source.id]?.lastSuccess,
        lastError: outcome.status === 'active' ? undefined : outcome.message,
        found: outcome.found,
        added: newJobs.length,
        checkedUrl: outcome.checkedUrl,
      }
      await db.saveSourceStates([stateEntry])

      update((prev) => {
        const prevJobIds = new Set(prev.jobs.map((j) => j.id))
        const mergedSaved = prev.saved.filter((id) => prevJobIds.has(id) || newJobs.some((j) => j.id === id))
        return {
          ...prev,
          jobs: [...newJobs, ...prev.jobs.map((job) => updates.find((u) => u.id === job.id) ?? job)],
          scans: [scan, ...prev.scans].slice(0, 400),
          states: { ...prev.states, [source.id]: stateEntry },
          lastScanAt: scan.at,
          saved: mergedSaved,
        }
      })

      const notifyJobs = newJobs.filter((job) => ['new-public', 'internal', 'temporary', 'permanent', 'internship'].includes(job.category))
      for (const job of notifyJobs.slice(0, 5)) {
        await newJobNotification(job)
      }
      const notifiedIds = new Set(notifyJobs.map((j) => j.id))
      if (notifiedIds.size) {
        update((prev) => ({
          ...prev,
          jobs: prev.jobs.map((job) => (job.id && notifiedIds.has(job.id) ? { ...job, notified: true } : job)),
        }))
        const marked = stateRef.current.jobs.filter((job) => notifiedIds.has(job.id)).map((job) => ({ ...job, notified: true }))
        await db.saveJobs(marked)
      }
      const totalAdded = newJobs.length
      return totalAdded
    },
    [newJobNotification, t, update],
  )

  const runScan = useCallback(
    async (sourceIds?: string[]): Promise<void> => {
      if (scanningRef.current) return
      const current = stateRef.current
      const targets = current.sources
        .filter((source) => (sourceIds ? sourceIds.includes(source.id) : true))
        .filter((source) => isScannable(current.states[source.id], source))
        .sort(sourcePriorityOrder)
      if (!targets.length) return

      scanningRef.current = true
      abortRef.current = new AbortController()
      update((prev) => ({ ...prev, scanning: true, current: { done: 0, total: targets.length } }))
      let cursor = 0
      let completed = 0
      const worker = async () => {
        while (scanningRef.current) {
          const index = cursor++
          if (index >= targets.length) return
          const source = targets[index]
          update((prev) => ({
            ...prev,
            states: { ...prev.states, [source.id]: { ...(prev.states[source.id] ?? { id: source.id, cors: 'unknown', found: 0, added: 0 }), status: 'scanning' } },
          }))
          let outcome: Awaited<ReturnType<typeof scanSource>>
          try {
            outcome = await scanSource(source, { maxJobs: 30, maxPdfs: source.priority === 1 ? 2 : 1 })
          } catch (error) {
            outcome = {
              status: 'error',
              cors: 'unknown',
              message: error instanceof Error ? error.message : 'Scan failed.',
              jobs: [],
              found: 0,
              ms: 0,
              checkedUrl: source.jobsUrl ?? source.url,
              addedPdfs: 0,
            }
          }
          await persistOutcome(source, outcome)
          completed += 1
          update((prev) => ({ ...prev, current: { done: completed, total: targets.length } }))
          // Small gap between requests: polite, and avoids browser throttling.
          await new Promise((resolve) => setTimeout(resolve, 250))
        }
      }
      try {
        await Promise.all([worker(), worker(), worker()])
      } finally {
        scanningRef.current = false
        abortRef.current = null
        update((prev) => ({ ...prev, scanning: false, current: null }))
      }
      await checkReminders()
    },
    [persistOutcome, update, checkReminders],
  )

  /* ---------- scheduler ---------- */
  useEffect(() => {
    if (state.monitoring !== 'running') {
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = null
      update((prev) => ({ ...prev, nextRun: null }))
      return
    }
    const tick = async () => {
      if (scanningRef.current) return
      const current = stateRef.current
      if (current.monitoring !== 'running') return
      const now = Date.now()
      const due = current.sources.filter((source) => {
        if (!isScannable(current.states[source.id], source)) return false
        const last = current.states[source.id]?.lastChecked ?? 0
        return now - last >= PRIORITY_INTERVALS[source.priority]
      })
      if (due.length) await runScan(due.map((s) => s.id))
      const current2 = stateRef.current
      const upcoming = current2.sources
        .filter((source) => isScannable(current2.states[source.id], source))
        .map((source) => (current2.states[source.id]?.lastChecked ?? 0) + PRIORITY_INTERVALS[source.priority])
        .filter((at) => at > Date.now())
      update((prev) => ({ ...prev, nextRun: upcoming.length ? Math.min(...upcoming) : Date.now() + 30_000 }))
    }
    void tick()
    timerRef.current = window.setInterval(() => void tick(), 15_000)
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [state.monitoring, runScan, update])

  /* ---------- actions ---------- */
  const start = useCallback(async () => {
    const scannable = stateRef.current.sources.filter((s) => isScannable(stateRef.current.states[s.id], s))
    update((prev) => ({ ...prev, monitoring: 'running' }))
    if (!scannable.length) return
    await runScan()
  }, [runScan, update])

  const pause = useCallback(() => {
    scanningRef.current = false
    update((prev) => ({ ...prev, monitoring: 'paused', scanning: false, current: null }))
  }, [update])

  const resume = useCallback(async () => {
    update((prev) => ({ ...prev, monitoring: 'running' }))
    await runScan()
  }, [runScan, update])

  const scanNow = useCallback(
    async (sourceIds?: string[]) => {
      await runScan(sourceIds)
    },
    [runScan],
  )

  const testSource = useCallback(async (source: Source): Promise<ScanOutcomeSummary> => {
    update((prev) => ({
      ...prev,
      states: { ...prev.states, [source.id]: { ...(prev.states[source.id] ?? { id: source.id, found: 0, added: 0 }), status: 'scanning', cors: 'unknown' } },
    }))
    const outcome = await scanSource(source, { maxJobs: 12, maxPdfs: 0 })
    const stateEntry: SourceState = {
      ...(stateRef.current.states[source.id] ?? { id: source.id, found: 0, added: 0 }),
      id: source.id,
      status: outcome.status,
      cors: outcome.cors,
      lastChecked: Date.now(),
      lastError: outcome.status === 'active' ? undefined : outcome.message,
      found: outcome.found,
      checkedUrl: outcome.checkedUrl,
    }
    await db.saveSourceStates([stateEntry])
    update((prev) => ({ ...prev, states: { ...prev.states, [source.id]: stateEntry } }))
    return {
      ok: outcome.status === 'active',
      status: outcome.status,
      cors: outcome.cors,
      message: outcome.message,
      found: outcome.found,
      added: 0,
    }
  }, [update])

  const toggleSaved = useCallback(
    (jobId: string) => {
      const isSaved = stateRef.current.saved.includes(jobId)
      const next = isSaved ? stateRef.current.saved.filter((id) => id !== jobId) : [...stateRef.current.saved, jobId]
      update((prev) => ({ ...prev, saved: next }))
      if (isSaved) void db.deleteSaved(jobId)
      else void db.saveSaved({ jobId, at: Date.now() } satisfies SavedJob)
    },
    [update],
  )

  const setPrefs = useCallback((patch: Partial<Prefs>) => update((prev) => ({ ...prev, prefs: { ...prev.prefs, ...patch } })), [update])

  const enableNotifications = useCallback(async () => {
    const permission = await requestPermission()
    update((prev) => ({ ...prev, permission }))
    if (permission === 'granted') {
      await pushNotification({ title: t('notif.testTitle'), body: t('notif.permissionHint') })
    }
    return permission
  }, [pushNotification, t, update])

  const sendTestNotification = useCallback(async () => {
    const permission = stateRef.current.permission === 'granted' ? 'granted' : await requestPermission()
    update((prev) => ({ ...prev, permission }))
    if (permission !== 'granted') return
    await pushNotification({
      title: t('notif.testTitle'),
      body: `${t('notif.newJob')}!\n\n${t('notif.testBody')}`,
    })
  }, [pushNotification, t, update])

  const clearNotifications = useCallback(async () => {
    update((prev) => ({ ...prev, notifications: [] }))
    await db.clearNotifications()
  }, [update])

  const saveSource = useCallback(
    async (source: Source) => {
      const next = stateRef.current.sources.some((s) => s.id === source.id)
        ? stateRef.current.sources.map((s) => (s.id === source.id ? source : s))
        : [...stateRef.current.sources, source]
      await db.saveSource(source)
      update((prev) => ({
        ...prev,
        sources: next.sort(sourcePriorityOrder),
        states: { ...prev.states, [source.id]: { ...(prev.states[source.id] ?? { id: source.id, cors: 'unknown', found: 0, added: 0 }), status: source.verified && source.url ? 'idle' : 'manual' } },
      }))
    },
    [update],
  )

  const deleteSource = useCallback(
    async (id: string) => {
      await db.deleteSource(id)
      update((prev) => ({ ...prev, sources: prev.sources.filter((s) => s.id !== id) }))
    },
    [update],
  )

  const setSourceEnabled = useCallback(
    async (id: string, enabled: boolean) => {
      const entry: SourceState = {
        ...(stateRef.current.states[id] ?? { id, cors: 'unknown', found: 0, added: 0, status: 'idle' }),
        id,
        disabled: !enabled,
        status: enabled ? 'idle' : 'disabled',
      }
      await db.saveSourceStates([entry])
      update((prev) => ({ ...prev, states: { ...prev.states, [id]: entry } }))
    },
    [update],
  )

  const clearScans = useCallback(async () => {
    update((prev) => ({ ...prev, scans: [] }))
    await db.clearScans()
  }, [update])

  const exportJson = useCallback(async () => {
    const current = stateRef.current
    const payload = {
      app: 'GovJob Radar MK',
      version: 1,
      exportedAt: new Date().toISOString(),
      jobs: current.jobs,
      sources: current.sources,
      states: current.states,
      scans: current.scans,
      notifications: current.notifications,
      saved: current.saved,
      prefs: current.prefs,
    }
    downloadFile(`govjob-radar-${todayKey()}.json`, JSON.stringify(payload, null, 2), 'application/json')
  }, [])

  const exportCsv = useCallback(async () => {
    const current = stateRef.current
    const savedJobs = current.jobs.filter((job) => current.saved.includes(job.id))
    const header = ['Title', 'Institution', 'Category', 'Municipality', 'Deadline', 'Detected', 'Source', 'URL']
    const rows = savedJobs.map((job) => [
      job.title,
      job.institution,
      job.category,
      job.municipality ?? '',
      job.deadline ?? '',
      new Date(job.detectedAt).toISOString(),
      job.sourceName,
      job.url,
    ])
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    downloadFile(`govjob-saved-${todayKey()}.csv`, `\uFEFF${csv}`, 'text/csv;charset=utf-8')
  }, [])

  const importJson = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const text = await file.text()
        const data = JSON.parse(text) as Partial<{
          jobs: Job[]
          sources: Source[]
          saved: string[]
          notifications: NotificationRecord[]
          scans: ScanRecord[]
          prefs: Prefs
        }>
        if (!Array.isArray(data.jobs) && !Array.isArray(data.sources)) return false
        const jobs = (data.jobs ?? []).filter((job) => job?.id && job?.url)
        if (jobs.length) await db.saveJobs(jobs)
        if (Array.isArray(data.sources) && data.sources.length) await db.saveSources(data.sources)
        const saved = (data.saved ?? []).filter((id) => typeof id === 'string')
        for (const id of saved) await db.saveSaved({ jobId: id, at: Date.now() })
        update((prev) => ({
          ...prev,
          jobs: [...jobs, ...prev.jobs.filter((job) => !jobs.some((j) => j.id === job.id))].sort((a, b) => b.detectedAt - a.detectedAt),
          sources: data.sources?.length ? mergeSources(builtinSources(), data.sources).sort(sourcePriorityOrder) : prev.sources,
          saved: [...new Set([...prev.saved, ...saved])],
          prefs: data.prefs ? { ...prev.prefs, ...data.prefs } : prev.prefs,
        }))
        return true
      } catch {
        return false
      }
    },
    [update],
  )

  const resetAll = useCallback(async () => {
    await db.clear()
    try {
      localStorage.removeItem(PREFS_KEY)
    } catch {
      // ignore
    }
    const sources = builtinSources()
    await db.saveSources(sources)
    update((prev) => ({
      ...initialState(),
      ready: true,
      permission: prev.permission,
      monitoring: 'idle',
      sources,
      states: defaultStates(sources),
      prefs: DEFAULT_PREFS,
    }))
  }, [update])

  const install = useCallback(async () => {
    const event = installEvent.current
    if (!event) return
    await event.prompt()
    await event.userChoice
    installEvent.current = null
    update((prev) => ({ ...prev, installAvailable: false }))
  }, [update])

  const removeJob = useCallback(
    async (id: string) => {
      await db.deleteJob(id)
      update((prev) => ({ ...prev, jobs: prev.jobs.filter((job) => job.id !== id), saved: prev.saved.filter((jobId) => jobId !== id) }))
    },
    [update],
  )

  /** Add an advertisement that the user captured with the bookmarklet. */
  const capturePage = useCallback(
    async (input: CapturePageInput): Promise<CaptureOutcome> => {
      let pageUrl: URL
      try {
        pageUrl = new URL(input.url)
      } catch {
        return { ok: false, error: 'invalid-url' }
      }
      if (pageUrl.protocol !== 'http:' && pageUrl.protocol !== 'https:') return { ok: false, error: 'invalid-url' }
      const current = stateRef.current
      const source = matchSource(current.sources, pageUrl.href, input.sourceId)
      if (!source) return { ok: false, error: 'unknown-source' }

      const text = (input.text ?? '').replace(/\u0000/g, '').slice(0, 20_000)
      const heading = (input.title ?? '').trim().slice(0, 300) || pageUrl.hostname
      const job = buildJob({
        text,
        title: heading,
        url: pageUrl.href,
        institution: source.institution,
        institutionLabel: source.institution,
        sourceId: source.id,
        sourceLabel: source.label,
        internalSource: source.note === 'internal' || /intern/i.test(source.jobsUrl ?? ''),
        municipalityMatchers: municipalities,
      })
      job.id = hashJob(source.id, pageUrl.href, job.title)

      const existing = current.jobs.find((known) => sameJob(known, job))
      if (existing) return { ok: true, duplicate: true, job: existing, sourceName: source.institution }

      try {
        await db.saveJob(job)
        const stateEntry: SourceState = {
          ...(current.states[source.id] ?? { id: source.id, status: 'idle', cors: 'unknown', found: 0, added: 0 }),
          id: source.id,
          lastCaptured: Date.now(),
          captured: (current.states[source.id]?.captured ?? 0) + 1,
        }
        await db.saveSourceStates([stateEntry])
        update((prev) => ({ ...prev, jobs: [job, ...prev.jobs], states: { ...prev.states, [source.id]: stateEntry } }))

        if (['new-public', 'internal', 'temporary', 'permanent', 'internship'].includes(job.category)) {
          await newJobNotification(job)
          const notified: Job = { ...job, notified: true }
          await db.saveJob(notified)
          update((prev) => ({ ...prev, jobs: prev.jobs.map((item) => (item.id === job.id ? notified : item)) }))
        }
        return { ok: true, job, sourceName: source.institution }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'capture-failed' }
      }
    },
    [newJobNotification, update],
  )

  const api = useMemo<AppApi>(
    () => ({
      state,
      start,
      pause,
      resume,
      scanNow,
      testSource,
      toggleSaved,
      isSaved: (jobId: string) => state.saved.includes(jobId),
      setPrefs,
      enableNotifications,
      sendTestNotification,
      clearNotifications,
      saveSource,
      deleteSource,
      setSourceEnabled,
      clearScans,
      exportJson,
      exportCsv,
      importJson,
      resetAll,
      install,
      removeJob,
      capturePage,
    }),
    [
      state,
      start,
      pause,
      resume,
      scanNow,
      testSource,
      toggleSaved,
      setPrefs,
      enableNotifications,
      sendTestNotification,
      clearNotifications,
      saveSource,
      deleteSource,
      setSourceEnabled,
      clearScans,
      exportJson,
      exportCsv,
      importJson,
      resetAll,
      install,
      removeJob,
      capturePage,
    ],
  )

  return <AppContext.Provider value={api}>{children}</AppContext.Provider>
}

export function useApp(): AppApi {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp outside AppProvider')
  return ctx
}

/* ---------- selectors ---------- */

export type Stats = {
  active: number
  newToday: number
  newWeek: number
  closingSoon: number
  /** Sources this browser has actually requested at least once. */
  scanned: number
  /** Sources the browser may request (verified domain, enabled). */
  scannable: number
  working: number
  blocked: number
  internal: number
  public: number
}

export function computeStats(state: AppState): Stats {
  const today = todayKey()
  const weekAgo = addDays(today, -7)
  const visible = state.jobs.filter((job) => job.category !== 'results')
  return {
    active: visible.filter((job) => isActive(job)).length,
    newToday: visible.filter((job) => job.detectedDate === today && job.category !== 'correction' && job.category !== 'cancelled').length,
    newWeek: visible.filter((job) => job.detectedDate >= weekAgo && job.category !== 'correction' && job.category !== 'cancelled').length,
    closingSoon: visible.filter((job) => closesWithin(job, 3)).length,
    scanned: state.sources.filter((source) => Boolean(state.states[source.id]?.lastChecked)).length,
    scannable: state.sources.filter((source) => isScannable(state.states[source.id], source)).length,
    working: state.sources.filter((source) => state.states[source.id]?.status === 'active').length,
    blocked: state.sources.filter((source) => state.states[source.id]?.status === 'cors-blocked').length,
    internal: visible.filter((job) => job.internal && isActive(job)).length,
    public: visible.filter((job) => !job.internal && isActive(job) && job.category !== 'results').length,
  }
}

export function priorityCounts(sources: Source[]): Record<Priority, number> {
  const out: Record<Priority, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  for (const source of sources) out[source.priority] += 1
  return out
}

export function storageErrorMessage(state: AppState): string | null {
  return state.storageError
}

/* ---------- helpers ---------- */

function csvCell(value: string): string {
  const text = String(value ?? '')
  return /["\n,;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export type { Job }
export { db }
