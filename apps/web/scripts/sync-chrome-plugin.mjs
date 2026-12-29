import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(webRoot, "../extension");
const target = path.join(webRoot, "chrome-plugin");
const files = ["manifest.json", "popup.html", "popup.css", "popup.js", "extract.js", "content.js", "icons/icon.png"];

mkdirSync(path.join(target, "icons"), { recursive: true });
for (const file of files) copyFileSync(path.join(source, file), path.join(target, file));
