// Prints the `files` list for publishing dist-artifact/ as the Claude artifact:
// [{ "as": "assets/x.js", "path": "/abs/dist-artifact/assets/x.js" }, ...]
// Used by the publish-artifact skill. Run after `npm run build:artifact`.
import { readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const root = resolve('dist-artifact')
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

const files = walk(root).map((path) => ({ as: relative(root, path).split('\\').join('/'), path }))
console.log(JSON.stringify(files, null, 2))
