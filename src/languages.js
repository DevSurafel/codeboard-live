// Languages that can be run through Judge0. Shared by the React client and
// server.js, so it stays CommonJS like Action.js.
// IDs are Judge0 CE language ids: https://ce.judge0.com/languages
const LANGUAGES = {
  cpp: { label: 'C++', judge0Id: 52, extension: 'cpp' },
  c: { label: 'C', judge0Id: 49, extension: 'c' },
  javascript: { label: 'JavaScript', judge0Id: 63, extension: 'js' },
  python: { label: 'Python', judge0Id: 92, extension: 'py' },
  java: { label: 'Java', judge0Id: 62, extension: 'java' },
};

const DEFAULT_LANGUAGE = 'cpp';

const isSupportedLanguage = (key) =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(LANGUAGES, key);

module.exports = { LANGUAGES, DEFAULT_LANGUAGE, isSupportedLanguage };
