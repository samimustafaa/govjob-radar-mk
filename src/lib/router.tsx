import { useEffect, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

// The app controls scroll on route changes, so the browser must not restore it.
if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual'
}

export function navigate(to: string, { replace = false } = {}) {
  const url = new URL(to, window.location.href)
  if (url.origin !== window.location.origin) {
    window.location.assign(url)
    return
  }
  if (replace) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)
  listeners.forEach((listener) => listener())
  window.scrollTo({ top: 0 })
}

// The snapshot must keep the same object identity until the URL changes.
let locationSnapshot = { path: window.location.pathname, search: window.location.search }
function getLocationSnapshot() {
  const path = window.location.pathname
  const search = window.location.search
  if (path !== locationSnapshot.path || search !== locationSnapshot.search) {
    locationSnapshot = { path, search }
  }
  return locationSnapshot
}

export function useLocation(): { path: string; search: string } {
  return useSyncExternalStore(subscribe, getLocationSnapshot, () => locationSnapshot)
}

export function useQueryParam(name: string): string | null {
  const { search } = useLocation()
  return new URLSearchParams(search).get(name)
}

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · GovJob Radar MK` : 'GovJob Radar MK'
  }, [title])
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }

export function Link({ href, onClick, target, ...rest }: LinkProps) {
  function handle(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event)
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      target === '_blank' ||
      !href.startsWith('/')
    ) {
      return
    }
    event.preventDefault()
    navigate(href)
  }
  return <a href={href} target={target} onClick={handle} {...rest} />
}
