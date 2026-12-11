// Launches Electron with ELECTRON_RUN_AS_NODE cleared. Some hosts (VS Code
// terminals, CI) export it, which makes electron.exe behave as plain Node.
const { spawn } = require('node:child_process');
const electron = require('electron');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

spawn(electron, ['.', ...process.argv.slice(2)], { stdio: 'inherit', env })
  .on('exit', (code) => process.exit(code ?? 0));
