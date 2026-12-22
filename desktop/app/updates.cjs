const { createHash } = require('node:crypto')
const { mkdir, readFile, rename, writeFile } = require('node:fs/promises')
const path = require('node:path')

const release = 'https://github.com/DJMbenga1/Idea/releases/latest/download/'
const maxSize = 64 * 1024 * 1024
const digest = (data) => createHash('sha256').update(data).digest('hex')

function valid(manifest, current) {
  return (
    Number.isSafeInteger(manifest?.build) &&
    manifest.build > current &&
    typeof manifest.sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(manifest.sha256)
  )
}

// A single file keeps the build number and its game in sync across crashes.
async function loadGame(dir, bundled) {
  try {
    const file = await readFile(path.join(dir, 'game.cache'))
    const split = file.indexOf(10)
    const manifest = JSON.parse(file.subarray(0, split).toString())
    const html = file.subarray(split + 1)
    if (valid(manifest, bundled.build) && digest(html) === manifest.sha256) {
      return { ...manifest, html }
    }
  } catch {
    // First launch, cleared cache or interrupted write. The bundle works offline.
  }
  return bundled
}

async function download(request, name, limit) {
  const response = await request(release + name, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Download failed with HTTP ' + response.status)
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw new Error('Update too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function stageUpdate(dir, current, request = fetch) {
  const manifest = JSON.parse((await download(request, 'Blackridge.json', 4096)).toString())
  if (!valid(manifest, current.build)) return
  const { build, sha256 } = manifest
  const html =
    sha256 === current.sha256 ? current.html : await download(request, 'Blackridge.html', maxSize)
  if (!html.length || digest(html) !== sha256) throw new Error('Game checksum mismatch')

  await mkdir(dir, { recursive: true })
  const pending = path.join(dir, 'game.pending')
  const header = Buffer.from(JSON.stringify({ build, sha256 }) + '\n')
  await writeFile(pending, Buffer.concat([header, html]))
  await rename(pending, path.join(dir, 'game.cache'))
}

module.exports = { digest, loadGame, stageUpdate }
