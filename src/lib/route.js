import { useEffect, useState } from 'react'

const read = () => {
  const raw = window.location.hash.slice(1) || '/'
  const [path, query = ''] = raw.split('?')
  return { path, query: new URLSearchParams(query) }
}

export function useRoute() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onChange = () => setRoute(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export const go = (path) => { window.location.hash = '#' + path }
export const back = (fallback = '/') => (window.history.length > 1 ? window.history.back() : go(fallback))
