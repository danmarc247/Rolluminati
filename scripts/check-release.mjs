import { readFileSync } from 'node:fs'

function readBuild(file) {
  const match = /^export const buildNumber = (\d+)\s*$/m.exec(readFileSync(file, 'utf8'))
  if (!match || !Number.isSafeInteger(Number(match[1]))) throw new Error(`Invalid build number in ${file}`)
  return Number(match[1])
}

const previous = readBuild(process.argv[2])
const current = readBuild(new URL('../src/build.ts', import.meta.url))
if (current <= previous) throw new Error(`Increment src/build.ts before publishing. Previous build was ${previous}.`)
console.log(`Releasing build ${current} after ${previous}.`)
