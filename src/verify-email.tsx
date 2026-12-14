import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { applyLanguage, type Language } from '@/language'

type Status = 'pending' | 'verified' | 'error'

const attempts = new Map<string, Promise<{ ok: boolean; error?: string }>>()

function verifyToken(token: string) {
  const existing = attempts.get(token)
  if (existing) return existing
  const pending = fetch('/api/email/verify', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  }).then(async response => {
    const result = await response.json().catch(() => null)
    if (!response.ok) return { ok: false, error: result?.error || 'This verification link is invalid or has already been used.' }
    return { ok: true }
  }).catch(() => ({ ok: false, error: 'This verification link is invalid or has already been used.' }))
  attempts.set(token, pending)
  return pending
}

export function VerifyEmail() {
  const token = new URLSearchParams(location.search).get('token') || ''
  const [status, setStatus] = useState<Status>(token ? 'pending' : 'error')
  const [message, setMessage] = useState(token ? 'Verifying your email…' : 'This verification link is invalid or has already been used.')

  useEffect(() => {
    const language: Language = localStorage.getItem('opos-language') === 'th' ? 'th' : 'en'
    return applyLanguage(language)
  }, [status, message])

  useEffect(() => {
    if (!token) return
    let cancel = false
    verifyToken(token).then(result => {
      if (cancel) return
      if (result.ok) {
        setStatus('verified')
        setMessage('Your email is verified. You can return to Settings.')
      } else {
        setStatus('error')
        setMessage(result.error || 'This verification link is invalid or has already been used.')
      }
    })
    return () => { cancel = true }
  }, [token])

  return <main className="grid min-h-svh place-items-center bg-[#f6f8fc] p-inset">
    <Card className="w-full max-w-[336pt] gap-3 border-0 bg-background p-inset shadow-sm">
      <CardHeader className="px-0"><CardTitle>Email verification</CardTitle></CardHeader>
      <CardContent className="space-y-3 px-0">
        <p className="text-sm text-foreground" role={status === 'error' ? 'alert' : 'status'}>{message}</p>
        <Button asChild className="min-h-[44pt] w-full"><a href="/manage">Back to Settings</a></Button>
      </CardContent>
    </Card>
  </main>
}
