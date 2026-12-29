/**
 * Builds the Windows app and its installer.
 *   npm run package                    out/Torqbook-Setup-x.y.z.exe  (needs makensis)
 *   PLATFORM=linux npm run package     out/Torqbook-linux-x64        (for the desktop test)
 */
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const pkg = json('package.json');
const platform = process.env.PLATFORM ?? 'win32';
const stage = 'out/stage';

fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(`${stage}/electron`, { recursive: true });
for (const dir of ['dist', 'dist-electron']) fs.cpSync(dir, `${stage}/${dir}`, { recursive: true });
for (const file of ['preload.cjs', 'icon.png']) fs.copyFileSync(`electron/${file}`, `${stage}/electron/${file}`);
const { name, productName, version, description, author, type, main } = pkg;
fs.writeFileSync(`${stage}/package.json`, JSON.stringify({ name, productName, version, description, author, type, main }));

const [folder] = await packager({
  dir: stage,
  out: 'out',
  overwrite: true,
  platform,
  arch: 'x64',
  asar: true,
  prune: false,
  icon: 'electron/icon.ico',
  electronVersion: json('node_modules/electron/package.json').version,
  appCopyright: 'Copyright (c) 2026 Emir Karatekin',
  win32metadata: { CompanyName: 'Emir Karatekin', FileDescription: productName, ProductName: productName },
});
fs.rmSync(stage, { recursive: true, force: true });
for (const file of fs.readdirSync(`${folder}/locales`))
  if (!/^(en-US|en-GB|de|pl|ru|tr)\.pak$/.test(file)) fs.rmSync(`${folder}/locales/${file}`);
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md'])
  fs.copyFileSync(file, `${folder}/${file === 'LICENSE' ? 'TORQBOOK-LICENSE.txt' : file}`);
console.log('Ready:', folder);
if (platform === 'win32') {
  execFileSync('makensis', ['-V2', '-NOCD', '-INPUTCHARSET', 'UTF8', `-DVERSION=${version}`, 'electron/installer.nsi'], {
    stdio: 'inherit',
  });
  console.log(`Ready: out/Torqbook-Setup-${version}.exe`);
}
