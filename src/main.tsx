import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './pos'
import { LandingPage } from './landing'
import { PaymentPreview } from './payment-preview'
import { PlatformOwner } from './platform-owner'
import './index.css'

const path = location.pathname.replace(/\/$/, '')
if (import.meta.env.MODE === 'local-preview' && path === '/manage' && new URLSearchParams(location.search).get('preview') === 'payment') {
  createRoot(document.getElementById('root')!).render(<React.StrictMode><PaymentPreview /></React.StrictMode>)
} else if (path === '' || path === '/index.html') {
  if (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone) {
    location.replace('/pos' + location.search + location.hash)
  } else {
    createRoot(document.getElementById('root')!).render(<React.StrictMode><LandingPage /></React.StrictMode>)
  }
} else if (path === '/owner') {
  createRoot(document.getElementById('root')!).render(<React.StrictMode><PlatformOwner /></React.StrictMode>)
} else if (path === '/manage' || path === '/pos') {
  document.documentElement.classList.add('register-viewport')
  if (matchMedia('(any-pointer: coarse)').matches) {
    // Safari can ignore viewport scaling limits. Cancel its touch gesture directly.
    const preventZoom = (event: Event) => event.preventDefault()
    document.addEventListener('gesturestart', preventZoom, { passive: false })
    document.addEventListener('gesturechange', preventZoom, { passive: false })
  }
  createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
} else {
  const destination = path === '/admin' ? '/manage' : '/pos'
  location.replace(destination + location.search + location.hash)
}
