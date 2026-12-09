import type { DetectedLanguage } from './types'

/*
  Multilingual employment detection. Everything runs locally: normalise the
  text (case, diacritics, Cyrillic/Latin look-alikes), then look for weighted
  phrases. Single words match their beginnings, so Macedonian and Albanian
  endings ("огласи", "огласот", "konkurseve") still match.
*/

const DIACRITICS: Record<string, string> = {
  č: 'c', ć: 'c', š: 's', ž: 'z', đ: 'dj', ë: 'e', ç: 'c', ü: 'u', ö: 'o', ä: 'a', í: 'i', ó: 'o', á: 'a', é: 'e',
}

/** Cyrillic letters that look like Latin ones, so mixed pages still match. */
const CONFUSABLES: Record<string, string> = {
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
}

export function normalize(input: string): string {
  let out = input.toLowerCase().normalize('NFC')
  for (const [from, to] of Object.entries(DIACRITICS)) out = out.split(from).join(to)
  // Keep Cyrillic as Cyrillic; only fold the look-alikes when a phrase list
  // is Latin, which `matchesPhrase` handles by trying both forms.
  return out.replace(/[\u0400-\u04FF]/g, (ch) => CONFUSABLES[ch] ?? ch).replace(/\s+/g, ' ').trim()
}

export function stripDiacritics(input: string): string {
  return input.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/** A word matches when the text word starts with it (handles endings). */
function phraseHit(text: string, phrase: string): boolean {
  const p = normalize(phrase)
  if (!p) return false
  if (p.includes(' ')) return text.includes(p)
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(p)}[\\p{L}\\p{N}]*`, 'u')
  return re.test(text)
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export const KEYWORDS = {
  employment: {
    mk: [
      'јавни огласи', 'јавен оглас', 'оглас за вработување', 'конкурс за вработување',
      'слободни работни места', 'потреба од работници', 'прием на работници', 'работен однос',
      'вработување', 'оглас', 'конкурс', 'работно место', 'извршител', 'службеник',
    ],
    sq: [
      'konkurs publik', 'konkurs per punesim', 'shpallje publike', 'shpallje per punesim',
      'vende te lira pune', 'mundesi punesimi', 'pranim ne pune', 'marredhenie pune',
      'punesim', 'shpallje', 'konkurs', 'vend pune', 'pozicion', 'njoftim per punesim',
    ],
    en: [
      'public job announcement', 'job vacancy', 'vacancy', 'recruitment', 'employment opportunity',
      'government hiring', 'open positions', 'open position', 'public employment competition',
      'job announcement', 'job opening', 'hiring',
    ],
  },
  internal: {
    mk: ['интерен оглас', 'интерни огласи', 'внатрешен оглас', 'внатрешни огласи', 'интерно вработување'],
    sq: ['konkurs i brendshem', 'konkurs i brendshëm', 'shpallje e brendshme', 'punesim i brendshem', 'intern'],
    en: ['internal announcement', 'internal vacancy', 'internal job', 'internal recruitment'],
  },
  correction: {
    mk: ['исправка на оглас', 'исправка на огласи', 'исправка', 'корекција на оглас'],
    sq: ['korrigjim i konkursit', 'korrigjim', 'korrektim', 'rregullim i konkursit'],
    en: ['correction', 'corrected announcement', 'amendment', 'corrigendum'],
  },
  extension: {
    mk: ['продолжување на рокот', 'продолжување на огласот', 'продолжен рок', 'нов рок'],
    sq: ['vazhdimi i konkursit', 'vazhdim i afatit', 'afat i ri', 'zgjatje e afatit'],
    en: ['deadline extended', 'extension of the deadline', 'extended deadline', 'extended'],
  },
  cancelled: {
    mk: ['поништување на оглас', 'поништување', 'откажан оглас', 'се поништува'],
    sq: ['anulimi i konkursit', 'anulim', 'anulohet konkursi', 'shpallje e anuluar'],
    en: ['cancelled announcement', 'canceled announcement', 'cancellation', 'annulment'],
  },
  results: {
    mk: ['ранг листа', 'рангирање', 'конечна ранг листа', 'избор на кандидати', 'одлука за избор', 'резултати од конкурс'],
    sq: ['lista e kandidateve', 'renditja e kandidateve', 'perzgjedhja e kandidateve', 'rezultatet e konkursit', 'vendim per zgjedhje'],
    en: ['ranking list', 'final ranking', 'candidate selection', 'selection results', 'list of candidates'],
  },
  internship: {
    mk: ['практикант', 'практикантство', 'стажирање', 'стручно оспособување'],
    sq: ['praktikant', 'praktike', 'praktikë', 'internship'],
    en: ['internship', 'intern', 'trainee'],
  },
  temporary: {
    mk: ['определено време', 'привремено', 'привремен вработување', 'замена'],
    sq: ['kohe e caktuar', 'kohë e caktuar', 'perkohshëm', 'perkohshem', 'zëvendësim'],
    en: ['temporary', 'fixed-term', 'fixed term', 'replacement'],
  },
  permanent: {
    mk: ['неопределено време', 'постојано вработување'],
    sq: ['kohe e pacaktuar', 'kohë e pacaktuar', 'pergjithmonë'],
    en: ['permanent', 'indefinite', 'open-ended'],
  },
  deadlines: {
    mk: ['рок за пријавување', 'рокот за пријавување', 'крајен рок', 'до', 'пријавување до', 'аплицирање'],
    sq: ['afati i aplikimit', 'afati i paraqitjes', 'deri me', 'deri më', 'afat'],
    en: ['application deadline', 'apply by', 'deadline', 'applications close'],
  },
  procurement: {
    mk: ['јавна набавка', 'јавни набавки', 'тендер', 'тендери', 'набавка'],
    sq: ['prokurim publik', 'prokurime publike', 'tender', 'tenderi'],
    en: ['public procurement', 'tender', 'procurement'],
  },
  municipalities: {
    // Filled by extract.ts from the source registry.
  },
} as const

export function hits(text: string, phrases: readonly string[]): number {
  const n = normalize(text)
  let count = 0
  for (const p of phrases) if (phraseHit(n, p)) count++
  return count
}

export function detectLanguage(text: string): DetectedLanguage {
  const t = stripDiacritics(text)
  const cyrillic = (t.match(/[\u0400-\u04FF]/g) ?? []).length
  const sqLetters = (text.toLowerCase().match(/[ëç]/g) ?? []).length
  const sqWords = hits(text, KEYWORDS.employment.sq)
  const mkWords = hits(text, KEYWORDS.employment.mk)
  const enWords = hits(text, KEYWORDS.employment.en)
  if (cyrillic > 20 && cyrillic > enWords * 4) return 'mk'
  if (sqLetters > 1 || (sqWords > 0 && sqWords >= mkWords)) return 'sq'
  if (mkWords > 0 && mkWords > enWords) return 'mk'
  if (enWords > 0) return 'en'
  return 'unknown'
}

/** True when the text looks like an employment announcement, not a tender. */
export function isEmploymentText(text: string): boolean {
  const n = normalize(text)
  const employment =
    hits(n, KEYWORDS.employment.mk) * 2 + hits(n, KEYWORDS.employment.sq) * 2 + hits(n, KEYWORDS.employment.en)
  const procurement = hits(n, KEYWORDS.procurement.mk) + hits(n, KEYWORDS.procurement.sq) + hits(n, KEYWORDS.procurement.en)
  if (procurement > 0 && employment <= procurement) return false
  return employment > 0
}

export function employmentScore(text: string): number {
  const n = normalize(text)
  return (
    hits(n, KEYWORDS.employment.mk) * 2 +
    hits(n, KEYWORDS.employment.sq) * 2 +
    hits(n, KEYWORDS.employment.en)
  )
}
