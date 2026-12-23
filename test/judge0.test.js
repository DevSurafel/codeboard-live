const test = require('node:test');
const assert = require('node:assert/strict');
const { runCode, toBase64, fromBase64, getConfig } = require('../server/judge0');

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

test('base64 helpers round-trip UTF-8', () => {
  const text = 'print("héllo ✓")';
  assert.equal(fromBase64(toBase64(text)), text);
});

test('getConfig only sends RapidAPI headers when a key is set', () => {
  assert.equal(getConfig({}).configured, false);
  const cfg = getConfig({ RAPIDAPI_KEY: 'k' });
  assert.equal(cfg.configured, true);
  assert.equal(cfg.headers['X-RapidAPI-Key'], 'k');
  const self = getConfig({ JUDGE0_URL: 'http://judge0:2358/' });
  assert.equal(self.baseUrl, 'http://judge0:2358');
  assert.equal(self.headers['X-RapidAPI-Key'], undefined);
});

test('runCode submits, polls until finished and decodes output', async () => {
  const calls = [];
  const responses = [
    jsonResponse({ token: 'abc' }),
    jsonResponse({ status: { id: 2, description: 'Processing' } }),
    jsonResponse({ status: { id: 3, description: 'Accepted' }, stdout: toBase64('42\n'), time: '0.01', memory: 900 }),
  ];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    return responses.shift();
  };
  const result = await runCode(
    { language: 'python', code: 'print(42)', stdin: '' },
    { env: { RAPIDAPI_KEY: 'k' }, fetchImpl, pollMs: 1 }
  );
  assert.equal(result.stdout, '42\n');
  assert.equal(result.status, 'Accepted');
  assert.equal(calls.length, 3);
  const body = JSON.parse(calls[0].opts.body);
  assert.equal(body.language_id, 92);
  assert.equal(fromBase64(body.source_code), 'print(42)');
});

test('runCode rejects unknown languages and missing configuration', async () => {
  await assert.rejects(runCode({ language: 'cobol', code: 'x' }, { env: { RAPIDAPI_KEY: 'k' } }), { status: 400 });
  await assert.rejects(runCode({ language: 'c', code: 'x' }, { env: {} }), { status: 503 });
});
