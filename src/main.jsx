import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AppShell from './AppShell.jsx'
import { I18nProvider, getStoredLanguage } from './i18n/I18nProvider.jsx'
import { loadDictionary, loadedDictionary } from './i18n/dictionaries.js'
import { startClientReports } from './utils/clientReport.js'

startClientReports()

const render = () => createRoot(document.getElementById('root')).render(
  <StrictMode>
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  </StrictMode>,
)

// Langue déjà choisie autre que le français : ses textes d'abord, pour ne pas afficher du français un instant.
const language = getStoredLanguage()
if (loadedDictionary(language)) render()
else loadDictionary(language).catch(() => {}).then(render)
