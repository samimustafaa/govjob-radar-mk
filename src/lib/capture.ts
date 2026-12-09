import type { Source } from './types'

/**
 * Payload that the bookmarklet sends to the app window. All work stays local:
 * the bookmarklet reads the open page and posts the text to this app.
 */
export type CapturePayload = {
  type: 'govjob-capture'
  sourceId?: string
  title: string
  pageTitle?: string
  url: string
  text: string
}

/**
 * A bookmarklet is a `javascript:` link. It reads the current page, opens the
 * app in a new window and posts the page text to it. This is the only way to
 * read a site that blocks CORS: the browser reads the page as a normal visit.
 */
export function buildBookmarklet(origin: string, sourceId?: string): string {
  const target = `${origin}/?capture=1`
  const code = [
    '(function(){',
    `var O=${JSON.stringify(origin)},A=${JSON.stringify(target)},S=${JSON.stringify(sourceId ?? '')};`,
    'var m=document.querySelector(\'article,main,[role="main"],#content,.content\');',
    'var b=m||document.body;',
    "var t=((b&&b.innerText)||'').replace(/\\n{3,}/g,'\\n\\n').trim().slice(0,20000);",
    'var h=document.querySelector(\'h1\');',
    "var p={type:'govjob-capture',sourceId:S,title:((h&&h.innerText)||document.title||'').trim().slice(0,300),pageTitle:(document.title||'').slice(0,300),url:location.href,text:t};",
    "var w=window.open(A,'govjob-capture');",
    "if(!w){window.alert('Allow pop-ups for this website, then click the bookmark again.');return;}",
    'var n=0;',
    'var i=setInterval(function(){try{w.postMessage(p,O);}catch(e){}if(++n>40)clearInterval(i);},250);',
    'window.addEventListener(\'message\',function(e){if(e.origin===O&&e.data&&e.data.type===\'govjob-capture-done\'){clearInterval(i);w.focus();}});',
    '})();',
  ].join('')
  return `javascript:${code}`
}

/**
 * Find the source for a captured page. An explicit source id wins (a
 * per-source bookmarklet); otherwise match the page host to a known domain.
 */
export function matchSource(sources: Source[], url: string, sourceId?: string): Source | undefined {
  if (sourceId) {
    const explicit = sources.find((source) => source.id === sourceId)
    if (explicit) return explicit
  }
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return undefined
  }
  if (!host) return undefined
  let best: Source | undefined
  let bestLength = 0
  for (const source of sources) {
    const domain = source.domain.toLowerCase().replace(/^www\./, '')
    if (!domain) continue
    if ((host === domain || host.endsWith(`.${domain}`)) && domain.length > bestLength) {
      best = source
      bestLength = domain.length
    }
  }
  return best
}
