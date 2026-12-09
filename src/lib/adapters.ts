import { cleanTitle } from './extract'
import { detectLanguage, employmentScore, isEmploymentText, normalize } from './keywords'
import type { DetectedLanguage, Source } from './types'

/*
  Website adapters. Each source can use a different structure: RSS/Atom,
  JSON, XML sitemap, or plain HTML. Nothing here assumes one layout, and
  nothing invents entries: every candidate comes from a real link or feed
  item with a real URL.
*/

export type Candidate = {
  title: string
  url: string
  context: string
  publishedAt?: string
  language: DetectedLanguage
}

export type FeedRef = { url: string; type: string }

export function absoluteUrl(href: string, base: string): string | null {
  try {
    const url = new URL(href, base)
    if (!/^https?:$/.test(url.protocol)) return null
    url.hash = ''
    return url.toString()
  } catch {
    return null
  }
}

function isoDate(value?: string): string | undefined {
  if (!value) return undefined
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return undefined
  return d.toISOString().slice(0, 10)
}

export function parseFeed(xml: string, base: string): Candidate[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) return []
  const out: Candidate[] = []
  const items = [...doc.querySelectorAll('item'), ...doc.querySelectorAll('entry')]
  for (const item of items) {
    const title = item.querySelector('title')?.textContent?.trim() ?? ''
    const linkEl = item.querySelector('link')
    const href = linkEl?.getAttribute('href') ?? linkEl?.textContent ?? ''
    const description =
      item.querySelector('description')?.textContent ??
      item.querySelector('summary')?.textContent ??
      item.querySelector('content')?.textContent ??
      ''
    const url = absoluteUrl(href.trim(), base)
    if (!title || !url) continue
    if (employmentScore(`${title} ${url}`) === 0) continue
    out.push({
      title: cleanTitle(title),
      url,
      context: stripTags(description).slice(0, 1500),
      publishedAt: isoDate(item.querySelector('pubDate')?.textContent ?? item.querySelector('updated')?.textContent ?? undefined),
      language: detectLanguage(`${title} ${description}`),
    })
  }
  return out
}

export function parseSitemap(xml: string, base: string): Candidate[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const out: Candidate[] = []
  for (const urlEl of doc.querySelectorAll('url')) {
    const loc = urlEl.querySelector('loc')?.textContent?.trim()
    const url = loc ? absoluteUrl(loc, base) : null
    if (!url) continue
    const slug = decodeURIComponent(url.replace(/[-_/]+/g, ' '))
    if (employmentScore(slug) === 0) continue
    out.push({
      title: cleanTitle(slug.split('/').filter(Boolean).pop() ?? url),
      url,
      context: '',
      publishedAt: isoDate(urlEl.querySelector('lastmod')?.textContent ?? undefined),
      language: detectLanguage(slug),
    })
  }
  return out
}

export function stripTags(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

export function parseJsonFeed(text: string, base: string): Candidate[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return []
  }
  const rows: unknown[] = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.items)
      ? data.items
      : isRecord(data) && Array.isArray(data.data)
        ? data.data
        : isRecord(data) && Array.isArray(data.results)
          ? data.results
          : []
  const out: Candidate[] = []
  for (const row of rows) {
    if (!isRecord(row)) continue
    const title = String(row.title ?? row.name ?? row.naslov ?? row.titulli ?? '').trim()
    const href = String(row.url ?? row.link ?? row.href ?? row.permalink ?? '')
    const url = href ? absoluteUrl(href, base) : null
    if (!title || !url) continue
    const context = String(row.description ?? row.summary ?? row.content ?? row.excerpt ?? '')
    out.push({
      title: cleanTitle(title),
      url,
      context: stripTags(context).slice(0, 1500),
      publishedAt: isoDate(String(row.date ?? row.published_at ?? row.pubDate ?? row.created_at ?? '')),
      language: detectLanguage(`${title} ${context}`),
    })
  }
  return out
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const NOISE = /(facebook|twitter|instagram|youtube|linkedin|mailto:|tel:|#|\.(jpg|jpeg|png|gif|svg|webp|ico)(\?|$))/i

/** Extracts real links from an HTML page, keeping only employment-related ones. */
export function parseHtmlPage(html: string, sourceUrl: string, source: Source): { candidates: Candidate[]; feeds: FeedRef[] } {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,noscript,svg').forEach((el) => el.remove())
  const pageTitle = doc.querySelector('h1')?.textContent?.trim() ?? doc.title
  const pageText = (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim()

  const feeds: FeedRef[] = []
  doc.querySelectorAll('link[rel="alternate"]').forEach((link) => {
    const type = link.getAttribute('type') ?? ''
    const href = link.getAttribute('href')
    if (href && /rss|atom|json/i.test(type)) {
      const url = absoluteUrl(href, sourceUrl)
      if (url) feeds.push({ url, type })
    }
  })

  const host = new URL(sourceUrl).hostname.replace(/^www\./, '')
  const seen = new Set<string>()
  const candidates: Candidate[] = []
  const internalSource = /interni_oglasi|intern/i.test(source.id) || /intern/i.test(source.note ?? '')

  doc.querySelectorAll('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href') ?? ''
    if (!href || NOISE.test(href)) return
    const url = absoluteUrl(href, sourceUrl)
    if (!url) return
    const linkHost = new URL(url).hostname.replace(/^www\./, '')
    if (!linkHost.endsWith(host) && !host.endsWith(linkHost)) return
    if (seen.has(url)) return
    const label = (anchor.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (label.length < 8 || label.length > 400) return
    if (/^(почетна|дома|home|kontakt|контакт|login|најава|english|албански|македонски)$/i.test(label)) return
    const container = anchor.closest('li,article,tr,section,div,p')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    const haystack = `${label} ${url} ${container.slice(0, 300)}`
    if (!isEmploymentText(haystack)) return
    // A link without employment keywords in its own text is only kept when the
    // URL itself is clearly an announcement.
    if (employmentScore(label) === 0 && employmentScore(url) === 0) return
    seen.add(url)
    candidates.push({
      title: cleanTitle(label),
      url,
      context: container.slice(0, 1600),
      language: detectLanguage(`${label} ${container}`),
    })
  })

  // Some pages are a single announcement with no list of links.
  if (!candidates.length && pageTitle && isEmploymentText(`${pageTitle} ${pageText.slice(0, 2000)}`)) {
    candidates.push({
      title: cleanTitle(pageTitle),
      url: sourceUrl,
      context: pageText.slice(0, 3000),
      language: detectLanguage(pageText),
    })
  }

  if (internalSource) {
    // Keep every candidate in the internal list, even without the word "public".
    for (const c of candidates) c.title = c.title.replace(/^јавен оглас/i, 'Интерен оглас')
  }

  return { candidates, feeds }
}

/** Identify the format from the response so a wrong adapter setting still works. */
export function guessFormat(url: string, contentType: string, body: string): 'html' | 'xml' | 'json' | 'pdf' {
  const type = contentType.toLowerCase()
  const lower = url.toLowerCase()
  if (type.includes('pdf') || lower.endsWith('.pdf')) return 'pdf'
  if (type.includes('json') || lower.endsWith('.json')) return 'json'
  if (type.includes('rss') || type.includes('atom') || type.includes('xml')) return 'xml'
  const head = body.trimStart().slice(0, 300).toLowerCase()
  if (head.startsWith('{') || head.startsWith('[')) return 'json'
  if (head.startsWith('<?xml') || head.includes('<rss') || head.includes('<feed')) return 'xml'
  return 'html'
}

export function feedCandidates(body: string, url: string): Candidate[] {
  const trimmed = body.trimStart()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return parseJsonFeed(body, url)
  if (/<urlset|<sitemapindex/i.test(trimmed)) return parseSitemap(body, url)
  return parseFeed(body, url)
}

export function isPdfUrl(url: string): boolean {
  return /\.pdf(?:$|\?)/i.test(url)
}

/** Drops the same announcement repeated under different URLs. */
export function dedupeCandidates(candidates: Candidate[]): Candidate[] {
  const seen = new Set<string>()
  const out: Candidate[] = []
  for (const c of candidates) {
    const key = `${normalize(c.title).slice(0, 90)}|${c.url.replace(/[?#].*$/, '')}`
    const loose = normalize(c.title).slice(0, 70)
    if (seen.has(key) || (loose.length > 12 && seen.has(loose))) continue
    seen.add(key)
    seen.add(loose)
    out.push(c)
  }
  return out
}
