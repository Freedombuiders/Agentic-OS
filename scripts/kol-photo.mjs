// Local chat agent entry point. Use the same background job and gallery as KOL Studio.
import { parseArgs } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'

const { values: args } = parseArgs({ options: {
  character: { type: 'string' }, prompt: { type: 'string' }, aspect: { type: 'string', default: '3:4' },
  count: { type: 'string', default: '1' }, engine: { type: 'string' }, ids: { type: 'string' },
  composition: { type: 'string' },
} })
const api = 'http://127.0.0.1:4490/api/cast'
async function request(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) })
  const json = await res.json()
  if (!res.ok) throw new Error(json.error ?? String(res.status))
  return json
}
async function character() {
  const { characters } = await request(api)
  const c = characters.find(c => c.id === args.character || c.name.toLowerCase() === args.character?.trim().toLowerCase())
  if (!c) throw new Error('Choose a KOL by name or ID: ' + characters.map(c => c.name + ' (' + c.id + ')').join(', '))
  return c
}
async function main() {
  const c = await character()
  let ids = args.ids?.split(',')
  if (!ids) {
    if (!args.prompt?.trim()) throw new Error('Missing --prompt')
    const { images } = await request(api + '/' + c.id + '/images/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roles: ['studio'], prompt: args.prompt, aspect: args.aspect, count: Number(args.count),
        engine: args.engine, composition: args.composition }),
    })
    ids = images.map(i => i.id)
    console.error('Resume with --character ' + c.id + ' --ids ' + ids.join(','))
  }
  for (;;) {
    const { images } = await character()
    const photos = ids.map(id => images.find(i => i.id === id && i.role === 'studio'))
    if (photos.some(i => !i)) throw new Error('Unknown Studio image for ' + c.name)
    if (photos.every(i => i.status !== 'generating')) {
      for (const i of photos) {
        if (i.status === 'failed' || !i.path) {
          console.error(i.id, i.note || 'Missing file')
          process.exitCode = 1
        } else console.log(i.path)
      }
      return
    }
    await sleep(5000)
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1 })
