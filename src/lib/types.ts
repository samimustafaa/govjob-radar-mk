export type Category =
  | 'new-public'
  | 'internal'
  | 'internship'
  | 'temporary'
  | 'permanent'
  | 'correction'
  | 'extension'
  | 'cancelled'
  | 'results'
  | 'other'

export type Priority = 1 | 2 | 3 | 4 | 5

export type SourceKind =
  | 'portal'
  | 'ministry'
  | 'institution'
  | 'company'
  | 'municipality'
  | 'education'
  | 'culture'
  | 'custom'

export type SourceLabel = 'official' | 'secondary'

export type AdapterKind = 'auto' | 'html' | 'rss' | 'json' | 'sitemap' | 'pdf'

export type Source = {
  id: string
  institution: string
  institutionSq?: string
  domain: string
  kind: SourceKind
  label: SourceLabel
  priority: Priority
  /** Homepage of the institution. */
  url: string
  /** Page that lists employment announcements, when known. */
  jobsUrl?: string
  adapter: AdapterKind
  /** Domain confirmed to belong to the public institution. */
  verified: boolean
  /** Built-in sources cannot be deleted, only disabled or edited. */
  builtin: boolean
  note?: string
}

export type SourceStatus =
  | 'idle'
  | 'scanning'
  | 'active'
  | 'cors-blocked'
  | 'error'
  | 'manual'
  | 'disabled'

export type SourceState = {
  id?: string
  status: SourceStatus
  cors: 'unknown' | 'allowed' | 'blocked'
  lastChecked?: number
  lastSuccess?: number
  lastError?: string
  found: number
  added: number
  disabled?: boolean
  /** User has set the official domain for a municipality we could not verify. */
  userVerified?: boolean
  checkedUrl?: string
  /** Last time the user added a page with the capture bookmarklet. */
  lastCaptured?: number
  /** Number of advertisements added with the capture bookmarklet. */
  captured?: number
}

export type DetectedLanguage = 'mk' | 'sq' | 'en' | 'unknown'

export type Job = {
  id: string
  title: string
  institution: string
  sourceId: string
  sourceName: string
  sourceLabel: SourceLabel
  category: Category
  internal: boolean
  url: string
  pdfUrl?: string
  publishedAt?: string
  deadline?: string
  municipality?: string
  location?: string
  vacancies?: number
  employmentType?: string
  education?: string
  experience?: string
  qualifications?: string
  languages?: string
  documents?: string
  salary?: string
  contact?: string
  summary?: string
  language: DetectedLanguage
  /** Raw announcement text kept for reference. */
  rawText?: string
  detectedAt: number
  detectedDate: string
  notified: boolean
  /** Set when a correction or extension updates this announcement. */
  updatedAt?: number
  updateNote?: string
  /** True when the page could be read but the advertisement itself was not. */
  partial?: boolean
}

export type ScanRecord = {
  id: string
  sourceId: string
  sourceName: string
  at: number
  ok: boolean
  status: SourceStatus
  found: number
  added: number
  cors: 'unknown' | 'allowed' | 'blocked'
  message?: string
  ms: number
}

export type NotificationRecord = {
  id: string
  at: number
  title: string
  body: string
  jobId?: string
  shown: boolean
  error?: string
}

export type SavedJob = { jobId: string; at: number }
