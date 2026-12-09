import { addDays, isoFromParts, todayKey } from './deadline'
import { hits, KEYWORDS, normalize, stripDiacritics } from './keywords'
import type { Category, DetectedLanguage, Job } from './types'

const MONTHS: Record<string, number> = {
  јануари: 1, февруари: 2, март: 3, април: 4, мај: 5, јуни: 6, јули: 7, август: 8, септември: 9, октомври: 10, ноември: 11, декември: 12,
  janar: 1, shkurt: 2, mars: 3, prill: 4, maj: 5, qershor: 6, korrik: 7, gusht: 8, shtator: 9, tetor: 10, nentor: 11, dhjetor: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
}

const MONTH_PATTERN = Object.keys(MONTHS)
  .sort((a, b) => b.length - a.length)
  .join('|')

export function datesInText(text: string): string[] {
  const found = new Set<string>()
  const push = (iso: string | null) => {
    if (iso) found.add(iso)
  }
  const numeric = /(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4}|\d{2})(?!\d)/g
  for (const m of text.matchAll(numeric)) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    push(isoFromParts(year, Number(m[2]), Number(m[1])))
  }
  const iso = /(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/g
  for (const m of text.matchAll(iso)) push(isoFromParts(Number(m[1]), Number(m[2]), Number(m[3])))
  const named = new RegExp(`(\\d{1,2})\\s*(?:ти|st|nd|rd|ta|të)?\\s+(${MONTH_PATTERN})\\s*,?\\s*(20\\d{2})`, 'gi')
  for (const m of text.matchAll(named)) {
    const month = MONTHS[stripDiacritics(m[2]).toLowerCase()] ?? MONTHS[m[2].toLowerCase()]
    if (month) push(isoFromParts(Number(m[3]), month, Number(m[1])))
  }
  return [...found]
}

/** Finds the application deadline: a date near a deadline phrase, else the first future date. */
export function extractDeadline(text: string, detectedAt = Date.now()): string | undefined {
  const normalized = normalize(text)
  const today = todayKey(new Date(detectedAt))
  const all = datesInText(text)
  const future = all.filter((d) => d >= addDays(today, -2) && d <= addDays(today, 400))
  if (!future.length) return undefined

  const cues = [
    'rok za prijavuvanje', 'rokovi', 'rokot', 'rok', 'afati', 'afat', 'deri me', 'deri me', 'deadline', 'apply by',
    'prijavite se', 'aplikoni', 'пријавување', 'до ден', 'најдоцна',
  ]
  for (const cue of cues) {
    let index = normalized.indexOf(cue)
    while (index !== -1) {
      const windowText = text.slice(index, index + 220)
      const near = datesInText(windowText).filter((d) => future.includes(d))
      if (near.length) return near[0]
      index = normalized.indexOf(cue, index + 1)
    }
  }
  // No cue: choose the nearest date that is not today and not older.
  const sorted = [...future].sort()
  return sorted[0]
}

export function extractVacancies(text: string): number | undefined {
  const patterns = [
    /(\d{1,3})\s*(?:\([^)]{0,24}\)\s*)?(?:извршител|извршители|лице|лица|работни места|работно место|возила)/i,
    /(?:за|на)\s*(\d{1,3})\s*(?:лица|извршители|работни места)/i,
    /(\d{1,3})\s*(?:\([^)]{0,24}\)\s*)?(?:vend|vende|pozit|pozita|punonjës|punesues|kandidat)/i,
    /(\d{1,3})\s*(?:positions?|vacanc(?:y|ies)|posts?)\b/i,
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (m) {
      const n = Number(m[1])
      if (n > 0 && n < 500) return n
    }
  }
  return undefined
}

export function extractEducation(text: string): string | undefined {
  const patterns: [RegExp, string][] = [
    [/(високо образование|висока стручна подготовка|vii степен|7 степен|факултетско образование)/i, 'higher'],
    [/(средно образование|iv степен|4 степен|средна стручна подготовка)/i, 'secondary'],
    [/(основно образование)/i, 'primary'],
    [/(arsim i lartë|arsim i larte|diplomë universitare|diplome universitare|studime universitare)/i, 'higher'],
    [/(arsim i mesëm|arsim i mesem|shkollë e mesme|shkolle e mesme)/i, 'secondary'],
    [/(university degree|higher education|bachelor|master)/i, 'higher'],
    [/(secondary education|high school)/i, 'secondary'],
  ]
  const found = patterns.filter(([re]) => re.test(text)).map(([, v]) => v)
  return [...new Set(found)].join(', ') || undefined
}

export function extractExperience(text: string): string | undefined {
  const patterns = [
    /(?:најмалку|минимум)\s*(\d{1,2})\s*(?:години|година)\s*(?:работно искуство|искуство)/i,
    /(\d{1,2})\s*(?:години|година)\s*(?:работно искуство|искуство)/i,
    /(?:përvojë pune|pervoje pune|eksperienc[eë]|përvojë)\D{0,24}(\d{1,2})\s*(?:vite|vjet)/i,
    /(?:at least|minimum)\s*(\d{1,2})\s*years?/i,
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (m?.[1]) return m[1]
  }
  return undefined
}

export function extractLanguages(text: string): string | undefined {
  const found: string[] = []
  if (/(англиски|anglisht|english)/i.test(text)) found.push('EN')
  if (/(албански|shqip|albanian)/i.test(text)) found.push('SQ')
  if (/(македонски|maqedonisht|macedonian)/i.test(text)) found.push('MK')
  if (/(германски|gjermanisht|german)/i.test(text)) found.push('DE')
  return found.length ? [...new Set(found)].join(', ') : undefined
}

export function extractSalary(text: string): string | undefined {
  const m = text.match(/(?:плата|paga|salary)[^.\n]{0,90}?(\d[\d.,]{2,})\s*(?:ден|den|mden|мкд|mkd|€|eur)?/i)
  return m?.[0]?.replace(/\s+/g, ' ').trim().slice(0, 120)
}

export function extractContact(text: string): string | undefined {
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)
  const phone = text.match(/(?:\+389|0)\s?\d{2}[\s/-]?\d{3}[\s/-]?\d{3}/)
  const parts = [email?.[0], phone?.[0]].filter(Boolean)
  return parts.length ? parts.join(' · ') : undefined
}

export type MunicipalityMatcher = { mk: string; sq: string; domain: string }

const MUNICIPALITY_ALIASES: Record<string, string> = {
  'скопје': 'Град Скопје',
  skopje: 'Град Скопје',
  shkup: 'Град Скопје',
}

export function extractMunicipality(text: string, matchers: MunicipalityMatcher[]): string | undefined {
  const haystack = ` ${normalize(text)} `
  for (const [alias, name] of Object.entries(MUNICIPALITY_ALIASES)) {
    if (haystack.includes(` ${normalize(alias)} `)) return name
  }
  let best: { name: string; at: number } | null = null
  for (const m of matchers) {
    for (const name of [m.mk, m.sq]) {
      if (!name) continue
      const needle = normalize(name).replace(/^општина\s+/, '').replace(/^komuna\s+/, '')
      if (needle.length < 3) continue
      const at = haystack.indexOf(needle)
      if (at !== -1 && (!best || at < best.at)) best = { name: m.mk, at }
    }
  }
  return best?.name
}

export function classification(
  text: string,
  opts: { internalSource?: boolean; url?: string; title?: string } = {},
): Category {
  const t = `${text} ${opts.url ?? ''}`
  const titleText = `${opts.title ?? ''} ${opts.url ?? ''}`
  const internal =
    opts.internalSource ||
    hits(titleText, KEYWORDS.internal.mk) + hits(titleText, KEYWORDS.internal.sq) + hits(titleText, KEYWORDS.internal.en) > 0
  if (internal) return 'internal'
  if (hits(t, KEYWORDS.cancelled.mk) + hits(t, KEYWORDS.cancelled.sq) + hits(t, KEYWORDS.cancelled.en) > 0) return 'cancelled'
  if (hits(t, KEYWORDS.correction.mk) + hits(t, KEYWORDS.correction.sq) + hits(t, KEYWORDS.correction.en) > 0) return 'correction'
  if (hits(t, KEYWORDS.extension.mk) + hits(t, KEYWORDS.extension.sq) + hits(t, KEYWORDS.extension.en) > 0) return 'extension'
  if (hits(t, KEYWORDS.results.mk) + hits(t, KEYWORDS.results.sq) + hits(t, KEYWORDS.results.en) > 0) return 'results'
  if (hits(t, KEYWORDS.internship.mk) + hits(t, KEYWORDS.internship.sq) + hits(t, KEYWORDS.internship.en) > 0) return 'internship'
  if (hits(t, KEYWORDS.temporary.mk) + hits(t, KEYWORDS.temporary.sq) + hits(t, KEYWORDS.temporary.en) > 0) return 'temporary'
  if (hits(t, KEYWORDS.permanent.mk) + hits(t, KEYWORDS.permanent.sq) + hits(t, KEYWORDS.permanent.en) > 0) return 'permanent'
  if (hits(t, KEYWORDS.employment.mk) + hits(t, KEYWORDS.employment.sq) + hits(t, KEYWORDS.employment.en) > 0) return 'new-public'
  return 'other'
}

export function cleanTitle(raw: string, max = 180): string {
  let text = raw.replace(/\s+/g, ' ').trim()
  text = text.replace(/^(повеќе|прочитај повеќе|детали|opening|read more|më shumë)\s*[»›.]*$/i, '')
  text = text.replace(/\s*[»›]\s*$/, '')
  if (text.length > max) text = `${text.slice(0, max - 1).trim()}…`
  return text
}

export type ExtractionInput = {
  text: string
  title: string
  url: string
  institution: string
  institutionLabel: string
  sourceId: string
  sourceLabel: 'official' | 'secondary'
  language?: DetectedLanguage
  internalSource?: boolean
  municipalityMatchers: MunicipalityMatcher[]
  detectedAt?: number
  pdfUrl?: string
}

export function buildJob(input: ExtractionInput): Job {
  const detectedAt = input.detectedAt ?? Date.now()
  const text = input.text || input.title
  const category = classification(`${input.title}\n${text}`, {
    internalSource: input.internalSource,
    url: input.url,
    title: input.title,
  })
  const municipality = extractMunicipality(`${input.title}\n${text}`, input.municipalityMatchers)
  const deadline = extractDeadline(`${input.title}\n${text}`, detectedAt)
  const vacancies = extractVacancies(`${input.title}\n${text}`)
  return {
    id: '',
    title: cleanTitle(input.title) || cleanTitle(text.split('\n')[0] ?? '') || '—',
    institution: input.institutionLabel || input.institution,
    sourceId: input.sourceId,
    sourceName: input.institution,
    sourceLabel: input.sourceLabel,
    category,
    internal: category === 'internal',
    url: input.url,
    pdfUrl: input.pdfUrl,
    deadline,
    municipality,
    location: municipality,
    vacancies,
    employmentType:
      category === 'permanent' ? 'permanent' : category === 'temporary' ? 'temporary' : category === 'internship' ? 'internship' : undefined,
    education: extractEducation(text),
    experience: extractExperience(text),
    languages: extractLanguages(text),
    salary: extractSalary(text),
    contact: extractContact(text),
    summary: text.replace(/\s+/g, ' ').trim().slice(0, 480) || undefined,
    language: input.language ?? 'unknown',
    rawText: text.slice(0, 4000),
    detectedAt,
    detectedDate: todayKey(new Date(detectedAt)),
    notified: false,
  }
}
