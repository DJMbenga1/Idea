import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { digest } from './app/updates.cjs'

const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist')
const dir = path.join(dist, 'app')
const out = path.join(dist, 'desktop')
const { version } = JSON.parse(await readFile(path.join(root, 'package.json')))
const build = Number(process.env.GITHUB_RUN_ID || 0)
const html = await readFile(path.join(dist, 'Blackridge.html'))
const manifest = { build, sha256: digest(html) }
await writeFile(path.join(dist, 'Blackridge.json'), JSON.stringify(manifest))
await mkdir(dir, { recursive: true })
await cp(path.join(import.meta.dirname, 'app'), dir, { recursive: true })
for (const file of ['Blackridge.html', 'Blackridge.json']) {
  await cp(path.join(dist, file), path.join(dir, file))
}
await writeFile(
  path.join(dir, 'package.json'),
  JSON.stringify({
    name: 'blackridge',
    productName: 'Blackridge',
    author: 'DJMbenga1',
    version,
    main: 'main.cjs',
  }),
)

for (const [platform, arch, target] of [
  ['darwin', 'arm64', 'Mac-Apple-Silicon'],
  ['win32', 'x64', 'Windows-x64'],
]) {
  const [folder] = await packager({
    dir,
    out,
    platform,
    arch,
    name: 'Blackridge',
    appBundleId: 'com.github.djmbenga1.blackridge',
    appVersion: version.split('+')[0],
    electronVersion: '45.8.2',
    electronZipDir: process.env.ELECTRON_ZIP_DIR,
    icon: path.join(import.meta.dirname, 'crest'),
    asar: true,
    prune: false,
    overwrite: true,
  })
  if (platform === 'darwin') {
    const app = path.join(folder, 'Blackridge.app')
    if (process.platform === 'darwin') {
      execFileSync('codesign', ['--force', '--deep', '--sign', '-', app])
      execFileSync('codesign', ['--verify', '--deep', '--strict', app])
    } else {
      execFileSync('rcodesign', ['sign', app])
    }
  }
  // Preserve framework symlinks and executable bits in the macOS bundle.
  const archive = path.join(dist, 'Blackridge-' + target + '.zip')
  execFileSync('zip', ['-qry', archive, path.basename(folder)], { cwd: out })
}
