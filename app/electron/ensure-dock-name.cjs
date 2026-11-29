const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const APP_NAME = 'Polymatica';
const BUNDLE_ID = 'com.polymatica.ai';
const LEGACY_APP_NAMES = ['Daedalus', 'Polymatica AI'];
// Bump when the clone's patched metadata changes, so an existing clone is rebuilt.
const PATCH_REV = '4';

// The Dock label is the .app bundle's name. `app.setName()` only changes the
// process and menu name, and `electron .` launches Electron.app, so the tile
// stays "Electron". Print the path of a Polymatica.app clone to stdout.
function main() {
  const electronExecutable = require('electron');
  if (process.platform !== 'darwin') {
    process.stdout.write(`${electronExecutable}\n`);
    return;
  }

  const source = path.resolve(electronExecutable, '..', '..', '..');
  const dest = path.join(path.dirname(source), `${APP_NAME}.app`);
  for (const legacy of LEGACY_APP_NAMES) {
    const legacyBundle = path.join(path.dirname(source), `${legacy}.app`);
    if (legacyBundle !== dest) fs.rmSync(legacyBundle, { recursive: true, force: true });
  }
  restoreStockElectron(source);
  if (needsRebuild(electronExecutable, dest)) {
    rebuild(source, dest, electronExecutable);
  }

  const bin = path.join(dest, 'Contents', 'MacOS', 'Electron');
  if (!fs.existsSync(bin)) throw new Error(`Polymatica executable missing: ${bin}`);
  process.stdout.write(`${bin}\n`);
}

function plistValue(plist, key) {
  return execFileSync('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, plist], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

function restoreStockElectron(source) {
  const plist = path.join(source, 'Contents', 'Info.plist');
  if (!fs.existsSync(plist)) return;
  const buddy = '/usr/libexec/PlistBuddy';
  for (const key of ['CFBundleDisplayName', 'CFBundleName']) {
    try {
      const current = plistValue(plist, key);
      if (current === APP_NAME || LEGACY_APP_NAMES.includes(current)) {
        execFileSync(buddy, ['-c', `Set :${key} Electron`, plist], { stdio: 'ignore' });
      }
    } catch {
      /* stock plist key missing */
    }
  }

  const resources = path.join(source, 'Contents', 'Resources');
  if (!fs.existsSync(resources)) return;
  const ours = localizedStringsBody();
  for (const entry of fs.readdirSync(resources)) {
    if (!entry.endsWith('.lproj')) continue;
    const stringsPath = path.join(resources, entry, 'InfoPlist.strings');
    if (!fs.existsSync(stringsPath)) continue;
    const current = fs.readFileSync(stringsPath);
    const branded = [ours, ...LEGACY_APP_NAMES.map((name) => localizedStringsBody(name))];
    if (branded.some((body) => current.equals(body))) fs.unlinkSync(stringsPath);
  }
}

function needsRebuild(electronExecutable, dest) {
  const stampPath = stampFile(dest);
  if (!fs.existsSync(dest) || !fs.existsSync(stampPath)) return true;
  return fs.readFileSync(stampPath, 'utf8') !== stampValue(electronExecutable);
}

function rebuild(source, dest, electronExecutable) {
  fs.rmSync(dest, { recursive: true, force: true });
  try {
    execFileSync('cp', ['-cR', source, dest]);
  } catch {
    execFileSync('cp', ['-R', source, dest]);
  }
  patchClone(dest);
  execFileSync('codesign', ['--force', '--sign', '-', dest], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  fs.writeFileSync(stampFile(dest), stampValue(electronExecutable));
}

function patchClone(dest) {
  const plist = path.join(dest, 'Contents', 'Info.plist');
  const buddy = '/usr/libexec/PlistBuddy';
  setPlist(buddy, plist, 'CFBundleDisplayName', APP_NAME);
  setPlist(buddy, plist, 'CFBundleName', APP_NAME);
  setPlist(buddy, plist, 'CFBundleIdentifier', BUNDLE_ID);
  try {
    execFileSync(buddy, ['-c', 'Print :CFBundleDevelopmentRegion', plist], { stdio: 'ignore' });
  } catch {
    execFileSync(buddy, ['-c', 'Add :CFBundleDevelopmentRegion string en', plist]);
  }

  const resources = path.join(dest, 'Contents', 'Resources');
  const encoded = localizedStringsBody();
  for (const entry of fs.readdirSync(resources)) {
    if (!entry.endsWith('.lproj')) continue;
    const dir = path.join(resources, entry);
    if (!fs.statSync(dir).isDirectory()) continue;
    fs.writeFileSync(path.join(dir, 'InfoPlist.strings'), encoded);
  }
  execFileSync('plutil', ['-lint', path.join(resources, 'en.lproj', 'InfoPlist.strings')], {
    stdio: 'ignore',
  });
  execFileSync('touch', [dest]);
}

function setPlist(buddy, plist, key, value) {
  const quoted = value.replaceAll('"', '\\"');
  try {
    execFileSync(buddy, ['-c', `Print :${key}`, plist], { stdio: 'ignore' });
    execFileSync(buddy, ['-c', `Set :${key} "${quoted}"`, plist]);
  } catch {
    execFileSync(buddy, ['-c', `Add :${key} string "${quoted}"`, plist]);
  }
}

function localizedStringsBody(name = APP_NAME) {
  const source = `CFBundleDisplayName = "${name}";\n` + `CFBundleName = "${name}";\n`;
  return Buffer.from(`\uFEFF${source}`, 'utf16le');
}

function stampFile(dest) {
  return path.join(path.dirname(dest), '.daedalus-dock-stamp');
}

function stampValue(electronExecutable) {
  const version = require('electron/package.json').version;
  const stat = fs.statSync(electronExecutable);
  return `${PATCH_REV}:${version}:${stat.size}:${Math.trunc(stat.mtimeMs)}`;
}

main();
