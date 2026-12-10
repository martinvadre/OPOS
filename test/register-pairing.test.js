const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const os = require('node:os')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')

test('pairing pages keep pinch zoom, a heading, and search metadata', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
  const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)
  assert.ok(viewport)
  assert.match(viewport[1], /width=device-width/)
  assert.doesNotMatch(viewport[1], /user-scalable|maximum-scale/)
  assert.match(html, /<meta name="description" content="OPOS is a point of sale for your shop\.[^"]+"/)
  assert.match(html, /<meta property="og:title" content="OPOS"/)
  assert.match(html, /<meta property="og:description" content="[^"]+"/)
  assert.match(html, /<meta property="og:type" content="website"/)
  assert.match(html, /<meta property="og:url" content="https:\/\/opos\.vercel\.app\/"/)
  assert.match(html, /<meta property="og:image" content="https:\/\/opos\.vercel\.app\/assets\/opos-live-icon-512\.png\?v=3"/)
  const main = fs.readFileSync(path.join(root, 'src/main.tsx'), 'utf8')
  assert.equal(main.includes('gesturestart'), false)
  assert.equal(main.includes('user-scalable'), false)
  const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8')
  assert.equal(css.includes('pan-x pan-y'), false)
  const screen = fs.readFileSync(path.join(root, 'src/register-access.tsx'), 'utf8')
  assert.match(screen, /<h1[^>]*>Link this device<\/h1>/)
  assert.match(screen, /aspect-square w-\[180pt\]/)
  assert.match(screen, /min-h-\[44pt\][\s\S]*Approve on this browser/)
  assert.match(screen, /href="\/manage"/)
  assert.match(screen, /Shop owner\? Sign in or create an account/)
  const robots = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8')
  assert.match(robots, /Sitemap: https:\/\/opos\.vercel\.app\/sitemap\.xml/)
  const sitemap = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8')
  assert.match(sitemap, /https:\/\/opos\.vercel\.app\/pos/)
  assert.match(sitemap, /https:\/\/opos\.vercel\.app\/manage/)
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'))
  assert.ok(vercel.headers.some(item => item.source === '/robots.txt'))
  assert.ok(vercel.headers.some(item => item.source === '/sitemap.xml'))
  assert.equal(vercel.rewrites.some(item => item.source === '/robots.txt' || item.source === '/sitemap.xml'), false)
})

test('owner login, device pairing, approval, and unlock keep working', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-pair-'))
  const port = 33000 + Math.floor(Math.random() * 20000)
  const setup = spawn(process.execPath, ['server.js', '--set-password'], { cwd: root, env: { ...process.env, POS_DATA_DIR: dir }, stdio: ['pipe', 'ignore', 'inherit'] })
  setup.stdin.end('test-password-123')
  await new Promise((resolve, reject) => setup.on('exit', code => code === 0 ? resolve() : reject(new Error('Password setup failed'))))
  const child = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, POS_DATA_DIR: dir, PORT: String(port) }, stdio: 'ignore' })
  const base = `http://127.0.0.1:${port}`
  const cookies = new Map()
  const call = async (route, method = 'GET', payload, names) => {
    const cookie = [...cookies].filter(([name]) => !names || names.includes(name)).map(([name, value]) => `${name}=${value}`).join('; ')
    const response = await fetch(`${base}/api/${route}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: payload && JSON.stringify(payload),
    })
    for (const header of response.headers.getSetCookie?.() || []) {
      const [pair] = header.split(';')
      const [name, value] = pair.split('=')
      if (value) cookies.set(name, value)
    }
    const data = await response.json()
    return { status: response.status, data }
  }
  try {
    for (let i = 0; i < 100; i++) {
      try { await fetch(base); break } catch { await new Promise(resolve => setTimeout(resolve, 20)) }
    }
    assert.equal((await call('login', 'POST', { username: 'admin', password: 'wrong-password' })).status, 401)
    assert.equal((await call('login', 'POST', { username: 'admin', password: 'test-password-123' })).status, 200)
    assert.equal((await call('session')).status, 200)
    const pair = await call('register/pair', 'POST', {})
    assert.equal(pair.status, 200)
    assert.equal(pair.data.paired, false)
    assert.match(pair.data.code, /^[A-F0-9]{10}$/)
    assert.match(pair.data.qr, /^data:image\/png;base64,/)
    assert.equal((await call('register/status', 'GET', undefined, ['opos_device'])).data.code, pair.data.code)
    assert.equal((await call('registers/approve', 'POST', { code: 'not-a-code', branchId: 'main', pin: '1234' })).status, 404)
    assert.equal((await call('registers/approve', 'POST', { code: pair.data.code, branchId: 'main', pin: '1234', role: 'cashier' })).status, 200)
    assert.equal((await call('register/status', 'GET', undefined, ['opos_device'])).data.paired, true)
    assert.equal((await call('register/unlock', 'POST', { pin: '0000' }, ['opos_device'])).status, 403)
    assert.equal((await call('register/state', 'GET', undefined, ['opos_device', 'opos_checkout'])).status, 401)
    const unlocked = await call('register/unlock', 'POST', { pin: '1234' }, ['opos_device'])
    assert.equal(unlocked.status, 200)
    const state = await call('register/state', 'GET', undefined, ['opos_device', 'opos_checkout'])
    assert.equal(state.status, 200)
    assert.equal(state.data.branchId, 'main')
    const robots = await fetch(`${base}/robots.txt`)
    const sitemap = await fetch(`${base}/sitemap.xml`)
    const page = await fetch(`${base}/pos`)
    assert.equal(robots.status, 200)
    assert.match(robots.headers.get('content-type'), /^text\/plain/)
    assert.match(await robots.text(), /Sitemap: https:\/\/opos\.vercel\.app\/sitemap\.xml/)
    assert.equal(sitemap.status, 200)
    assert.match(sitemap.headers.get('content-type'), /^application\/xml/)
    assert.match(await sitemap.text(), /https:\/\/opos\.vercel\.app\/manage/)
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.match(html, /name="description"/)
    assert.match(html, /property="og:title"/)
    assert.doesNotMatch(html, /user-scalable|maximum-scale/)
  } finally {
    child.kill()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
