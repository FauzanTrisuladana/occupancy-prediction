import { useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import {
  AlertCircle,
  Building2,
  Clock,
  Info,
  MapPin,
  RefreshCw,
  WifiOff,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/shadcn/dialog'
import { Skeleton } from '#/components/ui/shadcn/skeleton'
import { MetricsGrid } from '#/components/ui/metrics-grid'
import type { MetricItem } from '#/components/ui/metrics-grid'
import type { TrendPoint } from '#/components/ui/metric-card'
import { cn } from '#/lib/utils'
import { useWebSocketStatus } from '#/hooks/useOccupancyWebSocket'
import {
  extractApiTime,
  formatApiDateTime,
  normalizeOccupancyStatus,
  resolveRoomDisplayLocation,
} from '#/services/roomUtils'
import { getRoomLiveDetail } from '#/services/dashboardService'
import type { DashboardOverviewResponse } from '#/services/dashboardService'
import { getHistoryChart } from '#/services/historyService'

export interface RoomDetailDialogProps {
  roomId: string | null
  isOpen: boolean
  onClose: () => void
  monitoredRoomIds?: Array<string>
}

function buildFlatTrend(val: number, time?: string): Array<TrendPoint> {
  return [
    { time, value: val },
    { time, value: val },
  ]
}

export function RoomDetailDialog({
  roomId,
  isOpen,
  onClose,
  monitoredRoomIds = [],
}: RoomDetailDialogProps) {
  const queryClient = useQueryClient()
  const getRoomLiveFn = useServerFn(getRoomLiveDetail)
  const getHistoryChartFn = useServerFn(getHistoryChart)
  const wsState = useWebSocketStatus()

  const canFetchLive = Boolean(
    isOpen && roomId && monitoredRoomIds.includes(roomId),
  )

  const roomLiveQuery = useQuery({
    queryKey: ['room-live', roomId],
    queryFn: () => getRoomLiveFn({ data: { roomId: roomId ?? '' } }),
    enabled: canFetchLive,
    refetchInterval: wsState.status === 'connected' ? false : 15000,
    refetchIntervalInBackground: false,
    staleTime: 10000,
  })

  const roomHistoryQuery = useQuery({
    queryKey: ['room-live-history', roomId],
    queryFn: () =>
      getHistoryChartFn({
        data: {
          params: {
            room_id: roomId ?? undefined,
            limit: 12,
          },
        },
      }),
    enabled: canFetchLive,
    refetchInterval: wsState.status === 'connected' ? false : 15000,
    refetchIntervalInBackground: false,
    staleTime: 10000,
  })

  const liveResult = roomLiveQuery.data
  const liveData = liveResult?.success ? liveResult.data : null

  useEffect(() => {
    if (!liveData || !liveData.metrics || !roomId) return
    const liveMetrics = liveData.metrics

    queryClient.setQueryData<DashboardOverviewResponse>(
      ['dashboard-overview'],
      (prev) => {
        if (!prev) return prev
        const targetKey = roomId.trim().toUpperCase()

        const nextRooms = prev.data.rooms.map((room) => {
          if (room.room_id.trim().toUpperCase() !== targetKey) return room
          if (
            room.level === liveData.level &&
            room.occupancy === liveData.occupancy &&
            room.last_sync === liveData.last_sync
          ) {
            return room
          }
          return {
            ...room,
            occupancy: liveData.occupancy,
            level: liveData.level,
            status_label: liveData.status_label,
            confidence: liveData.confidence ?? room.confidence,
            temperature: liveMetrics.temperature,
            humidity: liveMetrics.humidity,
            light: liveMetrics.light,
            co2: liveMetrics.co2,
            humidity_ratio: liveMetrics.humidity_ratio,
            last_sync: liveData.last_sync ?? room.last_sync,
          }
        })

        const hasChanged = nextRooms.some(
          (room, idx) => room !== prev.data.rooms[idx],
        )
        if (!hasChanged) return prev
        return {
          ...prev,
          data: {
            ...prev.data,
            rooms: nextRooms,
          },
        }
      },
    )
  }, [liveData, roomId, queryClient])

  const metrics = useMemo<Array<MetricItem>>(() => {
    if (!liveData || !liveData.metrics) return []
    const liveMetrics = liveData.metrics

    const syncDateTime = formatApiDateTime(liveData.last_sync)
    const syncTime = extractApiTime(liveData.last_sync)

    const historyRecords = [...(roomHistoryQuery.data?.data ?? [])].sort(
      (a, b) => a.ts.localeCompare(b.ts),
    )

    const tempPoints: Array<TrendPoint> = historyRecords.map((item) => ({
      time: extractApiTime(item.ts),
      value: Number(item.temperature),
    }))
    const humPoints: Array<TrendPoint> = historyRecords.map((item) => ({
      time: extractApiTime(item.ts),
      value: Number(item.humidity),
    }))
    const lightPoints: Array<TrendPoint> = historyRecords.map((item) => ({
      time: extractApiTime(item.ts),
      value: Number(item.light),
    }))
    const co2Points: Array<TrendPoint> = historyRecords.map((item) => ({
      time: extractApiTime(item.ts),
      value: Number(item.co2),
    }))
    const hrPoints: Array<TrendPoint> = historyRecords.map((item) => ({
      time: extractApiTime(item.ts),
      value: Number(item.humidity_ratio),
    }))

    const lastHistoryRecord = historyRecords.at(-1)
    const lastHistoryTs = lastHistoryRecord
      ? formatApiDateTime(lastHistoryRecord.ts)
      : null
    const hasNewerLiveSync = Boolean(
      syncDateTime && (!lastHistoryTs || syncDateTime > lastHistoryTs),
    )

    if (hasNewerLiveSync) {
      tempPoints.push({ time: syncTime, value: liveMetrics.temperature })
      humPoints.push({ time: syncTime, value: liveMetrics.humidity })
      lightPoints.push({ time: syncTime, value: liveMetrics.light })
      co2Points.push({ time: syncTime, value: liveMetrics.co2 })
      hrPoints.push({ time: syncTime, value: liveMetrics.humidity_ratio })
    }

    return [
      {
        label: 'Temperature',
        value: liveMetrics.temperature.toFixed(2),
        unit: '°C',
        color: 'orange',
        trend:
          tempPoints.length >= 2
            ? tempPoints
            : buildFlatTrend(liveMetrics.temperature, syncTime),
      },
      {
        label: 'Humidity',
        value: liveMetrics.humidity.toFixed(2),
        unit: '%',
        color: 'blue',
        trend:
          humPoints.length >= 2
            ? humPoints
            : buildFlatTrend(liveMetrics.humidity, syncTime),
      },
      {
        label: 'Light',
        value: liveMetrics.light.toFixed(1),
        unit: 'Lux',
        color: 'teal',
        trend:
          lightPoints.length >= 2
            ? lightPoints
            : buildFlatTrend(liveMetrics.light, syncTime),
      },
      {
        label: 'CO2',
        value: liveMetrics.co2.toFixed(1),
        unit: 'ppm',
        color: 'rose',
        trend:
          co2Points.length >= 2
            ? co2Points
            : buildFlatTrend(liveMetrics.co2, syncTime),
      },
      {
        label: 'Humidity Ratio',
        value: liveMetrics.humidity_ratio.toFixed(5),
        unit: 'kg/kg',
        color: 'purple',
        trend:
          hrPoints.length >= 2
            ? hrPoints
            : buildFlatTrend(liveMetrics.humidity_ratio, syncTime),
      },
    ]
  }, [liveData, roomHistoryQuery.data])

  if (!roomId) return null

  const location = resolveRoomDisplayLocation(roomId)

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-full sm:max-w-2xl md:max-w-3xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 bg-white dark:bg-neutral-n800 rounded-2xl shadow-xl border border-neutral-n30 dark:border-neutral-n700">
        <DialogHeader className="space-y-1 pb-2 border-b border-neutral-n30 dark:border-neutral-n700">
          <div className="flex items-center gap-2 text-tiny-semibold text-primary-600 dark:text-primary-400">
            <Building2 className="w-4 h-4" />
            <span>
              {location.buildingName} · {location.wingName}
            </span>
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-bold text-neutral-n900 dark:text-neutral-n10 flex items-center gap-2.5 flex-wrap">
            <span>Ruangan {roomId}</span>
            {liveData?.connection_status && (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border select-none',
                  liveData.connection_status === 'ONLINE' &&
                    'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50',
                  liveData.connection_status === 'OFFLINE' &&
                    'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-900/50',
                  liveData.connection_status === 'UNKNOWN' &&
                    'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-700',
                )}
              >
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    liveData.connection_status === 'ONLINE' &&
                      'bg-emerald-500 animate-pulse',
                    liveData.connection_status === 'OFFLINE' && 'bg-rose-500',
                    liveData.connection_status === 'UNKNOWN' &&
                      'bg-neutral-400',
                  )}
                />
                <span>
                  {liveData.connection_status === 'ONLINE'
                    ? 'Online'
                    : liveData.connection_status === 'OFFLINE'
                      ? 'Offline'
                      : 'Unknown'}
                </span>
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-small-normal text-muted-foreground flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-neutral-n400" />
            <span>
              Lantai 2 · Departemen Teknik Elektro & Informatika (DTEDI) SV UGM
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="pt-2">
          {canFetchLive && roomLiveQuery.isLoading ? (
            <div className="space-y-4 py-1">
              <div className="flex items-center justify-between">
                <Skeleton className="h-7 w-36" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-8 w-64 rounded-lg" />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[1, 2, 3, 4, 5].map((idx) => (
                  <Skeleton key={idx} className="h-32 w-full rounded-lg" />
                ))}
              </div>
            </div>
          ) : canFetchLive && roomLiveQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <div className="size-10 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <AlertCircle className="size-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-neutral-n900 dark:text-neutral-n100">
                  Gagal memuat metrik sensor ruangan {roomId}
                </p>
                <p className="text-xs text-muted-foreground max-w-md">
                  {roomLiveQuery.error instanceof Error
                    ? roomLiveQuery.error.message
                    : 'Terjadi gangguan koneksi ke server API.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => roomLiveQuery.refetch()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="size-3.5" />
                <span>Coba Lagi</span>
              </button>
            </div>
          ) : liveData && liveData.metrics ? (
            <MetricsGrid
              roomName={liveData.room_id}
              statusLevel={normalizeOccupancyStatus(liveData.occupancy)}
              confidence={
                typeof liveData.confidence === 'number'
                  ? `${liveData.confidence}%`
                  : typeof liveData.accuracy_percent === 'number'
                    ? `${liveData.accuracy_percent}%`
                    : undefined
              }
              updatedAt={
                liveData.last_sync
                  ? `Diperbarui ${formatApiDateTime(liveData.last_sync)}`
                  : 'Belum ada data sinkronisasi'
              }
              metrics={metrics}
              className="max-w-none shadow-none border-0 p-0 bg-transparent"
            />
          ) : liveData ? (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-primary-50 dark:bg-primary-950/40 flex items-center justify-center text-primary-600 dark:text-primary-400 shrink-0">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-lg text-neutral-n900 dark:text-neutral-n10">
                    {liveData.room_id}
                  </h4>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-neutral-n20 dark:bg-neutral-n700 text-tiny-semibold text-neutral-n600 dark:text-neutral-n300 mt-0.5">
                    Menunggu Data Simulator
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-neutral-n10 dark:bg-neutral-n700/60 border border-neutral-n30 dark:border-neutral-n600 text-small-normal text-neutral-n600 dark:text-neutral-n300 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-neutral-n800 dark:text-neutral-n100">
                  <Info className="w-4 h-4 text-primary-600" />
                  <span>Belum Ada Pembacaan Sensor</span>
                </div>
                <p>
                  Ruangan {liveData.room_id} ({location.fullLabel}) belum
                  menerima data dari service Simulator. Data fitur lingkungan
                  dan prediksi okupansi akan tampil secara otomatis melalui
                  WebSocket setelah Simulator mengirim siklus pertama (setiap 30
                  detik).
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-neutral-n30 dark:bg-neutral-n700 flex items-center justify-center text-neutral-n500 shrink-0">
                  <WifiOff className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-lg text-neutral-n900 dark:text-neutral-n10">
                    {roomId}
                  </h4>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-neutral-n30 dark:bg-neutral-n700 text-tiny-semibold text-neutral-n600 dark:text-neutral-n300 mt-0.5">
                    Ruangan Tanpa Perangkat Sensor
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-neutral-n10 dark:bg-neutral-n700/60 border border-neutral-n30 dark:border-neutral-n600 text-small-normal text-neutral-n600 dark:text-neutral-n300 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-neutral-n800 dark:text-neutral-n100">
                  <Info className="w-4 h-4 text-neutral-n500" />
                  <span>Informasi Pemantauan</span>
                </div>
                <p>
                  {liveResult?.notFound
                    ? liveResult.message
                    : `Ruangan ${roomId} (${location.fullLabel}) saat ini belum terpasang perangkat sensor lingkungan. Prediksi okupansi biner secara real-time hanya tersedia pada ruangan yang dilengkapi sensor.`}
                </p>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
