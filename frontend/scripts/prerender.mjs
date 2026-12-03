import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const htmlPath = path.join(rootDir, 'dist', 'index.html')
const ssrEntry = pathToFileURL(path.join(rootDir, 'dist-ssr', 'entry-ssr.js')).href

const { render } = await import(ssrEntry)
const appHtml = render()
const html = await fs.readFile(htmlPath, 'utf8')

if (!html.includes('<!--app-html-->')) {
  throw new Error('Missing <!--app-html--> placeholder in dist/index.html')
}

const finalHtml = html.replace(
  '<div id="root"><!--app-html--></div>',
  `<div id="root" data-prerendered="true">${appHtml}</div>`
)

await fs.writeFile(htmlPath, finalHtml, 'utf8')
await fs.rm(path.join(rootDir, 'dist-ssr'), { recursive: true, force: true })
console.log('Prerendered dist/index.html:', finalHtml.length, 'bytes')
