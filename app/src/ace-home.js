const fs = require('fs');
const path = require('path');

const DEFAULT_PORT = 7860;

function pythonFor(home, platform = process.platform) {
  if (platform === 'win32') {
    return path.join(home, '.venv', 'Scripts', 'python.exe');
  }
  return path.join(home, '.venv', 'bin', 'python');
}

function installLooksValid(dir, platform = process.platform) {
  if (!dir) return false;
  const pipeline = path.join(dir, 'acestep', 'acestep_v15_pipeline.py');
  return fs.existsSync(pythonFor(dir, platform)) && fs.existsSync(pipeline);
}

function findAceHome({ env = process.env, appDir, platform = process.platform, homeDir } = {}) {
  const list = [];
  if (env.ACESTEP_HOME) list.push(env.ACESTEP_HOME);
  const home = homeDir || env.USERPROFILE || env.HOME;
  if (home) {
    list.push(path.join(home, 'Development', 'ACE-Step-1.5'));
    list.push(path.join(home, 'ACE-Step-1.5'));
  }
  if (appDir) {
    list.push(path.resolve(appDir, '..', 'ACE-Step-1.5'));
    list.push(path.resolve(appDir, '..', '..', 'ACE-Step-1.5'));
  }
  const seen = new Set();
  for (const dir of list) {
    const full = path.resolve(dir);
    if (seen.has(full)) continue;
    seen.add(full);
    if (installLooksValid(full, platform)) return full;
  }
  return null;
}

function launchArgs(port, options = {}) {
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const device = env.ACESTEP_DEVICE || (platform === 'darwin' ? 'auto' : 'cuda');
  const backend = env.ACESTEP_LM_BACKEND || 'pt';
  return [
    '-m', 'acestep.acestep_v15_pipeline',
    '--backend', backend,
    '--device', device,
    '--server-name', '127.0.0.1',
    '--port', String(port),
    '--init_service', 'true',
    '--config_path', env.ACESTEP_CONFIG_PATH || 'acestep-v15-turbo',
    '--lm_model_path', env.ACESTEP_LM_MODEL_PATH || 'acestep-5Hz-lm-1.7B',
  ];
}

function statusFromLogLine(line) {
  const text = String(line || '').trim();
  if (!text) return null;
  if (/Initializing DiT|attention implementation|DiT model initialized/i.test(text)) {
    return 'Loading the music model…';
  }
  if (/Initializing 5Hz|tokenizer|Constrained processor|5Hz LM initialized/i.test(text)) {
    return 'Loading the language model…';
  }
  if (/Creating Gradio|Enabling queue|Launching server/i.test(text)) {
    return 'Opening the studio…';
  }
  if (/Service initialization completed/i.test(text)) {
    return 'Almost ready…';
  }
  return null;
}

function plainProblem(line) {
  const text = String(line || '');
  if (/address already in use|EADDRINUSE|10048/i.test(text)) {
    return 'Something else is already using the studio.';
  }
  if (/out of memory/i.test(text)) {
    return 'The graphics card ran out of memory.';
  }
  if (/CUDA driver|no kernel image|not compiled with CUDA/i.test(text)) {
    return 'The graphics card could not start the music models.';
  }
  if (/No such file or directory|model not found|cannot find/i.test(text)) {
    return 'A music model file is missing.';
  }
  return '';
}

module.exports = {
  DEFAULT_PORT,
  installLooksValid,
  findAceHome,
  pythonFor,
  launchArgs,
  statusFromLogLine,
  plainProblem,
};
