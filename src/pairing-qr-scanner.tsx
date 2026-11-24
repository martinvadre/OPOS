import { useEffect, useRef, useState } from 'react'
import { ScanQrCode } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

function pairingCode(payload: string) {
  let code = payload.trim()
  if (!/^[a-f0-9]{10}$/i.test(code)) {
    try {
      const url = new URL(code)
      if (url.origin !== location.origin || !/^\/manage\/?$/.test(url.pathname)) return null
      code = new URLSearchParams(url.hash.slice(1)).get('pair') || ''
    } catch {
      return null
    }
  }
  return /^[a-f0-9]{10}$/i.test(code) ? code.toUpperCase() : null
}

function CameraPreview({ onScan }: { onScan: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [message, setMessage] = useState('Starting camera…')

  useEffect(() => {
    const video = videoRef.current!
    let stopped = false
    let stream: MediaStream | undefined
    let timer: number | undefined

    function stop() {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach(track => track.stop())
      video.srcObject = null
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage('Camera access is unavailable. Enter the pairing code manually.')
        return
      }

      try {
        const { default: decode } = await import('jsqr')
        if (stopped) return
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (stopped) return stop()
        video.srcObject = stream
        await video.play()
        if (stopped) return

        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) throw new Error('Canvas unavailable')
        setMessage('')

        function scan() {
          if (stopped) return
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth && video.videoHeight) {
            const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight))
            const width = Math.max(1, Math.round(video.videoWidth * scale))
            const height = Math.max(1, Math.round(video.videoHeight * scale))
            if (canvas.width !== width || canvas.height !== height) {
              canvas.width = width
              canvas.height = height
            }
            context!.drawImage(video, 0, 0, width, height)
            const result = decode(context!.getImageData(0, 0, width, height).data, width, height, { inversionAttempts: 'dontInvert' })
            if (result) {
              const code = pairingCode(result.data)
              if (code) {
                stop()
                onScan(code)
                return
              }
              setMessage('Use the QR shown on the OPOS pairing screen.')
            }
          }
          timer = window.setTimeout(scan, 150)
        }

        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (stopped) return
          stop()
          setMessage('The camera disconnected. Enter the pairing code manually or reopen the scanner.')
        }, { once: true })
        scan()
      } catch (cause) {
        if (stopped) return
        stop()
        setMessage(cause instanceof DOMException && cause.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access or enter the pairing code manually.'
          : 'Couldn’t start the camera. Enter the pairing code manually or reopen the scanner.')
      }
    }

    void start()
    return stop
  }, [onScan])

  return <>
    <div className="relative grid aspect-[4/3] overflow-hidden rounded-lg bg-foreground">
      <video ref={videoRef} muted playsInline className="size-full object-contain" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="aspect-square w-[56%] rounded-lg border-2 border-white/75" />
      </div>
    </div>
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
  </>
}

export function PairingQrScanner({ onCode, disabled }: { onCode: (code: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute top-1/2 right-0.5 -translate-y-1/2" aria-label="Scan pairing QR code" disabled={disabled}>
        <ScanQrCode />
      </Button>
    </DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-24pt)] overflow-y-auto sm:max-w-sm">
      <DialogHeader className="pr-9 text-left">
        <DialogTitle>Scan pairing QR code</DialogTitle>
        <DialogDescription>Point the camera at the QR on the POS pairing screen.</DialogDescription>
      </DialogHeader>
      {open && <CameraPreview onScan={code => { onCode(code); setOpen(false) }} />}
    </DialogContent>
  </Dialog>
}
