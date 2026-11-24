const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const APP_NAME = 'Polymatica AI';

// The Dock label is the macOS bundle name. `app.setName()` does not change it,
// and `electron .` launches the Electron.app shipped in node_modules.
function main() {
  if (process.platform !== 'darwin') return;

  const electronExecutable = require('electron');
  const bundle = path.resolve(electronExecutable, '..', '..', '..');
  const plist = path.join(bundle, 'Contents', 'Info.plist');
  if (!fs.existsSync(plist)) {
    console.warn('Electron Info.plist not found:', plist);
    return;
  }

  const buddy = '/usr/libexec/PlistBuddy';
  for (const key of ['CFBundleDisplayName', 'CFBundleName']) {
    const current = execFileSync(buddy, ['-c', `Print :${key}`, plist], {
      encoding: 'utf8',
    }).trim();
    if (current !== APP_NAME) {
      const quoted = APP_NAME.replaceAll('"', '\\"');
      execFileSync(buddy, ['-c', `Set :${key} "${quoted}"`, plist]);
    }
  }

  execFileSync('touch', [bundle]);
  const lsregister =
    '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';
  if (fs.existsSync(lsregister)) {
    execFileSync(lsregister, ['-f', bundle], { stdio: 'ignore' });
  }
}

main();
