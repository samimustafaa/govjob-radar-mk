import {
  dedupeCandidates,
  feedCandidates,
  guessFormat,
  isPdfUrl,
  parseFeed,
  parseHtmlPage,
  parseJsonFeed,
  parseSitemap,
  type Candidate,
} from './adapters'
import { buildJob } from './extract'
import { employmentScore, normalize } from './keywords'
import { extractPdfText } from './pdf'
import { MUNICIPALITY_NAMES } from './sources'
import type { Job, Source, SourceState, SourceStatus } from './types'

export type ScanOutcome = {
  status: SourceStatus
  cors: 'unknown' | 'allowed' | 'blocked'
  message?: string
  jobs: Job[]
  found: number
  ms: number
  checkedUrl: string
  addedPdfs: number
}

const municipalities = MUNICIPALITY_NAMES.map(([mk, sq, domain]) => ({ mk, sq, domain }))

export function hashJob(sourceId: string, url: string, title: string): string {
  const input = `${sourceId}|${url.replace(/[?#].*$/, '')}|${normalize(title).slice(0, 120)}`
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `job-${(hash >>> 0).toString(36)}`
}

async function fetchText(url: string, timeoutMs = 15_000): Promise<{ ok: true; body: string; contentType: string; finalUrl: string } | { ok: false; error: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { Accept: 'text/html,application/xhtml+xml,application/xml,application/rss+xml,application/json;q=0.9,*/*;q=0.8' },
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}` }
    const body = await response.text()
    return {
      ok: true,
      body: body.slice(0, 900_000),
      contentType: response.headers.get('content-type') ?? '',
      finalUrl: response.url || url,
    }
  } catch (error) {
    const message = error instanceof Error ? (error.name === 'AbortError' ? 'Request timed out.' : error.message) : 'Request failed.'
    return { ok: false, error: message }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * A failed CORS fetch gives no details in the browser. A `no-cors` request
 * still tells us whether the network reached the site: opaque success means
 * the server answered but did not allow CORS. Never used to read content.
 */
async function probeReachability(url: string): Promise<'cors-blocked' | 'unreachable'> {
  try {
    await fetch(url, { mode: 'no-cors', credentials: 'omit', cache: 'no-store' })
    return 'cors-blocked'
  } catch {
    return 'unreachable'
  }
}

function candidatesFromBody(source: Source, body: string, contentType: string, url: string): { candidates: Candidate[]; feeds: { url: string; type: string }[] } {
  const format = guessFormat(url, contentType, body)
  if (source.adapter === 'rss') return { candidates: parseFeed(body, url), feeds: [] }
  if (source.adapter === 'sitemap') return { candidates: parseSitemap(body, url), feeds: [] }
  if (source.adapter === 'json') return { candidates: parseJsonFeed(body, url), feeds: [] }
  if (source.adapter === 'html' || source.adapter === 'pdf') return parseHtmlPage(body, url, source)
  if (format === 'json') return { candidates: parseJsonFeed(body, url), feeds: [] }
  if (format === 'xml') return { candidates: feedCandidates(body, url), feeds: [] }
  return parseHtmlPage(body, url, source)
}

export async function scanSource(source: Source, options: { maxJobs?: number; maxPdfs?: number } = {}): Promise<ScanOutcome> {
  const started = performance.now()
  const base = source.jobsUrl || source.url
  const empty = (status: SourceStatus, message?: string, cors: 'unknown' | 'allowed' | 'blocked' = 'unknown'): ScanOutcome => ({
    status,
    cors,
    message,
    jobs: [],
    found: 0,
    ms: Math.round(performance.now() - started),
    checkedUrl: base,
    addedPdfs: 0,
  })

  if (!base) return empty('manual', 'This source has no verified official domain yet.')
  if (!source.verified) return empty('manual', 'Official domain not verified. Add it in Institutions to monitor this source.')

  const page = await fetchText(base)
  if (!page.ok) {
    const reach = await probeReachability(base)
    if (reach === 'cors-blocked') {
      return empty('cors-blocked', `The browser request was blocked (${page.error}). The site does not allow cross-origin reads. Open it manually.`, 'blocked')
    }
    return empty('error', `Request failed: ${page.error}. The page may be offline or block automated access.`, 'unknown')
  }

  let candidates: Candidate[] = []
  let feeds: { url: string; type: string }[] = []
  if (isPdfUrl(page.finalUrl) || page.contentType.includes('pdf')) {
    const pdf = await extractPdfText(page.finalUrl)
    candidates = [
      {
        title: source.institution,
        url: page.finalUrl,
        context: pdf.ok ? pdf.text : '',
        language: 'unknown',
      },
    ]
  } else {
    const parsed = candidatesFromBody(source, page.body, page.contentType, page.finalUrl)
    candidates = parsed.candidates
    feeds = parsed.feeds
  }

  // No links found but the page advertises a feed: read that feed once.
  if (!candidates.length && feeds.length) {
    const feedBody = await fetchText(feeds[0].url, 12_000)
    if (feedBody.ok) {
      const feedParsed = feedCandidates(feedBody.body, feedBody.finalUrl)
      candidates = feedParsed
    }
  }

  /* Precision first: a feed or a menu can link to ordinary news. Keep only
     entries whose own title or URL speaks about employment, never tender. */
  const relevant = candidates.filter((candidate) => {
    if (isPdfUrl(candidate.url) && employmentScore(candidate.title) === 0) return false
    return employmentScore(`${candidate.title} ${candidate.url}`) > 0
  })

  const unique = dedupeCandidates(relevant).slice(0, options.maxJobs ?? 30)
  let pdfBudget = options.maxPdfs ?? 1
  const jobs: Job[] = []
  for (const candidate of unique) {
    let context = candidate.context
    let pdfUrl: string | undefined
    if (isPdfUrl(candidate.url) && pdfBudget > 0) {
      pdfBudget -= 1
      const pdf = await extractPdfText(candidate.url)
      if (pdf.ok) {
        pdfUrl = candidate.url
        context = `${context}\n${pdf.text}`
      }
    }
    const job = buildJob({
      text: context,
      title: candidate.title,
      url: candidate.url,
      institution: source.institution,
      institutionLabel: source.institution,
      sourceId: source.id,
      sourceLabel: source.label,
      language: candidate.language,
      internalSource: source.note === 'internal' || /intern/i.test(source.jobsUrl ?? ''),
      municipalityMatchers: municipalities,
      pdfUrl,
    })
    job.id = hashJob(source.id, candidate.url, candidate.title)
    jobs.push(job)
  }

  return {
    status: 'active',
    cors: 'allowed',
    message: jobs.length ? undefined : 'Page read, but no employment announcement was found in it.',
    jobs,
    found: jobs.length,
    ms: Math.round(performance.now() - started),
    checkedUrl: page.finalUrl,
    addedPdfs: pdfBudget < (options.maxPdfs ?? 1) ? 1 : 0,
  }
}

/** Heuristic match for corrections and extensions of an existing announcement. */
export function relatedExisting(existing: Job[], incoming: Job): Job | undefined {
  if (incoming.category !== 'correction' && incoming.category !== 'extension') return undefined
  const target = tokens(incoming.title)
  let best: { job: Job; score: number } | null = null
  for (const job of existing) {
    if (job.sourceId !== incoming.sourceId) continue
    if (['correction', 'extension', 'cancelled', 'results'].includes(job.category)) continue
    const other = tokens(job.title)
    if (!target.size || !other.size) continue
    let shared = 0
    for (const token of target) if (other.has(token)) shared++
    const score = shared / Math.max(target.size, other.size)
    if (score >= 0.55 && (!best || score > best.score)) best = { job, score }
  }
  return best?.job
}

function tokens(text: string): Set<string> {
  const stop = new Set(['javni', 'javen', 'oglas', 'oglasot', 'za', 'za', 'vrabotuvanje', 'конкурс', 'оглас', 'за', 'вработување', 'исправка', 'konkurs', 'shpallje', 'për', 'per', 'punësim', 'punesim', 'the', 'for', 'and', 'и'])
  return new Set(
    normalize(text)
      .replace(/[^\p{L}\p{N} ]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !stop.has(t)),
  )
}

export function sameJob(a: Job, b: Job): boolean {
  if (a.id === b.id) return true
  const urlA = a.url.replace(/[?#].*$/, '')
  const urlB = b.url.replace(/[?#].*$/, '')
  return urlA === urlB && a.sourceId === b.sourceId
}

export function isScannable(state: SourceState | undefined, source: Source): boolean {
  if (state?.disabled) return false
  if (!source.verified) return false
  if (!(source.jobsUrl || source.url)) return false
  return true
}
