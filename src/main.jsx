import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App.jsx'
import { start } from './lib/store.js'

start()

// lets the app open without signal once it has been loaded; skipped inside previews
if ('serviceWorker' in navigator && import.meta.env.PROD && window.top === window) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
createRoot(document.getElementById('root')).render(<App />)
