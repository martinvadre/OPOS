const MAX_JSON_BODY_BYTES = 2500000;

class BodyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function tooLarge() {
  return new BodyError(413, 'Request too large');
}

function invalidJson() {
  return new BodyError(400, 'Invalid JSON');
}

function invalidBody() {
  return new BodyError(400, 'Invalid body');
}

function jsonObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw invalidBody();
  return value;
}

function parseJsonText(value) {
  if (Buffer.byteLength(value) > MAX_JSON_BODY_BYTES) throw tooLarge();
  try {
    return jsonObject(JSON.parse(value || '{}'));
  } catch (error) {
    if (error instanceof BodyError) throw error;
    if (error instanceof SyntaxError) throw invalidJson();
    throw error;
  }
}

function parseJsonBody(value) {
  if (Buffer.isBuffer(value)) {
    if (value.length > MAX_JSON_BODY_BYTES) throw tooLarge();
    return parseJsonText(value.toString('utf8'));
  }
  if (typeof value === 'string') return parseJsonText(value);
  if (value === undefined) return {};
  const parsed = jsonObject(value);
  const encoded = JSON.stringify(parsed);
  if (typeof encoded !== 'string' || Buffer.byteLength(encoded) > MAX_JSON_BODY_BYTES) throw tooLarge();
  return parsed;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      req.pause();
      if (error) reject(error);
      else resolve(value);
    };
    req.on('data', chunk => {
      if (settled) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > MAX_JSON_BODY_BYTES) {
        finish(tooLarge());
        return;
      }
      chunks.push(buffer);
    });
    req.on('end', () => finish(null, size ? Buffer.concat(chunks, size).toString('utf8') : ''));
    req.on('error', error => finish(error));
  });
}

function clientBodyError(error) {
  if (error instanceof BodyError) {
    if (error.status === 413) return { status: 413, error: 'Request too large' };
    if (error.status === 400 && error.message === 'Invalid body') return { status: 400, error: 'Invalid body' };
    if (error.status === 400 && error.message === 'Invalid JSON') return { status: 400, error: 'Invalid JSON' };
  }
  if (error instanceof SyntaxError) return { status: 400, error: 'Invalid JSON' };
  return null;
}

module.exports = { MAX_JSON_BODY_BYTES, parseJsonBody, readRawBody, clientBodyError };
