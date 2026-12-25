import { execFile, spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'

// `npm run dev` on a Mac: the page can shake a ShanWan gamepad and tick the trackpad
// directly, in any browser and without asking for permission (tools/feel.swift).
// Development only; nothing of it ends up on the live site.
const feel = () => ({
  name: 'feel', apply: 'serve',
  configureServer(server) {
    if (process.platform !== 'darwin') return
    let child, starting, pad = false, closed = false
    const tell = () => server.ws.send('k3:pad', { on: pad })
    const start = async () => {
      const dir = 'node_modules/.cache', out = `${dir}/feel`
      mkdirSync(dir, { recursive: true })
      await promisify(execFile)('swiftc', ['-O', 'tools/feel.swift', '-o', out])
      if (closed) return
      child = spawn(out, { stdio: ['pipe', 'pipe', 'ignore'] })
      createInterface({ input: child.stdout }).on('line', (l) => { if (l.startsWith('p ')) return server.ws.send('k3:press', { raw: l.split(' ').slice(1).map((x) => x / 255) }); if (l.startsWith('pad')) { pad = l === 'pad 1'; tell() } server.config.logger.info(`controller: ${l}`) })
      child.on('error', () => {}); child.stdin.on('error', () => {})
      child.on('exit', () => { child = starting = null; pad = false; tell() })
    }
    const say = (line) => {
      if (child) child.stdin.write(line + '\n')
      else starting ??= start().catch((e) => server.config.logger.warn(`No vibration helper: ${e.message.split('\n')[0]}`))
    }
    const byte = (x) => Math.round(Math.min(1, Math.max(0, +x || 0)) * 255)
    server.ws.on('k3:hello', () => { if (!child) say(''); tell() })
    server.ws.on('k3:tick', () => say('.'))
    server.ws.on('k3:rumble', (d) => say(`r ${byte(d?.l)} ${byte(d?.r)}`))
    server.httpServer?.on('close', () => { closed = true; child?.kill() })
  },
})
export default { plugins: [feel()] }
