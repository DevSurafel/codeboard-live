// Server-side Judge0 client. The API key never reaches the browser.
const { LANGUAGES, isSupportedLanguage } = require('../src/languages');

const toBase64 = (text) => Buffer.from(text || '', 'utf8').toString('base64');
const fromBase64 = (text) => (text ? Buffer.from(text, 'base64').toString('utf8') : '');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Judge0 status ids 1 (In Queue) and 2 (Processing) mean "not finished yet".
const isPending = (status) => !status || status.id === 1 || status.id === 2;

const getConfig = (env = process.env) => {
  const host = env.JUDGE0_HOST || 'judge0-ce.p.rapidapi.com';
  const baseUrl = (env.JUDGE0_URL || `https://${host}`).replace(/\/+$/, '');
  const headers = { 'content-type': 'application/json' };
  if (env.RAPIDAPI_KEY) {
    headers['X-RapidAPI-Key'] = env.RAPIDAPI_KEY;
    headers['X-RapidAPI-Host'] = host;
  }
  // Either a RapidAPI key or a self-hosted JUDGE0_URL is needed.
  const configured = Boolean(env.RAPIDAPI_KEY || env.JUDGE0_URL);
  return { baseUrl, headers, configured };
};

const formatResult = (data) => ({
  status: data.status ? data.status.description : 'Unknown',
  statusId: data.status ? data.status.id : null,
  stdout: fromBase64(data.stdout),
  stderr: fromBase64(data.stderr),
  compileOutput: fromBase64(data.compile_output),
  message: fromBase64(data.message),
  time: data.time || null,
  memory: data.memory || null,
});

async function runCode(
  { language, code, stdin = '' },
  { env = process.env, fetchImpl = globalThis.fetch, pollMs = 1000, maxPolls = 15 } = {}
) {
  if (!isSupportedLanguage(language)) {
    const err = new Error(`Unsupported language: ${language}`);
    err.status = 400;
    throw err;
  }
  const { baseUrl, headers, configured } = getConfig(env);
  if (!configured) {
    const err = new Error('Code execution is not configured. Set RAPIDAPI_KEY or JUDGE0_URL on the server.');
    err.status = 503;
    throw err;
  }

  const fields = 'stdout,stderr,compile_output,message,status,time,memory';
  const submit = await fetchImpl(`${baseUrl}/submissions?base64_encoded=true&wait=false&fields=token`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      language_id: LANGUAGES[language].judge0Id,
      source_code: toBase64(code),
      stdin: toBase64(stdin),
    }),
  });
  if (!submit.ok) {
    const err = new Error(`Judge0 rejected the submission (HTTP ${submit.status})`);
    err.status = 502;
    throw err;
  }
  const { token } = await submit.json();

  for (let attempt = 0; attempt < maxPolls; attempt += 1) {
    const res = await fetchImpl(`${baseUrl}/submissions/${token}?base64_encoded=true&fields=${fields}`, {
      headers,
    });
    if (!res.ok) {
      const err = new Error(`Judge0 result request failed (HTTP ${res.status})`);
      err.status = 502;
      throw err;
    }
    const data = await res.json();
    if (!isPending(data.status)) return formatResult(data);
    await sleep(pollMs);
  }
  const err = new Error('Timed out waiting for Judge0 to finish');
  err.status = 504;
  throw err;
}

module.exports = { runCode, toBase64, fromBase64, getConfig };
