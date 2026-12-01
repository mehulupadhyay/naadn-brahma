const { app, BrowserWindow, Menu, ipcMain, session, shell } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const {
  DEFAULT_PORT,
  findAceHome,
  pythonFor,
  launchArgs,
  statusFromLogLine,
  plainProblem,
} = require('./ace-home');

const PORT = Number(process.env.ACESTEP_PORT || DEFAULT_PORT);
const STUDIO_URL = `http://127.0.0.1:${PORT}/`;
const START_TIMEOUT_MS = 8 * 60 * 1000;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('app.naadn.brahma');

let win = null;
let showing = 'none';
let ownedPid = null;
let serverExited = false;
let lastProblem = '';
let bootGen = 0;
let logPath = '';
let status = {
  phase: 'starting',
  message: 'Starting Naadn Brahma…',
  detail: '',
};

function setStatus(next) {
  status = next;
}

function logLine(line) {
  const text = String(line || '').replace(/\r/g, '').trim();
  if (!text) return;
  try {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.appendFileSync(logPath, text + '\n');
  } catch {
    // The window still works if the log file cannot be written.
  }
  const friendly = statusFromLogLine(text);
  if (friendly && status.phase === 'starting') {
    status = { ...status, message: friendly };
  }
  const problem = plainProblem(text);
  if (problem) lastProblem = problem;
}

function isLocalUrl(url) {
  if (url.startsWith('file://')) return true;
  try {
    const parsed = new URL(url);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

function probe() {
  return new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port: PORT, path: '/', method: 'GET', timeout: 4000 },
      (res) => {
        res.destroy();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stopOwnedServer() {
  const pid = ownedPid;
  ownedPid = null;
  if (!pid) return Promise.resolve();
  if (process.platform !== 'win32') {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // The studio process has already exited.
    }
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
    const done = () => resolve();
    killer.on('exit', done);
    killer.on('error', done);
    setTimeout(done, 4000);
  });
}

function startServer(home) {
  serverExited = false;
  lastProblem = '';
  let child;
  try {
    child = spawn(pythonFor(home), launchArgs(PORT), {
      cwd: home,
      env: {
        ...process.env,
        ACESTEP_LM_BACKEND: 'pt',
        PYTHONUNBUFFERED: '1',
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
      },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    logLine(String(error && error.message ? error.message : error));
    return false;
  }
  ownedPid = child.pid;
  const take = (chunk) => {
    for (const line of String(chunk).split(/\n/)) logLine(line);
  };
  child.stdout.on('data', take);
  child.stderr.on('data', take);
  child.on('error', (error) => {
    logLine(String(error && error.message ? error.message : error));
    serverExited = true;
  });
  child.on('exit', (code) => {
    logLine('Studio process exited with code ' + code);
    serverExited = true;
    if (ownedPid === child.pid) ownedPid = null;
  });
  return true;
}

async function showLoading() {
  if (!win || win.isDestroyed()) return;
  if (showing === 'loading') return;
  showing = 'loading';
  await win.loadFile(path.join(__dirname, 'loading.html'));
}

async function showStudio() {
  if (!win || win.isDestroyed()) return;
  showing = 'studio';
  await win.loadURL(STUDIO_URL);
}

async function boot() {
  const gen = ++bootGen;
  await stopOwnedServer();
  if (bootGen !== gen) return;
  serverExited = false;
  lastProblem = '';
  setStatus({
    phase: 'starting',
    message: 'Starting Naadn Brahma…',
    detail: 'The first open loads the music models. This can take a minute.',
  });
  await showLoading();

  const home = findAceHome({ appDir: path.join(__dirname, '..') });
  if (!home) {
    logLine('ACE-Step install not found');
    setStatus({ phase: 'error', message: 'The music studio is not installed on this computer.', detail: 'Set ACESTEP_HOME to your ACE-Step-1.5 folder.' });
    return;
  }
  logLine('Using ' + home);

  if (await probe()) {
    setStatus({ phase: 'starting', message: 'Opening the studio…', detail: '' });
    try {
      await showStudio();
    } catch (error) {
      logLine(String(error && error.message ? error.message : error));
      setStatus({ phase: 'error', message: 'The studio window could not open.', detail: '' });
      showing = 'none';
      await showLoading();
    }
    return;
  }

  if (!startServer(home)) {
    setStatus({ phase: 'error', message: 'The studio could not start.', detail: lastProblem });
    return;
  }

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (bootGen === gen && Date.now() < deadline) {
    if (await probe()) {
      try {
        await showStudio();
      } catch (error) {
        logLine(String(error && error.message ? error.message : error));
        setStatus({ phase: 'error', message: 'The studio window could not open.', detail: '' });
        showing = 'none';
        await showLoading();
      }
      return;
    }
    if (serverExited) {
      if (await probe()) {
        await showStudio();
        return;
      }
      setStatus({
        phase: 'error',
        message: 'The studio stopped while starting.',
        detail: lastProblem,
      });
      return;
    }
    await sleep(1000);
  }
  if (bootGen !== gen) return;
  await stopOwnedServer();
  setStatus({
    phase: 'error',
    message: 'The studio is taking too long to start.',
    detail: lastProblem,
  });
}

function wire(window) {
  window.webContents.on('will-navigate', (event, url) => {
    if (isLocalUrl(url)) return;
    event.preventDefault();
    shell.openExternal(url);
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocalUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          parent: window,
          webPreferences: {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        },
      };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('did-finish-load', () => {
    const url = window.webContents.getURL();
    if (url.startsWith(STUDIO_URL)) {
      showing = 'studio';
      console.log('PAGE ' + url);
    }
  });
  window.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3 || String(url).startsWith('file:')) return;
    logLine('Page failed to load (' + code + '): ' + description);
    setStatus({ phase: 'error', message: 'The studio window could not open.', detail: lastProblem });
    showing = 'none';
    showLoading();
  });
}

function installPermissions() {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const url = (details && details.requestingUrl) || webContents.getURL() || '';
    const allowed = new Set(['media', 'microphone', 'audioCapture', 'clipboard-sanitized-write', 'clipboard-read']);
    callback(isLocalUrl(url) && allowed.has(permission));
  });
}

async function createWindow(studioAlreadyUp) {
  win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 960,
    minHeight: 640,
    title: 'Naadn Brahma',
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  win.on('page-title-updated', (event) => event.preventDefault());
  wire(win);
  win.once('ready-to-show', () => {
    if (win && !win.isDestroyed()) win.show();
  });
  if (studioAlreadyUp) {
    try {
      await showStudio();
      return;
    } catch (error) {
      logLine(String(error && error.message ? error.message : error));
    }
  }
  showing = 'none';
  await showLoading();
  boot();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  ipcMain.handle('status', () => status);
  ipcMain.handle('retry', () => {
    boot();
    return status;
  });

  app.whenReady().then(async () => {
    logPath = path.join(app.getPath('userData'), 'ace-step.log');
    Menu.setApplicationMenu(null);
    installPermissions();
    const studioAlreadyUp = await probe();
    await createWindow(studioAlreadyUp);
  });

  let quitting = false;
  app.on('before-quit', (event) => {
    if (!ownedPid || quitting) return;
    quitting = true;
    event.preventDefault();
    stopOwnedServer().then(() => app.quit());
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
