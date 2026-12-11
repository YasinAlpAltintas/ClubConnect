import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import './i18n'
import App from './App.tsx'
import { initTheme } from './lib/useTheme.ts'
import { initAppearance } from './lib/appearance.ts'
import { initInstallPrompt, registerServiceWorker } from './lib/installApp.ts'

// Initialize active theme before render to eliminate FOUC
initTheme()
initAppearance()
// INC-102: catch the browser's install prompt early, and register the service worker in production.
initInstallPrompt()
if (import.meta.env.PROD) registerServiceWorker()

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
