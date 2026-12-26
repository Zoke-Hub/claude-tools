// Where this computer keeps what the page tests need: Google Chrome, puppeteer-core and Python (Windows and Mac).
// Set CHROME, PUPPETEER_CORE or PYTHON to use others.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WIN = process.platform === 'win32';
const npx = WIN ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'npm-cache', '_npx') : path.join(os.homedir(), '.npm', '_npx');
const inNpx = () => (fs.existsSync(npx) ? fs.readdirSync(npx) : []).map(d => path.join(npx, d, 'node_modules', 'puppeteer-core')).find(p => fs.existsSync(path.join(p, 'package.json')));

export const CHROME = process.env.CHROME || (WIN ? path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe') : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
export const PUPPETEER = process.env.PUPPETEER_CORE || inNpx() || 'puppeteer-core';
export const PYTHON = process.env.PYTHON || (WIN ? 'python' : 'python3');
