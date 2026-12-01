const { spawn } = require('child_process');
const path = require('path');

const electronExe = path.join(__dirname, 'node_modules', 'electron', 'dist', 'electron.exe');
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
