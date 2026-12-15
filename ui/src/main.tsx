import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './App'
import DocsPage from './DocsPage'
import './styles.css'

const path = window.location.pathname.replace(/\/+$/, '')
const isDocs = path === '/docs'

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isDocs ? <DocsPage /> : <App />}</StrictMode>,
)
