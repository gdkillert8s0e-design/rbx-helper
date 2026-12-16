import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom'

import './styles.css'

const App = lazy(() => import('./App'))
const DnsTestPage = lazy(() => import('./DnsTestPage'))
const DocsPage = lazy(() => import('./DocsPage'))
const StartPage = lazy(() => import('./StartPage'))
const VariantsPage = lazy(() => import('./VariantsPage'))

const isFile = window.location.protocol === 'file:'
const Router = isFile ? MemoryRouter : BrowserRouter
const hashRoute = window.location.hash.replace(/^#/, '') || '/'
const routerProps = isFile ? { initialEntries: [hashRoute] } : {}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router {...routerProps}>
      <Suspense fallback={<div className="min-h-dvh bg-[#060915]" />}>
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/dns-test" element={<DnsTestPage />} />
          <Route path="/start" element={<StartPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/variants" element={<VariantsPage />} />
          <Route path="*" element={<App />} />
        </Routes>
      </Suspense>
    </Router>
  </StrictMode>,
)
