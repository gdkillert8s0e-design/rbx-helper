import { useEffect, useState, type ReactNode } from 'react'

export type Route = 'app' | 'docs' | 'start'

function readRoute(): Route {
  const path = window.location.pathname.replace(/\/+$/, '')
  if (path === '/docs') return 'docs'
  if (path === '/start') return 'start'
  return 'app'
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(readRoute)

  useEffect(() => {
    const onPop = () => setRoute(readRoute())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return route
}

type LinkProps = {
  to: string
  className?: string
  children: ReactNode
}

export function Link({ to, className, children }: LinkProps) {
  return (
    <a
      href={to}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
        event.preventDefault()
        window.history.pushState({}, '', to)
        window.dispatchEvent(new PopStateEvent('popstate'))
        window.scrollTo(0, 0)
      }}
    >
      {children}
    </a>
  )
}
