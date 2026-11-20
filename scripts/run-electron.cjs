const { spawn } = require('node:child_process');
const path = require('node:path');

const electronBin = require('electron');
const projectRoot = path.resolve(__dirname, '..');
const resourcesDir = path.join(projectRoot, 'resources');

const env = {
  ...process.env,
  FONTCONFIG_PATH: resourcesDir,
  FONTCONFIG_FILE: path.join(resourcesDir, 'fonts.conf'),
};

const proc = spawn(electronBin, [projectRoot, '--no-sandbox'], {
  stdio: ['inherit', 'pipe', 'pipe'],
  env,
});

const IGNORE_PATTERN =
  /Fontconfig warning:|GetVSyncParametersIfAvailable\(\) failed|atom_cache\.cc|dbus\/bus\.cc/i;

proc.stdout.on('data', (chunk) => {
  const lines = chunk.toString('utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!line) continue;
    if (!IGNORE_PATTERN.test(line)) {
      process.stdout.write(line + '\n');
    }
  }
});

proc.stderr.on('data', (chunk) => {
  const lines = chunk.toString('utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!line) continue;
    if (!IGNORE_PATTERN.test(line)) {
      process.stderr.write(line + '\n');
    }
  }
});

proc.on('close', (code) => {
  process.exit(code ?? 0);
});
