// Image Flow Studio desktop app (Electron).
//
// Runs the same Express server the web version uses, in-process, and serves
// the built client from it on http://localhost:<port>. The window loads that
// URL, so the VWorld key (registered for "localhost") keeps working.
import { app, BrowserWindow, shell, Menu, dialog } from "electron";
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import dotenv from "dotenv";

const here = path.dirname(fileURLToPath(import.meta.url));
const PREFERRED_PORT = 43117;

if (!app.requestSingleInstanceLock()) app.quit();

// Keys: a .env in the user data folder wins (so keys can be changed without
// rebuilding), then the .env bundled at build time, then server/.env when
// running from source. dotenv never overrides a value already set.
function envCandidates() {
  return [
    path.join(app.getPath("userData"), ".env"),
    path.join(process.resourcesPath || "", "keys.env"),
    path.join(here, "..", "server", ".env"),
  ];
}

function loadEnv() {
  for (const file of envCandidates()) {
    if (file && fs.existsSync(file)) dotenv.config({ path: file, quiet: true });
  }
}

async function startServer() {
  process.env.IFS_DESKTOP = "1";
  const serverEntry = path.join(here, "app", "server", "index.js");
  const { default: server } = await import(pathToFileURL(serverEntry).href);
  const express = (await import("express")).default;

  const dist = path.join(here, "app", "client");
  server.use(express.static(dist));
  server.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(dist, "index.html"));
  });

  const listen = (port) =>
    new Promise((resolve, reject) => {
      const s = server.listen(port, "127.0.0.1", () => resolve(s.address().port));
      s.on("error", reject);
    });

  try {
    return await listen(PREFERRED_PORT);
  } catch (err) {
    if (err.code !== "EADDRINUSE") throw err;
    return await listen(0);
  }
}

let win;

function createWindow(port) {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#0f1115",
    title: "Image Flow Studio",
    icon: path.join(here, "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });

  // Links to other sites open in the normal browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`http://localhost:${port}`)) shell.openExternal(url);
    return { action: "deny" };
  });

  win.loadURL(`http://localhost:${port}/`);
}

function buildMenu() {
  const openEnvFolder = () => {
    const dir = app.getPath("userData");
    const file = path.join(dir, ".env");
    if (!fs.existsSync(file)) {
      const bundled = path.join(process.resourcesPath || "", "keys.env");
      const template = fs.existsSync(bundled)
        ? fs.readFileSync(bundled, "utf8")
        : "GEMINI_API_KEY=\nOPENAI_API_KEY=\nVWORLD_API_KEY=\nREPLICATE_API_TOKEN=\n";
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, template);
    }
    shell.showItemInFolder(file);
    dialog.showMessageBox(win, {
      type: "info",
      message: "API 키 설정",
      detail: `${file}\n\n이 파일에서 키를 바꾼 뒤 앱을 다시 시작하세요.\n(VWORLD_API_KEY는 앱을 다시 빌드해야 반영됩니다.)`,
    });
  };

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "파일",
        submenu: [
          { label: "API 키 설정 파일 열기", click: openEnvFolder },
          { type: "separator" },
          { role: "quit", label: "종료" },
        ],
      },
      {
        label: "보기",
        submenu: [
          { role: "reload", label: "새로고침" },
          { role: "toggleDevTools", label: "개발자 도구" },
          { type: "separator" },
          { role: "resetZoom", label: "확대/축소 초기화" },
          { role: "zoomIn", label: "확대" },
          { role: "zoomOut", label: "축소" },
          { type: "separator" },
          { role: "togglefullscreen", label: "전체 화면" },
        ],
      },
    ])
  );
}

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(async () => {
  try {
    loadEnv();
    const port = await startServer();
    buildMenu();
    createWindow(port);
  } catch (err) {
    dialog.showErrorBox("Image Flow Studio", `시작하지 못했습니다:\n${err.stack || err.message}`);
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());
