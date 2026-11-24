import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './pos'
import './index.css'

const path = location.pathname.replace(/\/$/, '')
if (path === '/manage' || path === '/pos') {
  createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
} else {
  const destination = path === '/admin' ? '/manage' : '/pos'
  location.replace(destination + location.search + location.hash)
}
