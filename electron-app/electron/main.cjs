'use strict';

const { app, BrowserWindow, Menu, dialog, session, shell } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// Bundled tools (ffmpeg, whisper.cpp + model) and the server config live in
// resources/ next to the app (or ./resources when running unpackaged).
const RESOURCES = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'resources');
const BIN = path.join(RESOURCES, 'bin');
const APP_ROOT = path.join(__dirname, '..');

// The renderer's localStorage (which holds the sign-in session) is keyed by
// origin, and the origin includes the port. A stable preferred port keeps the
// user signed in between launches; if it is taken we fall back to a random one.
const PREFERRED_LOCAL_PORT = 47615;

let localServer = null;
let mainWindow = null;

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
};

// Precedence: environment > per-user config.json > config written at build time.
// Edit %APPDATA%\AL Video Converter\config.json to point a machine at another server.
const resolveServerUrl = () => {
  const url =
    process.env.AL_SERVER_URL ||
    readJson(path.join(app.getPath('userData'), 'config.json')).serverUrl ||
    readJson(path.join(RESOURCES, 'server.config.json')).serverUrl;

  if (!url) {
    throw new Error(
      'No server address is configured.\nSet "serverUrl" in server.config.json or in\n' +
        path.join(app.getPath('userData'), 'config.json')
    );
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`The configured server address is not a valid URL: ${url}`);
  }
  // Credentials and TTS keys travel to/from this server: require TLS except for loopback dev.
  const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !isLoopback) {
    throw new Error(`The server address must use https:// (got ${parsed.protocol}//${parsed.hostname}).`);
  }
  return parsed.origin;
};

const toolPaths = () => ({
  AL_FFMPEG: path.join(BIN, 'ffmpeg.exe'),
  AL_FFPROBE: path.join(BIN, 'ffprobe.exe'),
  AL_WHISPER_EXE: path.join(BIN, 'whisper', 'whisper-cli.exe'),
  AL_WHISPER_MODEL: path.join(BIN, 'models', 'ggml-base.bin'),
});

const assertToolsPresent = (tools) => {
  const missing = Object.values(tools).filter((p) => !fs.existsSync(p));
  if (missing.length) {
    throw new Error(`Required components are missing:\n${missing.join('\n')}`);
  }
};

async function startBackend() {
  // All relative paths in the backend (uploads/, outputs/, temp/, projects.json)
  // resolve inside a per-user workspace, never inside the install folder.
  const workspace = path.join(app.getPath('userData'), 'workspace');
  fs.mkdirSync(workspace, { recursive: true });
  process.chdir(workspace);

  const tools = toolPaths();
  assertToolsPresent(tools);
  Object.assign(process.env, tools, {
    AL_SERVER_URL: resolveServerUrl(),
    NODE_ENV: 'production',
  });

  const appToken = crypto.randomBytes(32).toString('hex');
  const entry = pathToFileURL(path.join(APP_ROOT, 'local-backend', 'src', 'index.js')).href;
  const { startLocalServer } = await import(entry);
  const { server, port } = await startLocalServer({
    appToken,
    staticDir: path.join(APP_ROOT, 'dist'),
    preferredPort: PREFERRED_LOCAL_PORT,
  });
  localServer = server;

  // Only requests from this app's own window carry the token; the local API
  // rejects everything else (other programs, browsers).
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [`http://127.0.0.1:${port}/*`] },
    (details, callback) => {
      details.requestHeaders['X-App-Token'] = appToken;
      callback({ requestHeaders: details.requestHeaders });
    }
  );

  return `http://127.0.0.1:${port}`;
}

function createWindow(origin) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'AL Video Converter',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    icon: path.join(APP_ROOT, 'build', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
    },
  });

  if (app.isPackaged) Menu.setApplicationMenu(null);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(origin);
}

// Applies to every web contents the app ever creates, not just the main window.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!url.startsWith('http://127.0.0.1:')) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      // The renderer never needs camera/mic/notification/etc. access.
      session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      createWindow(await startBackend());
    } catch (err) {
      console.error(err);
      dialog.showErrorBox('AL Video Converter could not start', String(err.message || err));
      app.quit();
    }
  });

  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    if (localServer) localServer.close();
  });
}
