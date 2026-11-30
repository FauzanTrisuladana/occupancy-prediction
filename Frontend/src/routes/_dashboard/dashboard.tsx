import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, Users } from 'lucide-react'
import { DashboardHeader, DashboardHeaderActions } from '#/components/ui'
import { DENAH_ROOMS, Denah } from '#/components/ui/denah'
import type { StatusLevelType } from '#/components/ui/status-level'
import { RoomDetailDialog } from '#/components/pages/dashboard'
import { useWebSocketStatus } from '#/hooks/useOccupancyWebSocket'
import { normalizeOccupancyStatus } from '#/services/roomUtils'
import { getDashboardOverview } from '#/services/dashboardService'

export const Route = createFileRoute('/_dashboard/dashboard')({
  component: DashboardPage,
})

function DashboardPage() {
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const getDashboardOverviewFn = useServerFn(getDashboardOverview)
  const wsState = useWebSocketStatus()

  const overviewQuery = useQuery({
    queryKey: ['dashboard-overview'],
    queryFn: () => getDashboardOverviewFn(),
    refetchInterval: wsState.status === 'connected' ? false : 30000,
    refetchIntervalInBackground: false,
    staleTime: 1000 * 30,
    placeholderData: (previousData) => previousData,
  })

  const overviewRooms = useMemo(() => {
    return overviewQuery.data?.data.rooms ?? []
  }, [overviewQuery.data])

  const roomStatuses = useMemo(() => {
    const statuses: Record<string, StatusLevelType | undefined> = {}
    overviewRooms.forEach((room) => {
      if (
        room.last_sync !== null &&
        room.occupancy !== null &&
        (room.level === 'OCCUPIED' || room.level === 'EMPTY')
      ) {
        statuses[room.room_id] = normalizeOccupancyStatus(room.occupancy)
      }
    })
    return statuses
  }, [overviewRooms])

  const monitoredRoomIds = useMemo(() => {
    return overviewRooms.map((room) => room.room_id)
  }, [overviewRooms])

  const occupiedCount = useMemo(
    () =>
      overviewRooms.filter(
        (room) =>
          room.last_sync !== null &&
          room.occupancy !== null &&
          normalizeOccupancyStatus(room.occupancy) === 'occupied',
      ).length,
    [overviewRooms],
  )

  const emptyCount = useMemo(
    () =>
      overviewRooms.filter(
        (room) =>
          room.last_sync !== null &&
          room.occupancy !== null &&
          normalizeOccupancyStatus(room.occupancy) === 'empty',
      ).length,
    [overviewRooms],
  )

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoomId(roomId)
    if (
      DENAH_ROOMS.some((r) => r.id === roomId) ||
      monitoredRoomIds.includes(roomId)
    ) {
      setIsDialogOpen(true)
    }
  }

  return (
    <>
      <DashboardHeader
        title="Dashboard"
        subtitle="Lihat status okupansi biner seluruh ruangan secara real-time"
        actions={
          <DashboardHeaderActions
            showCountdown={wsState.status !== 'connected'}
            showTimeRange={false}
            onRefresh={() => overviewQuery.refetch()}
            isRefreshing={overviewQuery.isFetching}
            lastUpdatedAt={overviewQuery.dataUpdatedAt}
          />
        }
      />

      {/* Binary Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-xl px-4 py-3 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">
              Total Ruangan Terpantau
            </p>
            <p className="text-2xl font-bold text-neutral-n900 dark:text-neutral-n10 mt-0.5">
              {overviewRooms.length}
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-neutral-n20 dark:bg-neutral-n700 text-neutral-n700 dark:text-neutral-n200">
            Sensor Aktif
          </span>
        </div>

        <div className="bg-white dark:bg-neutral-n800 border border-primary-200 dark:border-primary-800 rounded-xl px-4 py-3 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-primary-700 dark:text-primary-300">
              Ada Orang (Occupied)
            </p>
            <p className="text-2xl font-bold text-primary-700 dark:text-primary-300 mt-0.5">
              {occupiedCount}
            </p>
          </div>
          <div className="size-9 rounded-full bg-primary-50 dark:bg-primary-950/60 text-primary-600 flex items-center justify-center">
            <Users className="size-4" />
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-n800 border border-success-20 dark:border-success-80 rounded-xl px-4 py-3 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-success-70 dark:text-success-30">
              Tidak Ada Orang (Kosong)
            </p>
            <p className="text-2xl font-bold text-success-70 dark:text-success-30 mt-0.5">
              {emptyCount}
            </p>
          </div>
          <div className="size-9 rounded-full bg-success-5 dark:bg-success-950/50 text-success-60 flex items-center justify-center">
            <CheckCircle2 className="size-4" />
          </div>
        </div>
      </div>

      {/* Denah */}
      <Denah
        selectedRoom={selectedRoomId ?? undefined}
        onSelectRoom={handleSelectRoom}
        roomStatuses={roomStatuses}
        showKosong={true}
      />

      {/* Room Detail Dialog */}
      <RoomDetailDialog
        roomId={selectedRoomId}
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        monitoredRoomIds={monitoredRoomIds}
      />
    </>
  )
}
