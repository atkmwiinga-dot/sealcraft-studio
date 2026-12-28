import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = Number(process.env.PORT || 8080);
export const HOST = process.env.HOST || '0.0.0.0';

const dataDir = process.env.DATA_DIR || path.join(ROOT, 'var');
export const VAR_DIR = dataDir;
export const CACHE_DIR = path.join(dataDir, 'cache');
export const PANEL_CACHE = path.join(CACHE_DIR, 'panels');
export const ICON_CACHE = path.join(CACHE_DIR, 'icons');
export const STATIC_CACHE = path.join(CACHE_DIR, 'static');
export const TMP_DIR = path.join(dataDir, 'tmp');

for (const d of [PANEL_CACHE, ICON_CACHE, STATIC_CACHE, TMP_DIR]) fs.mkdirSync(d, { recursive: true });

export const CHROME_PATH = process.env.CHROME_PATH || '';
export const FFMPEG_PATH = process.env.FFMPEG_PATH || '';

export const AI_CONFIG = {
  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5',
  llmBaseUrl: (process.env.LLM_BASE_URL || '').replace(/\/+$/, ''),
  llmApiKey: process.env.LLM_API_KEY || '',
  llmModel: process.env.LLM_MODEL || '',
  // set AI_DISABLE_REMOTE=1 to force the built-in engine (tests, offline)
  disableRemote: process.env.AI_DISABLE_REMOTE === '1'
};

export const VERSION = '1.0.0';
