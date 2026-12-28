// Resolve a local Chromium-family executable (same order as server/browser.js) so scripts work without `playwright install`.
import fs from 'node:fs';
import { chromium } from 'playwright';

export function resolveExecutable() {
  const list = [
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROME_EXECUTABLE,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  ].filter(Boolean);
  for (const p of list) {
    try { if (fs.existsSync(p)) return p; } catch { /* ignore */ }
  }
  return '';
}

export async function launch(opts = {}) {
  const exe = resolveExecutable();
  return chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}), ...opts });
}
