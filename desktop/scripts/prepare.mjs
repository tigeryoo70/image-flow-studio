// Builds the client and gathers everything the desktop app ships into
// desktop/app/: the built client, the server entry, and server/.env (which
// becomes a bundled resource, never committed).
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(desktop, "..");
const out = path.join(desktop, "app");

execSync("npm run build --prefix client", { cwd: root, stdio: "inherit" });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "server"), { recursive: true });
fs.cpSync(path.join(root, "client", "dist"), path.join(out, "client"), { recursive: true });
fs.copyFileSync(path.join(root, "server", "index.js"), path.join(out, "server", "index.js"));
// The server file is ESM ("import ..."); mark its folder as such.
fs.writeFileSync(path.join(out, "server", "package.json"), JSON.stringify({ type: "module" }));

const env = path.join(root, "server", ".env");
if (fs.existsSync(env)) fs.copyFileSync(env, path.join(out, "keys.env"));
else console.warn("[prepare] server/.env not found — the app will start without API keys.");

console.log("[prepare] desktop/app ready");
