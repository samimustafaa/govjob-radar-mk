import type { Translate } from './i18n'

/** Replaces the engine's technical English notes with UI-language text. */
export function localizedSourceMessage(message: string | undefined, t: Translate): string | undefined {
  if (!message) return undefined
  if (message.startsWith('The browser request was blocked')) return t('msg.corsBlocked')
  if (message.startsWith('Request failed')) return t('msg.requestFailed')
  if (message.startsWith('Page read, but no')) return t('msg.noAnnouncements')
  if (message.startsWith('This source has no verified')) return t('sources.unverified')
  if (message.startsWith('Official domain not verified')) return t('sources.unverifiedBody')
  return message
}
