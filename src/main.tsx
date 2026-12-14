import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './pos'
import { PlatformOwner } from './platform-owner'
import { VerifyEmail } from './verify-email'
import './index.css'

const path = location.pathname.replace(/\/$/, '')
if (path === '/owner') {
  createRoot(document.getElementById('root')!).render(<React.StrictMode><PlatformOwner /></React.StrictMode>)
} else if (path === '/verify-email') {
  createRoot(document.getElementById('root')!).render(<React.StrictMode><VerifyEmail /></React.StrictMode>)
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
