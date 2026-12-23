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
const productName = "Drevnik '86"
const build = Number(process.env.GITHUB_RUN_ID || 0)
const html = await readFile(path.join(dist, 'Drevnik86.html'))
const manifest = { build, sha256: digest(html) }
await writeFile(path.join(dist, 'Drevnik86.json'), JSON.stringify(manifest))
await mkdir(dir, { recursive: true })
await cp(path.join(import.meta.dirname, 'app'), dir, { recursive: true })
for (const file of ['Drevnik86.html', 'Drevnik86.json']) {
  await cp(path.join(dist, file), path.join(dir, file))
}
await writeFile(
  path.join(dir, 'package.json'),
  JSON.stringify({
    name: 'drevnik-86',
    productName,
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
    name: productName,
    // Retain the installed macOS identity across the rename.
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
    const app = path.join(folder, productName + '.app')
    if (process.platform === 'darwin') {
      execFileSync('codesign', ['--force', '--deep', '--sign', '-', app])
      execFileSync('codesign', ['--verify', '--deep', '--strict', app])
    } else {
      execFileSync('rcodesign', ['sign', app])
    }
  }
  // Preserve framework symlinks and executable bits in the macOS bundle.
  const archive = path.join(dist, 'Drevnik86-' + target + '.zip')
  execFileSync('zip', ['-qry', archive, path.basename(folder)], { cwd: out })
}
