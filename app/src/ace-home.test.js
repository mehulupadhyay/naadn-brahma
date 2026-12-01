const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { findAceHome, pythonFor, statusFromLogLine, plainProblem, launchArgs } = require('./ace-home');

function fakeInstall(root, platform) {
  const home = path.join(root, 'ACE-Step-1.5');
  fs.mkdirSync(path.dirname(pythonFor(home, platform)), { recursive: true });
  fs.mkdirSync(path.join(home, 'acestep'), { recursive: true });
  fs.writeFileSync(pythonFor(home, platform), '');
  fs.writeFileSync(path.join(home, 'acestep', 'acestep_v15_pipeline.py'), '');
  return home;
}

test('findAceHome accepts a Windows install', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'naadn-'));
  const home = fakeInstall(root, 'win32');
  const found = findAceHome({
    env: { ACESTEP_HOME: home },
    platform: 'win32',
    appDir: root,
  });
  assert.equal(found, path.resolve(home));
  assert.equal(pythonFor(found, 'win32').endsWith(path.join('.venv', 'Scripts', 'python.exe')), true);
});

test('findAceHome accepts a macOS or Linux install', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'naadn-'));
  const home = fakeInstall(path.join(root, 'Development'), 'linux');
  const found = findAceHome({
    env: { ACESTEP_HOME: path.join(root, 'missing') },
    homeDir: root,
    platform: 'linux',
    appDir: path.join(root, 'naadn-brahma', 'app'),
  });
  assert.equal(found, path.resolve(home));
  assert.equal(pythonFor(found, 'darwin').endsWith(path.join('.venv', 'bin', 'python')), true);
});

test('findAceHome skips a folder that is not an ACE-Step checkout', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'naadn-'));
  fs.mkdirSync(path.join(root, 'empty'), { recursive: true });
  assert.equal(findAceHome({ env: { ACESTEP_HOME: path.join(root, 'empty') }, platform: 'linux' }), null);
});

test('startup log lines become plain language', () => {
  assert.equal(statusFromLogLine('Initializing DiT model: acestep-v15-turbo on cuda...'), 'Loading the music model…');
  assert.equal(statusFromLogLine('loading 5Hz LM tokenizer...'), 'Loading the language model…');
  assert.equal(statusFromLogLine('Launching server on 127.0.0.1:7860...'), 'Opening the studio…');
  assert.equal(statusFromLogLine('Service initialization completed successfully!'), 'Almost ready…');
  assert.equal(statusFromLogLine('hello'), null);
});

test('problems stay short and do not quote a traceback', () => {
  assert.match(plainProblem('OSError: [WinError 10048] address already in use'), /already using/);
  assert.match(plainProblem('CUDA out of memory'), /ran out of memory/);
  assert.equal(plainProblem('all good'), '');
});

test('launch args follow the platform and stay on the local studio', () => {
  const windows = launchArgs(7860, { platform: 'win32', env: {} });
  const mac = launchArgs(7860, { platform: 'darwin', env: {} });
  const forced = launchArgs(7860, { platform: 'linux', env: { ACESTEP_DEVICE: 'cpu', ACESTEP_LM_BACKEND: 'pt' } });
  assert.equal(windows[windows.indexOf('--device') + 1], 'cuda');
  assert.equal(windows[windows.indexOf('--backend') + 1], 'pt');
  assert.equal(mac[mac.indexOf('--device') + 1], 'auto');
  assert.equal(forced[forced.indexOf('--device') + 1], 'cpu');
  assert.equal(windows[windows.indexOf('--server-name') + 1], '127.0.0.1');
});
