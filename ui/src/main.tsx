import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './App'
import DocsPage from './DocsPage'
import StartPage from './StartPage'
import { useRoute } from './router'
import './styles.css'

function Screen() {
  const route = useRoute()
  if (route === 'docs') return <DocsPage />
  if (route === 'start') return <StartPage />
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Screen />
  </StrictMode>,
)
