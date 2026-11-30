import { defineWebSocketHandler } from 'nitro/h3'

type WsHandlerArg = Parameters<typeof defineWebSocketHandler>[0]
type WsHooks = Extract<WsHandlerArg, { open?: unknown }>
type WsPeer = Parameters<NonNullable<WsHooks['open']>>[0]

const peers = new Set<WsPeer>()
let upstreamWs: WebSocket | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let pingTimer: ReturnType<typeof setInterval> | null = null

function getBackendWsUrl(): string {
  const rawBase =
    (typeof process !== 'undefined' ? process.env.SERVER_URL : undefined) ||
    'http://occupancy-backend:8009'
  const cleanBase = rawBase.replace(/\/+$/, '').replace(/\/api$/, '')
  const wsBase = cleanBase
    .replace(/^https:\/\//, 'wss://')
    .replace(/^http:\/\//, 'ws://')
  return `${wsBase}/ws`
}

function clearTimers(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (pingTimer) {
    clearInterval(pingTimer)
    pingTimer = null
  }
}

function broadcastToPeers(payload: string): void {
  for (const peer of peers) {
    try {
      peer.send(payload)
    } catch {
      peers.delete(peer)
    }
  }
}

function scheduleReconnect(): void {
  if (reconnectTimer || peers.size === 0) return
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    ensureUpstreamConnection()
  }, 3000)
}

function closeUpstreamIfIdle(): void {
  if (peers.size > 0) return
  clearTimers()
  if (upstreamWs) {
    try {
      upstreamWs.close()
    } catch {
      // Ignore close errors
    }
    upstreamWs = null
  }
}

function ensureUpstreamConnection(): void {
  if (peers.size === 0) return
  if (
    upstreamWs &&
    (upstreamWs.readyState === WebSocket.OPEN ||
      upstreamWs.readyState === WebSocket.CONNECTING)
  ) {
    return
  }

  let socket: WebSocket
  try {
    socket = new WebSocket(getBackendWsUrl())
  } catch {
    scheduleReconnect()
    return
  }

  upstreamWs = socket

  socket.addEventListener('open', () => {
    if (upstreamWs !== socket) return
    broadcastToPeers(
      JSON.stringify({
        type: 'upstream_status',
        connected: true,
      }),
    )
    if (pingTimer) clearInterval(pingTimer)
    pingTimer = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        try {
          socket.send('ping')
        } catch {
          // Handled on close
        }
      }
    }, 25000)
  })

  socket.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') return
    try {
      const parsed = JSON.parse(event.data) as { type?: string }
      if (parsed.type === 'pong') return
    } catch {
      // Forward raw message if not JSON
    }
    broadcastToPeers(event.data)
  })

  socket.addEventListener('close', () => {
    if (upstreamWs === socket) {
      upstreamWs = null
    }
    if (pingTimer) {
      clearInterval(pingTimer)
      pingTimer = null
    }
    broadcastToPeers(
      JSON.stringify({
        type: 'upstream_status',
        connected: false,
      }),
    )
    scheduleReconnect()
  })

  socket.addEventListener('error', () => {
    if (socket.readyState !== WebSocket.CLOSED) {
      try {
        socket.close()
      } catch {
        // Ignore close errors
      }
    }
  })
}

export default defineWebSocketHandler({
  open(peer) {
    peers.add(peer)
    ensureUpstreamConnection()
    peer.send(
      JSON.stringify({
        type: 'connected',
        upstream_connected: upstreamWs?.readyState === WebSocket.OPEN,
      }),
    )
  },

  message(peer, message) {
    const text = message.text().trim()
    if (text === 'ping') {
      peer.send(
        JSON.stringify({
          type: 'pong',
          ts: new Date().toISOString(),
        }),
      )
    }
  },

  close(peer) {
    peers.delete(peer)
    closeUpstreamIfIdle()
  },

  error(peer) {
    peers.delete(peer)
    closeUpstreamIfIdle()
  },
})
