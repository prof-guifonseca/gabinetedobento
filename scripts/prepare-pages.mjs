import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const clientDir = resolve(root, "dist/client");
const workerDir = resolve(root, "dist/gabinetedobento");
const workerFile = resolve(workerDir, "index.js");
const pagesDir = resolve(root, "dist/pages");

if (!existsSync(clientDir)) {
  throw new Error("dist/client não encontrado. Rode `npm run build` primeiro.");
}
if (!existsSync(workerFile)) {
  throw new Error("dist/gabinetedobento/index.js não encontrado. Rode `npm run build` primeiro.");
}

rmSync(pagesDir, { recursive: true, force: true });
mkdirSync(pagesDir, { recursive: true });
cpSync(clientDir, pagesDir, { recursive: true });

for (const sensitiveFile of [
  resolve(pagesDir, ".assetsignore"),
  resolve(pagesDir, ".dev.vars"),
  resolve(workerDir, ".dev.vars"),
]) {
  if (existsSync(sensitiveFile)) {
    rmSync(sensitiveFile, { force: true });
  }
}

cpSync(workerFile, resolve(pagesDir, "_worker.js"));

writeFileSync(
  resolve(pagesDir, "_routes.json"),
  `${JSON.stringify({ version: 1, include: ["/api/*"], exclude: [] }, null, 2)}\n`,
  "utf8"
);

console.log("[prepare-pages] Pacote pronto em dist/pages/ (client + _worker.js + _routes.json)");
