import type { Lang } from './i18n'

export type PermissionState = 'default' | 'granted' | 'denied' | 'unsupported'

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function permissionState(): PermissionState {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.permission as PermissionState
}

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null = null

export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null
  if (!registrationPromise) {
    registrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => reg)
      .catch(() => null)
  }
  return registrationPromise
}

export async function requestPermission(): Promise<PermissionState> {
  if (!notificationsSupported()) return 'unsupported'
  if (Notification.permission === 'granted') {
    await ensureServiceWorker()
    return 'granted'
  }
  if (Notification.permission === 'denied') return 'denied'
  const result = await Notification.requestPermission()
  if (result === 'granted') await ensureServiceWorker()
  return result as PermissionState
}

export type ShowOptions = { title: string; body: string; url?: string; tag?: string }

export async function showNotification({ title, body, url, tag }: ShowOptions): Promise<{ ok: boolean; error?: string }> {
  if (!notificationsSupported()) return { ok: false, error: 'unsupported' }
  if (Notification.permission !== 'granted') return { ok: false, error: 'permission' }
  const options: NotificationOptions = {
    body,
    tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: url ?? '/' },
  }
  try {
    const registration = await ensureServiceWorker()
    if (registration?.showNotification) {
      await registration.showNotification(title, options)
      return { ok: true }
    }
    const note = new Notification(title, options)
    note.onclick = () => {
      window.focus()
      if (url) window.open(url, '_blank', 'noopener')
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Notification failed.' }
  }
}

/** Short two-tone beep with the Web Audio API. No audio file needed. */
export function playChime(): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    const ctx = new Ctor()
    const now = ctx.currentTime
    for (const [freq, start] of [
      [880, 0],
      [1320, 0.18],
    ] as const) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, now + start)
      gain.gain.exponentialRampToValueAtTime(0.12, now + start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + 0.28)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now + start)
      osc.stop(now + start + 0.32)
    }
    setTimeout(() => void ctx.close(), 1200)
  } catch {
    // Sound is optional.
  }
}

export function notificationLanguage(lang: Lang): 'sq' | 'mk' | 'en' {
  return lang
}
