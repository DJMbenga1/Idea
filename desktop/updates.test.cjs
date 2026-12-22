const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtemp, rm, writeFile } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { digest, loadGame, stageUpdate } = require('./app/updates.cjs')

function game(build, text) {
  const html = Buffer.from(text)
  return { build, sha256: digest(html), html }
}

function server({ build, sha256, html }) {
  return async (url) => {
    if (url.endsWith('Blackridge.json')) return Response.json({ build, sha256 })
    assert.ok(url.endsWith('Blackridge.html'))
    return new Response(html)
  }
}

const bundled = game(10, 'original')
const next = game(11, 'updated')

async function cache(t) {
  const dir = await mkdtemp(join(tmpdir(), 'blackridge-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test('a verified release becomes available next launch, even offline', async (t) => {
  const dir = await cache(t)
  const current = await loadGame(dir, bundled)
  await stageUpdate(dir, current, server(next))
  assert.deepEqual(current, game(10, 'original'))
  assert.deepEqual(await loadGame(dir, bundled), next)
  const newer = game(12, 'new download')
  assert.deepEqual(await loadGame(dir, newer), newer)
})

test('failed downloads, mismatched releases and partial writes preserve the last update', async (t) => {
  const dir = await cache(t)
  await stageUpdate(dir, bundled, server(next))
  await assert.rejects(
    stageUpdate(dir, next, async () => new Response('', { status: 503 })),
    /503/,
  )
  await assert.rejects(
    stageUpdate(dir, next, server({ ...game(12, 'new'), html: 'partial' })),
    /checksum/,
  )
  await writeFile(join(dir, 'game.pending'), 'incomplete')
  assert.deepEqual(await loadGame(dir, bundled), next)
  await writeFile(join(dir, 'game.cache'), JSON.stringify({ build: 11, sha256: next.sha256 }) + '\nbad')
  assert.deepEqual(await loadGame(dir, bundled), bundled)
})

test('an older, invalid or unchanged release never triggers a game download', async (t) => {
  const dir = await cache(t)
  for (const build of [1, 10, '11', 12]) {
    await stageUpdate(dir, bundled, async (url) => {
      assert.ok(url.endsWith('Blackridge.json'))
      return Response.json({ build, sha256: bundled.sha256 })
    })
  }
  assert.deepEqual(await loadGame(dir, bundled), { ...bundled, build: 12 })
})
