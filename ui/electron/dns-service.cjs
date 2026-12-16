const dgram = require('dgram')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const { promisify } = require('util')

const { appConfigDir } = require('./core.cjs')
const execFileAsync = promisify(execFile)
const catalog = require('./dns-catalog.json')

const ROBLOX_HOSTS = [
  'roblox.com',
  'www.roblox.com',
  'web.roblox.com',
  'apis.roblox.com',
  'game.roblox.com',
  'gamejoin.roblox.com',
  'assetgame.roblox.com',
  'assetdelivery.roblox.com',
  'thumbnails.roblox.com',
  'avatar.roblox.com',
  'chat.roblox.com',
  'presence.roblox.com',
  'friends.roblox.com',
  'auth.roblox.com',
  'billing.roblox.com',
  'economy.roblox.com',
  'groups.roblox.com',
  'inventory.roblox.com',
  'notifications.roblox.com',
  'accountsettings.roblox.com',
  'clientsettings.roblox.com',
  'setup.rbxcdn.com',
  'static.rbxcdn.com',
  'rbxcdn.com',
  'images.rbxcdn.com',
  'tr.rbxcdn.com',
  'c0.rbxcdn.com',
  'c1.rbxcdn.com',
  'c2.rbxcdn.com',
  'c3.rbxcdn.com',
]

const HOSTS_BEGIN_MARK = '# ==== RBX Helper: начало ===='
const HOSTS_END_MARK = '# ==== RBX Helper: конец ===='

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
}

const servers = catalog.servers.map((srv, index) => ({
  id: `${slugify(srv.name)}-${index}`,
  name: srv.name,
  category: srv.category,
  ipv4: srv.ipv4 || [],
  ipv6: srv.ipv6 || [],
  doh: srv.doh || '',
  dot: srv.dot || '',
}))

const serverById = new Map(servers.map((s) => [s.id, s]))
const catalogIps = [...new Set(servers.flatMap((s) => [...s.ipv4, ...s.ipv6]))]

function listServers() {
  return servers
}

function getServer(idOrName) {
  if (!idOrName) return null
  if (serverById.has(idOrName)) return serverById.get(idOrName)
  return servers.find((s) => s.name === idOrName) || null
}

function getCatalog() {
  return { categories: catalog.categories, recommended: catalog.recommended, servers }
}

function hostsPath() {
  if (process.platform === 'win32') {
    const root = process.env.SystemRoot || 'C:\\Windows'
    return path.join(root, 'System32', 'drivers', 'etc', 'hosts')
  }
  return '/etc/hosts'
}

function dnsStatePath() {
  return path.join(appConfigDir(), 'dns-state.json')
}

function readDnsState() {
  try {
    const data = JSON.parse(fs.readFileSync(dnsStatePath(), 'utf8'))
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

function writeDnsState(state) {
  try {
    fs.writeFileSync(dnsStatePath(), JSON.stringify(state, null, 2), 'utf8')
  } catch {
    // ignore
  }
}

function clearDnsState() {
  try {
    if (fs.existsSync(dnsStatePath())) fs.unlinkSync(dnsStatePath())
  } catch {
    // ignore
  }
}

function buildDnsQuery(name, queryId) {
  const header = Buffer.alloc(12)
  header.writeUInt16BE(queryId & 0xffff, 0)
  header.writeUInt16BE(0x0100, 2)
  header.writeUInt16BE(1, 4)
  header.writeUInt16BE(0, 6)
  header.writeUInt16BE(0, 8)
  header.writeUInt16BE(0, 10)
  const labels = []
  for (const part of name.split('.')) {
    const bytes = Buffer.from(part, 'ascii')
    labels.push(Buffer.from([bytes.length]), bytes)
  }
  const question = Buffer.concat([...labels, Buffer.from([0]), Buffer.from([0, 1, 0, 1])])
  return Buffer.concat([header, question])
}

function parseDnsAAnswers(packet) {
  const addresses = []
  if (!packet || packet.length < 12) return addresses
  const questionCount = packet.readUInt16BE(4)
  const answerCount = packet.readUInt16BE(6)
  let offset = 12
  for (let i = 0; i < questionCount; i++) {
    while (offset < packet.length && packet[offset] !== 0) {
      offset += packet[offset] + 1
    }
    offset += 1
    offset += 4
  }
  for (let i = 0; i < answerCount; i++) {
    if (offset >= packet.length) break
    if ((packet[offset] & 0xc0) === 0xc0) {
      offset += 2
    } else {
      while (offset < packet.length && packet[offset] !== 0) {
        offset += packet[offset] + 1
      }
      offset += 1
    }
    if (offset + 10 > packet.length) break
    const recordType = packet.readUInt16BE(offset)
    const rdLength = packet.readUInt16BE(offset + 8)
    offset += 10
    if (recordType === 1 && rdLength === 4 && offset + 4 <= packet.length) {
      addresses.push(`${packet[offset]}.${packet[offset + 1]}.${packet[offset + 2]}.${packet[offset + 3]}`)
    }
    offset += rdLength
  }
  return addresses
}

function dnsQueryUdp(serverIp, name, timeoutSec, wantAddress) {
  return new Promise((resolve) => {
    const family = serverIp.includes(':') ? 'udp6' : 'udp4'
    const socket = dgram.createSocket(family)
    let done = false
    const finish = (ok, ms, value) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        socket.close()
      } catch {
        // already closed
      }
      resolve({ ok, ms, value })
    }
    const queryId = Math.floor(Math.random() * 0xfffe) + 1
    const query = buildDnsQuery(name, queryId)
    const started = process.hrtime.bigint()
    const timer = setTimeout(() => finish(false, Math.round(timeoutSec * 1000), null), timeoutSec * 1000)
    socket.on('error', () => finish(false, Math.round(timeoutSec * 1000), null))
    socket.on('message', (msg) => {
      const elapsed = Number(process.hrtime.bigint() - started) / 1e6
      const ms = Math.round(elapsed)
      if (wantAddress) {
        const answers = parseDnsAAnswers(msg)
        finish(answers.length > 0, ms, answers[0] || null)
      } else {
        const ok = msg && msg.length > 0 && parseDnsAAnswers(msg).length > 0
        finish(ok, ms, null)
      }
    })
    try {
      socket.send(query, 53, serverIp, (err) => {
        if (err) finish(false, Math.round(timeoutSec * 1000), null)
      })
    } catch {
      finish(false, Math.round(timeoutSec * 1000), null)
    }
  })
}

async function checkDns(serverIp, timeout = 2.0) {
  const res = await dnsQueryUdp(serverIp, 'roblox.com', timeout, false)
  return [res.ok, res.ms]
}

async function checkServer(server, timeout = 2.0) {
  const candidates = server.ipv4 && server.ipv4.length ? server.ipv4 : server.ipv6 || []
  if (!candidates.length) {
    return { id: server.id, name: server.name, ok: false, pingMs: 0, ip: '', note: 'нет IP-адресов' }
  }
  let best = null
  for (const ip of candidates) {
    const [ok, ms] = await checkDns(ip, timeout)
    const result = { id: server.id, name: server.name, ok, pingMs: ms, ip, note: ok ? '' : 'нет ответа' }
    if (!best) best = result
    else if (ok && (!best.ok || ms < best.pingMs)) best = result
  }
  return best
}

async function resolveVia(serverIp, name, timeout = 3.0) {
  const res = await dnsQueryUdp(serverIp, name, timeout, true)
  return res.ok ? res.value : null
}

function getAdaptersScript() {
  return (
    "Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | " +
    'ForEach-Object { "{0}|{1}" -f $_.Name, $_.InterfaceDescription }'
  )
}

function parseAdapters(output) {
  const adapters = []
  for (const raw of String(output || '').split(/\r?\n/)) {
    const line = raw.trim()
    if (line.includes('|')) {
      const idx = line.indexOf('|')
      const name = line.slice(0, idx).trim()
      const description = line.slice(idx + 1).trim()
      if (name) adapters.push({ name, description })
    }
  }
  return adapters
}

function applyDnsScript(server, adapter) {
  const ips = server.ipv4 && server.ipv4.length ? server.ipv4 : server.ipv6 || []
  if (!ips.length) throw new Error('У выбранного сервера нет IP-адресов')
  const ipList = ips.map((ip) => `'${ip}'`).join(', ')
  const lines = [`Set-DnsClientServerAddress -InterfaceAlias '${adapter}' -ServerAddresses ${ipList}`]
  if (server.doh && server.ipv4 && server.ipv4.length) {
    const firstIp = server.ipv4[0]
    lines.push(
      `Add-DnsClientDohServerAddress -ServerAddress '${firstIp}' -DohTemplate '${server.doh}' ` +
        '-AllowFallbackToUdp $True -AutoUpgrade $True -ErrorAction SilentlyContinue',
    )
  }
  lines.push('Clear-DnsClientCache')
  return lines.join('\n')
}

function resetDnsScript(adapter) {
  return `Set-DnsClientServerAddress -InterfaceAlias '${adapter}' -ResetServerAddresses`
}

function currentDnsScript(adapter) {
  return `(Get-DnsClientServerAddress -InterfaceAlias '${adapter}' -AddressFamily IPv4).ServerAddresses -join ','`
}

async function runPowerShellDirect(script, timeout = 30000) {
  if (process.platform !== 'win32') {
    return { ok: false, stdout: '', stderr: 'PowerShell доступен только на Windows.' }
  }
  try {
    const { stdout, stderr } = await execFileAsync(
      'powershell',
      ['-NoProfile', '-Command', script],
      { timeout, windowsHide: true },
    )
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() }
  } catch (exc) {
    return { ok: false, stdout: '', stderr: exc && exc.message ? exc.message : String(exc) }
  }
}

async function runPowerShellElevated(script, timeout = 90000) {
  if (process.platform !== 'win32') {
    return { ok: false, stdout: '', stderr: 'Применение DNS поддерживается только на Windows.' }
  }
  const full = `$ErrorActionPreference='Stop'; ${script}; 'RBXHELPER_OK'`
  const escaped = full.replace(/'/g, "''")
  const wrapper =
    'Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden ' +
    `-ArgumentList '-NoProfile', '-Command', '${escaped}'`
  try {
    const { stdout, stderr } = await execFileAsync(
      'powershell',
      ['-NoProfile', '-Command', wrapper],
      { timeout, windowsHide: true },
    )
    const ok = stdout.includes('RBXHELPER_OK')
    return { ok, stdout: stdout.trim(), stderr: stderr.trim() }
  } catch (exc) {
    return { ok: false, stdout: '', stderr: exc && exc.message ? exc.message : String(exc) }
  }
}

async function getAdapters() {
  if (process.platform !== 'win32') return []
  const res = await runPowerShellDirect(getAdaptersScript())
  return res.ok ? parseAdapters(res.stdout) : []
}

async function getCurrentDns(adapter) {
  if (process.platform !== 'win32') return { ok: false, addresses: [], error: 'Только Windows' }
  if (!adapter) return { ok: false, addresses: [], error: 'Не выбран сетевой адаптер' }
  const res = await runPowerShellDirect(currentDnsScript(adapter))
  if (!res.ok) return { ok: false, addresses: [], error: res.stderr }
  const addresses = res.stdout
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return { ok: true, addresses }
}

function readHostsBlock(filePath = hostsPath()) {
  try {
    const text = fs.readFileSync(filePath, 'utf8')
    if (!text.includes(HOSTS_BEGIN_MARK)) return null
    let inside = false
    const lines = []
    for (const line of text.split(/\r?\n/)) {
      if (line.trim() === HOSTS_BEGIN_MARK) {
        inside = true
        continue
      }
      if (line.trim() === HOSTS_END_MARK) {
        inside = false
        continue
      }
      if (inside) lines.push(line)
    }
    return lines.join('\n')
  } catch {
    return null
  }
}

function buildHostsText(entries, removeOnly = false) {
  const filePath = hostsPath()
  let text = ''
  try {
    text = fs.readFileSync(filePath, 'utf8')
  } catch {
    text = ''
  }
  const cleaned = []
  let inside = false
  for (const line of text.split(/\r?\n/)) {
    const stripped = line.trim()
    if (stripped === HOSTS_BEGIN_MARK) {
      inside = true
      continue
    }
    if (stripped === HOSTS_END_MARK) {
      inside = false
      continue
    }
    if (!inside) cleaned.push(line)
  }
  if (removeOnly) {
    return `${cleaned.join('\n').replace(/\n+$/, '')}\n`
  }
  const block = [HOSTS_BEGIN_MARK, '# Roblox-домены закреплены за выбранным DNS-сервером (только Roblox).']
  for (const [host, ip] of entries) block.push(`${ip} ${host}`)
  block.push(HOSTS_END_MARK)
  let base = cleaned.join('\n').replace(/\n+$/, '')
  if (base) base += '\n\n'
  return `${base}${block.join('\n')}\n`
}

function cleanupScriptLines(state, adapter) {
  const lines = []
  if (adapter) {
    const safeAdapter = adapter.replace(/'/g, "''")
    const previous = state && state.adapter === adapter && Array.isArray(state.previousDns) ? state.previousDns : null
    if (previous) {
      if (previous.length) {
        lines.push(
          `Set-DnsClientServerAddress -InterfaceAlias '${safeAdapter}' ` +
            `-ServerAddresses ${previous.map((ip) => `'${ip}'`).join(', ')}`,
        )
      } else {
        lines.push(`Set-DnsClientServerAddress -InterfaceAlias '${safeAdapter}' -ResetServerAddresses`)
      }
    } else {
      const ipsList = catalogIps.map((ip) => `'${ip}'`).join(', ')
      lines.push(
        `$cur = @((Get-DnsClientServerAddress -InterfaceAlias '${safeAdapter}' -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses); ` +
          `$catalogIps = @(${ipsList}); ` +
          `if ($cur | Where-Object { $catalogIps -contains $_ }) { Set-DnsClientServerAddress -InterfaceAlias '${safeAdapter}' -ResetServerAddresses -ErrorAction SilentlyContinue }`,
      )
    }
  }
  const ipsList = catalogIps.map((ip) => `'${ip}'`).join(', ')
  lines.push(
    `foreach ($ip in @(${ipsList})) { Remove-DnsClientDohServerAddress -ServerAddress $ip -ErrorAction SilentlyContinue }`,
  )
  lines.push(
    "Get-NetAdapter -ErrorAction SilentlyContinue | ForEach-Object { " +
      "$base = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Dnscache\\InterfaceSpecificParameters\\' + $_.InterfaceGuid + '\\DohInterfaceSettings\\Doh'; " +
      `foreach ($ip in @(${ipsList})) { Remove-Item -Path ($base + '\\' + $ip) -Recurse -Force -ErrorAction SilentlyContinue } }`,
  )
  return lines
}

async function applyRobloxDns(options = {}) {
  const { serverId, adapter } = options
  const server = getServer(serverId)
  if (!server) return { ok: false, error: 'Сервер не найден в каталоге.' }
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Применение DNS поддерживается только на Windows.' }
  }
  if (!adapter) return { ok: false, error: 'Не выбран сетевой адаптер.' }
  const ips = server.ipv4.length ? server.ipv4 : server.ipv6
  if (!ips.length) return { ok: false, error: 'У выбранного сервера нет IP-адресов.' }

  const entries = []
  let index = 0
  const workers = Array.from({ length: Math.min(8, ROBLOX_HOSTS.length) }, async () => {
    while (index < ROBLOX_HOSTS.length) {
      const host = ROBLOX_HOSTS[index++]
      const ip = await resolveVia(ips[0], host, 2.0)
      if (ip) entries.push([host, ip])
    }
  })
  await Promise.all(workers)

  if (!entries.length) {
    return {
      ok: false,
      error: `DNS «${server.name}» не ответил ни на один домен Roblox. DNS не изменён.`,
    }
  }

  const previousState = readDnsState()
  const content = buildHostsText(entries)
  const tmp = path.join(os.tmpdir(), `rbxhelper_hosts_${Date.now()}.txt`)
  fs.writeFileSync(tmp, content, 'utf8')
  const lines = cleanupScriptLines(previousState, adapter)
  lines.push(`Copy-Item -LiteralPath '${tmp.replace(/'/g, "''")}' -Destination '${hostsPath().replace(/'/g, "''")}' -Force`)
  lines.push('Clear-DnsClientCache')
  const res = await runPowerShellElevated(lines.join('\n'))
  try {
    fs.unlinkSync(tmp)
  } catch {
    // ignore
  }
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Не удалось применить DNS (нужны права администратора).' }
  }
  writeDnsState({
    active: true,
    serverId: server.id,
    serverName: server.name,
    adapter,
    pinnedHosts: entries.length,
    mode: 'roblox-only',
    appliedAt: new Date().toISOString(),
  })
  return { ok: true, pinned: entries.length, server: server.name, adapter, mode: 'roblox-only' }
}

async function stopAndClearDns(options = {}) {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Очистка DNS поддерживается только на Windows.' }
  }
  const state = readDnsState()
  let adapters = []
  if (options.adapter) adapters = [options.adapter]
  else if (state && state.adapter) adapters = [state.adapter]
  else adapters = (await getAdapters()).map((a) => a.name)

  const lines = []
  for (const adapter of adapters) {
    lines.push(...cleanupScriptLines(state && state.adapter === adapter ? state : null, adapter))
  }
  const content = buildHostsText([], true)
  const tmp = path.join(os.tmpdir(), `rbxhelper_hosts_${Date.now()}.txt`)
  fs.writeFileSync(tmp, content, 'utf8')
  lines.push(`Copy-Item -LiteralPath '${tmp.replace(/'/g, "''")}' -Destination '${hostsPath().replace(/'/g, "''")}' -Force`)
  lines.push('Clear-DnsClientCache')
  const res = await runPowerShellElevated(lines.join('\n'))
  try {
    fs.unlinkSync(tmp)
  } catch {
    // ignore
  }
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Не удалось очистить DNS (нужны права администратора).' }
  }
  clearDnsState()
  return { ok: true, hostsCleared: true, adapter: adapters[0] || '' }
}

function getHostsStatus() {
  const block = readHostsBlock()
  const state = readDnsState()
  return {
    pinned: Boolean(block),
    lines: block ? block.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).length : 0,
    active: Boolean(state && state.active),
    serverName: state ? state.serverName || '' : '',
    serverId: state ? state.serverId || '' : '',
  }
}

async function clearHostsBlock() {
  return stopAndClearDns({})
}

module.exports = {
  ROBLOX_HOSTS,
  HOSTS_BEGIN_MARK,
  HOSTS_END_MARK,
  listServers,
  getServer,
  getCatalog,
  hostsPath,
  readDnsState,
  writeDnsState,
  clearDnsState,
  buildDnsQuery,
  parseDnsAAnswers,
  checkDns,
  checkServer,
  resolveVia,
  getAdaptersScript,
  parseAdapters,
  applyDnsScript,
  resetDnsScript,
  currentDnsScript,
  runPowerShellDirect,
  runPowerShellElevated,
  getAdapters,
  getCurrentDns,
  readHostsBlock,
  buildHostsText,
  cleanupScriptLines,
  applyRobloxDns,
  stopAndClearDns,
  applyDns: applyRobloxDns,
  resetDns: stopAndClearDns,
  getHostsStatus,
  clearHostsBlock,
}
