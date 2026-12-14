const net = require('node:net');
const tls = require('node:tls');
const { normalizeEmail } = require('./session-cookie');
const { requestOrigin, verificationLink, verificationText } = require('./email-verification');

const subject = 'Verify your OPOS email';

function consoleDeliveryAllowed() {
  return process.env.NODE_ENV !== 'production' || process.env.POS_PREVIEW === '1';
}

function mailCanDeliver() {
  return Boolean(process.env.SMTP_HOST) || consoleDeliveryAllowed();
}

function smtpSettings() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SMTP port');
  const from = normalizeEmail(process.env.SMTP_FROM || '');
  if (!from) throw new Error('Set SMTP_FROM before sending mail');
  return {
    host,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from,
  };
}

function smtpSession(socket) {
  let buffer = '';
  let pending = null;
  let failed = null;
  const timer = setTimeout(() => fail(new Error('SMTP server timed out')), 15000);
  socket.setTimeout(15000, () => fail(new Error('SMTP server timed out')));
  function tryResolve() {
    const lines = buffer.split('\r\n');
    if (!pending || lines.length < 2 || !/^\d{3} /.test(lines.at(-2))) return;
    const text = buffer;
    buffer = '';
    const resolve = pending.resolve;
    pending = null;
    resolve({ code: Number(lines.at(-2).slice(0, 3)), text });
  }
  socket.on('data', chunk => { buffer += chunk.toString('utf8'); tryResolve(); });
  socket.on('error', fail);
  function fail(error) {
    if (failed) return;
    failed = error;
    clearTimeout(timer);
    pending?.reject(error);
    pending = null;
  }
  function response() {
    if (failed) return Promise.reject(failed);
    return new Promise((resolve, reject) => { pending = { resolve, reject }; tryResolve(); });
  }
  async function command(line, codes) {
    socket.write(`${line}\r\n`);
    const result = await response();
    if (!codes.includes(result.code)) throw new Error(`SMTP refused the message (${result.code})`);
    return result;
  }
  return { response, command, clear: () => clearTimeout(timer) };
}

function connectSmtp(settings) {
  return new Promise((resolve, reject) => {
    const socket = settings.secure
      ? tls.connect({ host: settings.host, port: settings.port, servername: settings.host })
      : net.connect({ host: settings.host, port: settings.port });
    const session = smtpSession(socket);
    socket.once('error', error => reject(error));
    socket.once(settings.secure ? 'secureConnect' : 'connect', () => {
      socket.off('error', reject);
      resolve({ socket, session });
    });
  });
}

async function sendSmtp({ to, from, subject: mailSubject, text, settings }) {
  let { socket, session } = await connectSmtp(settings);
  try {
    const greeting = await session.response();
    if (greeting.code !== 220) throw new Error(`SMTP refused the message (${greeting.code})`);
    let hello = await session.command('EHLO opos.local', [250]);
    if (!settings.secure && /^250[- ].*STARTTLS/im.test(hello.text)) {
      await session.command('STARTTLS', [220]);
      session.clear();
      socket.setTimeout(0);
      socket.removeAllListeners('data');
      socket.removeAllListeners('error');
      socket = await new Promise((resolve, reject) => {
        const secure = tls.connect({ socket, servername: settings.host });
        secure.once('error', reject);
        secure.once('secureConnect', () => resolve(secure));
      });
      session = smtpSession(socket);
      hello = await session.command('EHLO opos.local', [250]);
    }
    if (settings.user) {
      await session.command('AUTH LOGIN', [334]);
      await session.command(Buffer.from(settings.user).toString('base64'), [334]);
      await session.command(Buffer.from(settings.pass).toString('base64'), [235]);
    }
    await session.command(`MAIL FROM:<${from}>`, [250]);
    await session.command(`RCPT TO:<${to}>`, [250, 251]);
    await session.command('DATA', [354]);
    const body = [
      `From: ${from}`,
      `To: ${to}`,
      `Subject: ${mailSubject.replace(/[\r\n]+/g, ' ')}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      '',
      text.replace(/^\./gm, '..').replace(/\n/g, '\r\n'),
      '.',
    ].join('\r\n');
    socket.write(`${body}\r\n`);
    const accepted = await session.response();
    if (accepted.code !== 250) throw new Error(`SMTP refused the message (${accepted.code})`);
    await session.command('QUIT', [221]).catch(() => {});
  } finally {
    session.clear();
    socket.end();
  }
}

async function sendVerificationEmail({ to, link }) {
  const email = normalizeEmail(to);
  if (!email || typeof link !== 'string' || !link.includes('/verify-email?token=')) throw new Error('Cannot send a verification email');
  const text = verificationText(link);
  const settings = smtpSettings();
  if (!settings) {
    if (!consoleDeliveryAllowed()) {
      console.warn('OPOS email verification is not configured.');
      return { delivered: false, transport: 'unconfigured' };
    }
    console.log(`OPOS email verification link: ${link}`);
    return { delivered: true, transport: 'console' };
  }
  await sendSmtp({ to: email, from: settings.from, subject, text, settings });
  return { delivered: true, transport: 'smtp' };
}

async function deliverVerification(req, email, token) {
  const origin = requestOrigin(req);
  if (!origin) {
    console.warn('OPOS email verification is not configured.');
    return { delivered: false, transport: 'unconfigured' };
  }
  return sendVerificationEmail({ to: email, link: verificationLink(origin, token) });
}

module.exports = { sendVerificationEmail, deliverVerification, mailCanDeliver, consoleDeliveryAllowed, subject };
