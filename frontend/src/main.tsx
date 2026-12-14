import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
// Inter, self-hosted (redesign): no requests to an outside font service.
import '@fontsource-variable/inter'
import './index.css'
import './i18n'
import App from './App.tsx'
import { initTheme } from './lib/useTheme.ts'
import { initAppearance } from './lib/appearance.ts'

// Initialize active theme before render to eliminate FOUC
initTheme()
initAppearance()

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
