// Shared headless Chromium instance (frame capture, icon sheets, static screenshots).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { CHROME_PATH } from './config.js';

let browserPromise = null;

function resolveExecutable() {
  const list = [
    CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROME_EXECUTABLE,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  ].filter(Boolean);
  for (const p of list) {
    try {
      if (fs.existsSync(p)) return p;
    } catch { /* ignore */ }
  }
  return '';
}

export async function getBrowser() {
  if (!browserPromise) {
    browserPromise = (async () => {
      const opts = {
        headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none']
      };
      const exe = resolveExecutable();
      if (exe) opts.executablePath = exe;
      const b = await chromium.launch(opts);
      b.on('disconnected', () => {
        browserPromise = null;
      });
      return b;
    })().catch((err) => {
      browserPromise = null;
      throw err;
    });
  }
  return browserPromise;
}

export async function closeBrowser() {
  if (!browserPromise) return;
  try {
    const b = await browserPromise;
    await b.close();
  } catch { /* ignore */ }
  browserPromise = null;
}
