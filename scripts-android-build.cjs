const { spawnSync } = require('node:child_process');
const path = require('node:path');

const isWindows = process.platform === 'win32';
const result = spawnSync(isWindows ? 'gradlew.bat' : './gradlew', ['assembleDebug'], {
  cwd: path.join(__dirname, 'android'),
  stdio: 'inherit',
  shell: isWindows
});

if (result.error) {
  console.error(`Could not start the Android build: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
