import axios from 'axios'
import { createServerFn } from '@tanstack/react-start'
import type { ApiOccupancyLevel } from './roomUtils'
import { formatApiDateTime } from './roomUtils'
import { api } from './api'
import { handleApiError } from './errorService'

export type SensorConnectionStatus = 'ONLINE' | 'OFFLINE' | 'UNKNOWN'

export type OverviewRoomRecord = {
  room_id: string
  ap_id: string
  occupancy: number
  level: ApiOccupancyLevel
  status_label: string
  confidence?: number | string | null
  temperature?: number
  humidity?: number
  light?: number
  co2?: number
  humidity_ratio?: number
  last_sync: string | null
  poll_ok?: boolean | null
  connection_status?: SensorConnectionStatus
  last_poll_at?: string | null
}

export type DashboardOverviewData = {
  rooms: Array<OverviewRoomRecord>
}

export type DashboardOverviewApiPayload = {
  success: boolean
  message?: string
  last_sync: string | null
  total_rooms?: number
  occupied_rooms?: number
  empty_rooms?: number
  rooms?: Array<OverviewRoomRecord>
  data?: {
    rooms?: Array<OverviewRoomRecord>
  }
}

export type DashboardOverviewResponse = {
  success: boolean
  message: string
  last_sync: string | null
  total_rooms: number
  occupied_rooms: number
  empty_rooms: number
  data: DashboardOverviewData
}

export type RoomLiveMetrics = {
  temperature: number
  humidity: number
  light: number
  co2: number
  humidity_ratio: number
}

export type RoomLiveDetailData = {
  room_id: string
  ap_id: string
  ip_address?: string
  last_sync: string | null
  occupancy: number
  level: ApiOccupancyLevel
  status_label: string
  confidence?: number
  accuracy_percent?: number
  poll_ok?: boolean | null
  connection_status?: SensorConnectionStatus
  last_poll_at?: string | null
  metrics: RoomLiveMetrics
}

export type RoomLiveDetailApiPayload = {
  success: boolean
  message?: string
  data?: RoomLiveDetailData
} & Partial<RoomLiveDetailData>

export type RoomLiveDetailResult =
  | {
      success: true
      notFound: false
      message: string
      data: RoomLiveDetailData
    }
  | {
      success: false
      notFound: true
      message: string
      data: null
    }

export function extractRoomIdFromAp(apOrRoomId: string): string {
  const trimmed = apOrRoomId.trim()
  if (!trimmed) return ''
  const dashIdx = trimmed.lastIndexOf('-')
  return dashIdx >= 0
    ? trimmed.slice(dashIdx + 1).toUpperCase()
    : trimmed.toUpperCase()
}

export function normalizeOverviewRooms(
  rooms: Array<OverviewRoomRecord>,
): Array<OverviewRoomRecord> {
  const byRoom = new Map<string, OverviewRoomRecord>()

  rooms.forEach((candidate) => {
    const roomId = extractRoomIdFromAp(candidate.room_id || candidate.ap_id)
    if (!roomId) return
    const existing = byRoom.get(roomId)
    if (!existing) {
      byRoom.set(roomId, { ...candidate, room_id: roomId })
      return
    }
    const existingTs = formatApiDateTime(existing.last_sync) ?? ''
    const nextTs = formatApiDateTime(candidate.last_sync) ?? ''
    if (nextTs >= existingTs) {
      byRoom.set(roomId, { ...candidate, room_id: roomId })
    }
  })

  return Array.from(byRoom.values()).sort((a, b) =>
    a.room_id.localeCompare(b.room_id),
  )
}

export function formatConfidencePercent(
  confidence: number | string | null | undefined,
): string {
  const num = Number(confidence)
  if (!Number.isFinite(num) || num <= 0) return '0%'
  const pct = num <= 1 ? num * 100 : num
  return `${pct.toFixed(1).replace(/\.0$/, '')}%`
}

export const getDashboardOverview = createServerFn({ method: 'GET' }).handler(
  async (): Promise<DashboardOverviewResponse> => {
    try {
      const response = await api.get<DashboardOverviewApiPayload>(
        '/v1/dashboard/overview',
      )
      const rawRooms = response.data.rooms ?? response.data.data?.rooms ?? []
      const normalizedRooms = normalizeOverviewRooms(rawRooms)
      const occupiedCount =
        response.data.occupied_rooms ??
        normalizedRooms.filter(
          (r) => r.occupancy === 1 || r.level.toUpperCase() === 'OCCUPIED',
        ).length
      const emptyCount =
        response.data.empty_rooms ?? normalizedRooms.length - occupiedCount

      return {
        success: response.data.success,
        message: response.data.message ?? 'Data dashboard berhasil diambil.',
        last_sync: response.data.last_sync,
        total_rooms: response.data.total_rooms ?? normalizedRooms.length,
        occupied_rooms: occupiedCount,
        empty_rooms: emptyCount,
        data: {
          rooms: normalizedRooms,
        },
      }
    } catch (error) {
      return handleApiError(error)
    }
  },
)

export const getRoomLiveDetail = createServerFn({ method: 'GET' })
  .validator((data: { roomId: string }) => data)
  .handler(async ({ data }): Promise<RoomLiveDetailResult> => {
    try {
      const response = await api.get<RoomLiveDetailApiPayload>(
        `/v1/rooms/${encodeURIComponent(data.roomId)}/live`,
      )
      const payload = response.data
      const detailData: RoomLiveDetailData | undefined =
        payload.data ??
        (payload.room_id && payload.ap_id && payload.metrics
          ? {
              room_id: payload.room_id,
              ap_id: payload.ap_id,
              ip_address: payload.ip_address,
              last_sync: payload.last_sync ?? null,
              occupancy: payload.occupancy ?? 0,
              level: payload.level ?? 'EMPTY',
              status_label: payload.status_label ?? 'Tidak Ada Orang',
              confidence: payload.confidence,
              accuracy_percent: payload.accuracy_percent,
              metrics: payload.metrics,
            }
          : undefined)

      if (!detailData) {
        return {
          success: false,
          notFound: true,
          message:
            payload.message ??
            `Data live untuk ruangan ${data.roomId} tidak ditemukan.`,
          data: null,
        }
      }

      return {
        success: true,
        notFound: false,
        message: payload.message ?? 'Data live ruangan berhasil diambil.',
        data: detailData,
      }
    } catch (error) {
      if (
        axios.isAxiosError<{ message?: string }>(error) &&
        error.response?.status === 404
      ) {
        return {
          success: false,
          notFound: true,
          message:
            error.response.data.message ??
            `Ruangan ${data.roomId} tidak memiliki sensor terdaftar.`,
          data: null,
        }
      }
      return handleApiError(error)
    }
  })
