import { readFile } from "node:fs/promises";
import path from "node:path";

const PLUGIN_FILES = [
  "manifest.json",
  "popup.html",
  "popup.css",
  "popup.js",
  "extract.js",
  "content.js",
  "icons/icon.png",
] as const;

const INSTALL_TEXT = `Posternia group capture

1. Unzip this folder.
2. Open chrome://extensions
3. Turn on Developer mode.
4. Choose Load unpacked and select the unzipped folder.
5. Pin Posternia group capture, sign in with a publisher or admin account, then open a Facebook group page.
`;

export async function packPluginZip(): Promise<Buffer> {
  const root = await pluginRoot();
  const files = await Promise.all(PLUGIN_FILES.map(async (name) => ({
    name: `posternia-group-capture/${name}`,
    data: await readFile(path.join(root, name)),
  })));
  files.push({ name: "posternia-group-capture/INSTALL.txt", data: Buffer.from(INSTALL_TEXT) });
  return zipStore(files);
}

async function pluginRoot(): Promise<string> {
  const candidates = [
    path.join(process.cwd(), "chrome-plugin"),
    path.join(process.cwd(), "apps/web/chrome-plugin"),
    path.join(process.cwd(), "../extension"),
    path.join(process.cwd(), "apps/extension"),
  ];
  for (const candidate of candidates) {
    try {
      await readFile(path.join(candidate, "manifest.json"));
      return candidate;
    } catch {
      // Try the next packaged location.
    }
  }
  throw new Error("The Chrome plugin files are missing.");
}

function zipStore(files: Array<{ name: string; data: Buffer }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    const localFull = Buffer.concat([local, name, file.data]);
    locals.push(localFull);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(file.data.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += localFull.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, centralDir, end]);
}

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
