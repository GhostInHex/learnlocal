const { spawn } = require('child_process');
const path = require('path');

const electronDist = (() => {
  if (process.platform === 'win32') return path.join(__dirname, 'node_modules', 'electron', 'dist', 'electron.exe');
  if (process.platform === 'darwin') return path.join(__dirname, 'node_modules', 'electron', 'dist', 'Electron.app', 'Contents', 'MacOS', 'Electron');
  return path.join(__dirname, 'node_modules', 'electron', 'dist', 'electron');
})();
const electronExe = electronDist;
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronExe, ['.'], {
  cwd: __dirname,
  env,
  detached: true,
  stdio: 'ignore'
});

child.unref();
console.log('Electron launched with PID:', child.pid);
