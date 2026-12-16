const dgram = require('dgram')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const { promisify } = require('util')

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
    lines.push(
      `$a = Get-NetAdapter | Where-Object { $_.Name -eq '${adapter}' }; ` +
        "$path = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Dnscache\\InterfaceSpecificParameters\\' + " +
        "$a.InterfaceGuid + '\\DohInterfaceSettings\\Doh\\' + " +
        `'${firstIp}'; New-Item -Path $path -Force | Out-Null; ` +
        "New-ItemProperty -Path $path -Name 'DohFlags' -Value 1 -PropertyType QWORD -Force | Out-Null",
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
  const block = [HOSTS_BEGIN_MARK, '# Roblox-домены закреплены за выбранным DNS-сервером.']
  for (const [host, ip] of entries) block.push(`${ip} ${host}`)
  block.push(HOSTS_END_MARK)
  let base = cleaned.join('\n').replace(/\n+$/, '')
  if (base) base += '\n\n'
  return `${base}${block.join('\n')}\n`
}

async function copyToHostsElevated(content) {
  const tmp = path.join(os.tmpdir(), `rbxhelper_hosts_${Date.now()}.txt`)
  fs.writeFileSync(tmp, content, 'utf8')
  const dest = hostsPath()
  const script = `Copy-Item -LiteralPath '${tmp.replace(/'/g, "''")}' -Destination '${dest.replace(/'/g, "''")}' -Force`
  const res = await runPowerShellElevated(script)
  try {
    fs.unlinkSync(tmp)
  } catch {
    // ignore
  }
  return res
}

async function applyDns(options = {}) {
  const { serverId, adapter, hosts = false } = options
  const server = getServer(serverId)
  if (!server) return { ok: false, error: 'Сервер не найден в каталоге.' }
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Применение DNS поддерживается только на Windows.' }
  }
  if (!adapter) return { ok: false, error: 'Не выбран сетевой адаптер.' }
  let script = applyDnsScript(server, adapter)
  let pinned = 0
  if (hosts) {
    const ips = server.ipv4.length ? server.ipv4 : server.ipv6
    const entries = []
    for (const host of ROBLOX_HOSTS) {
      const ip = await resolveVia(ips[0], host, 2.0)
      if (ip) entries.push([host, ip])
    }
    if (entries.length) {
      pinned = entries.length
      const content = buildHostsText(entries)
      const tmp = path.join(os.tmpdir(), `rbxhelper_hosts_${Date.now()}.txt`)
      fs.writeFileSync(tmp, content, 'utf8')
      const dest = hostsPath().replace(/'/g, "''")
      script += `\nCopy-Item -LiteralPath '${tmp.replace(/'/g, "''")}' -Destination '${dest}' -Force`
    }
  }
  const res = await runPowerShellElevated(script)
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Не удалось применить DNS (нужны права администратора).' }
  }
  return { ok: true, pinned, server: server.name, adapter }
}

async function resetDns(options = {}) {
  const { adapter, clearHosts = false } = options
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Сброс DNS поддерживается только на Windows.' }
  }
  if (!adapter) return { ok: false, error: 'Не выбран сетевой адаптер.' }
  let script = resetDnsScript(adapter) + '\nClear-DnsClientCache'
  if (clearHosts) {
    const content = buildHostsText([], true)
    const tmp = path.join(os.tmpdir(), `rbxhelper_hosts_${Date.now()}.txt`)
    fs.writeFileSync(tmp, content, 'utf8')
    const dest = hostsPath().replace(/'/g, "''")
    script += `\nCopy-Item -LiteralPath '${tmp.replace(/'/g, "''")}' -Destination '${dest}' -Force`
  }
  const res = await runPowerShellElevated(script)
  if (!res.ok) {
    return { ok: false, error: res.stderr || 'Не удалось сбросить DNS (нужны права администратора).' }
  }
  return { ok: true }
}

function getHostsStatus() {
  const block = readHostsBlock()
  return { pinned: Boolean(block), lines: block ? block.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).length : 0 }
}

async function clearHostsBlock() {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Запись в hosts поддерживается только на Windows.' }
  }
  const content = buildHostsText([], true)
  const res = await copyToHostsElevated(content)
  if (!res.ok) return { ok: false, error: res.stderr || 'Не удалось очистить hosts.' }
  return { ok: true }
}

module.exports = {
  ROBLOX_HOSTS,
  HOSTS_BEGIN_MARK,
  HOSTS_END_MARK,
  listServers,
  getServer,
  getCatalog,
  hostsPath,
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
  applyDns,
  resetDns,
  getHostsStatus,
  clearHostsBlock,
}
