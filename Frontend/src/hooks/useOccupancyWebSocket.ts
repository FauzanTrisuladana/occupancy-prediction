import { useEffect, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { extractApiTime } from '#/services/roomUtils'

export type WebSocketStatus = 'connecting' | 'connected' | 'disconnected'

interface WsStoreState {
  status: WebSocketStatus
  lastSync: string | null
}

let wsState: WsStoreState = {
  status: 'disconnected',
  lastSync: null,
}

const listeners = new Set<() => void>()

function emitStoreChange() {
  for (const listener of listeners) {
    listener()
  }
}

function setWsState(partial: Partial<WsStoreState>) {
  wsState = { ...wsState, ...partial }
  emitStoreChange()
}

function subscribeWsStore(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getWsSnapshot() {
  return wsState
}

export function useWebSocketStatus(): WsStoreState {
  return useSyncExternalStore(subscribeWsStore, getWsSnapshot, getWsSnapshot)
}

export function useOccupancyWebSocket(enabled = true): WsStoreState {
  const queryClient = useQueryClient()
  const state = useWebSocketStatus()

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    let closedByCleanup = false
    let socket: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let pingTimer: ReturnType<typeof setInterval> | null = null
    let debounceTimer: ReturnType<typeof setTimeout> | null = null

    const scheduleInvalidation = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        void queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] })
        void queryClient.invalidateQueries({ queryKey: ['history-grafik'] })
        void queryClient.invalidateQueries({ queryKey: ['room-live'] })
        void queryClient.invalidateQueries({ queryKey: ['room-live-history'] })
      }, 300)
    }

    const connect = () => {
      if (closedByCleanup) return

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsUrl = `${protocol}//${window.location.host}/ws`
      setWsState({ status: 'connecting' })

      try {
        socket = new WebSocket(wsUrl)
      } catch {
        setWsState({ status: 'disconnected' })
        reconnectTimer = setTimeout(connect, 3000)
        return
      }

      socket.addEventListener('open', () => {
        if (closedByCleanup) return
        setWsState({ status: 'connected' })

        if (pingTimer) clearInterval(pingTimer)
        pingTimer = setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send('ping')
          }
        }, 25000)
      })

      socket.addEventListener('message', (event) => {
        if (typeof event.data !== 'string') return
        try {
          const msg = JSON.parse(event.data) as {
            type?: string
            last_sync?: string
            connected?: boolean
          }

          if (msg.type === 'sensor_update') {
            const formatted = extractApiTime(msg.last_sync) ?? null
            if (formatted) {
              setWsState({ lastSync: formatted })
            }
            scheduleInvalidation()
          } else if (msg.type === 'upstream_status' && msg.connected) {
            scheduleInvalidation()
          }
        } catch {
          // Ignore malformed WS payloads
        }
      })

      socket.addEventListener('close', () => {
        if (pingTimer) {
          clearInterval(pingTimer)
          pingTimer = null
        }
        if (closedByCleanup) return
        setWsState({ status: 'disconnected' })
        reconnectTimer = setTimeout(connect, 3000)
      })

      socket.addEventListener('error', () => {
        if (socket && socket.readyState !== WebSocket.CLOSED) {
          socket.close()
        }
      })
    }

    connect()

    return () => {
      closedByCleanup = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (pingTimer) clearInterval(pingTimer)
      if (debounceTimer) clearTimeout(debounceTimer)
      if (socket && socket.readyState !== WebSocket.CLOSED) {
        socket.close()
      }
      setWsState({ status: 'disconnected' })
    }
  }, [enabled, queryClient])

  return state
}
