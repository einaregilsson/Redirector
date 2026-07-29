import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createChromeMock } from './chrome-mock.js';

const repoRoot = path.resolve(import.meta.dirname, '../..');

export function loadBackground({ storage = {}, userAgent = 'Mozilla/5.0 Firefox/120.0' } = {}) {
  const chrome = createChromeMock(storage);
  const sandbox = {
    chrome,
    navigator: { userAgent },
    window: {
      matchMedia: () => ({ matches: false, onchange: null })
    },
    console: {
      log() {},
      error() {},
      warn() {}
    },
    setTimeout,
    clearTimeout,
    Date,
    RegExp,
    JSON,
    encodeURIComponent,
    unescape,
    atob,
    exports: {}
  };

  sandbox.global = sandbox;
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox);
  for (const file of ['js/redirect.js', 'js/background.js']) {
    const code = fs.readFileSync(path.join(repoRoot, file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }

  return context;
}
