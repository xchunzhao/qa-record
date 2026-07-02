import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import type { DetectedBrowser } from './types.js';

export const CHROMIUM_ARGS = [
  '--start-maximized',
  '--disable-blink-features=AutomationControlled',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-features=EdgeFirstRun,msImplicitSignin,ImplicitSignInExtensionInstallation',
  '--disable-fre',
];

export const IGNORE_DEFAULT_ARGS = ['--enable-automation', '--no-sandbox'];

type Table = Record<string, Partial<Record<'chrome' | 'msedge', string[]>>>;

const CANDIDATES: Table = {
  darwin: {
    chrome: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    msedge: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  },
  win32: {
    chrome: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
    ],
    msedge: [
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ],
  },
  linux: {
    chrome: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
    msedge: ['/usr/bin/microsoft-edge'],
  },
};

export function detectBrowser(prefer?: 'chrome' | 'msedge'): DetectedBrowser | null {
  const table = CANDIDATES[process.platform] || {};
  const exists = (p: string): boolean => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  };
  const first = (paths?: string[]): string | undefined => (paths || []).find(exists);

  const find = (ch: 'chrome' | 'msedge'): DetectedBrowser | null => {
    const p = first(table[ch]);
    if (!p) return null;
    return {
      channel: ch,
      executablePath: p,
      label: ch === 'chrome' ? 'Google Chrome' : 'Microsoft Edge',
    };
  };

  // 用户 config 里指定了就优先找那个
  if (prefer) {
    const hit = find(prefer);
    if (hit) return hit;
  }
  return find('chrome') || find('msedge');
}
