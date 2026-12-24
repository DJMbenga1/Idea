// Package Vite's single entry and the local art/font assets as a double-clickable file.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const mime = { woff2: 'font/woff2', svg: 'image/svg+xml', webp: 'image/webp' }
function embed(text) {
  return text.replace(/\/(?:assets\/[\w-]+\.woff2|art\/[\w-]+\.webp|crest\.svg)/g, (path) => {
    const type = mime[path.split('.').at(-1)]
    return 'data:' + type + ';base64,' + readFileSync('dist' + path).toString('base64')
  })
}
// GitHub numbers each desktop build. The stamp travels inside the game file,
// so an installed copy shows which build it has updated to.
const { GITHUB_RUN_NUMBER: number, GITHUB_SHA: sha } = process.env
const stamp = number && sha ? number + ' · ' + sha.slice(0, 7) : 'local'
const html = read('index.html')
  .replace('</head>', () => '<meta name="desktop-build" content="' + stamp + '"></head>')
  .replace(
    /<script [^>]*src="\/([^"]+)"[^>]*><\/script>/,
    (_, p) => '<script type="module">' + read(p).replaceAll('</script', '<\\/script') + '</script>',
  )
  .replace(/<link [^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/, (_, p) => '<style>' + read(p) + '</style>')
  .replace(
    '</body>',
    () =>
      '<script type="text/plain" id="third-party-notices">' + read('notices.txt') + '</script></body>',
  )
writeFileSync('dist/Drevnik86.html', embed(html))

// Optionally package the output of scripts/careers.ts as a second, independent game.
if (process.argv[2]) {
  const company = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  if (company.files?.[0]?.tours?.length !== 50 || company.battle)
    throw new Error('Expected a completed 50-deployment career')
  const data = JSON.stringify(company).replaceAll('<', '\\u003c')
  const veteran = html
    .replace(
      '</head>',
      () => '<script id="example-company" type="application/json">' + data + '</script></head>',
    )
    .replace('<title>', '<title>Veteran campaign · ')
  writeFileSync('dist/Drevnik86-veteran.html', embed(veteran))
}
