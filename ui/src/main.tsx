import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom'

import App from './App'
import DocsPage from './DocsPage'
import StartPage from './StartPage'
import VariantsPage from './VariantsPage'
import './styles.css'

const isFile = window.location.protocol === 'file:'
const Router = isFile ? MemoryRouter : BrowserRouter
const routerProps = isFile ? { initialEntries: ['/'] } : {}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router {...routerProps}>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/start" element={<StartPage />} />
        <Route path="/docs" element={<DocsPage />} />
        <Route path="/variants" element={<VariantsPage />} />
        <Route path="*" element={<App />} />
      </Routes>
    </Router>
  </StrictMode>,
)
