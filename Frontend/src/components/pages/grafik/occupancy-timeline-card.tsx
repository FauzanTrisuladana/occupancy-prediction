import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { OccupancyDataPoint } from './grafik-data'
import { getOccupancyColor, getOccupancyLabel } from './grafik-data'
import { cn } from '#/lib/utils'

export interface OccupancyTimelineCardProps {
  data: OccupancyDataPoint[]
  className?: string
}

export function OccupancyTimelineCard({
  data,
  className,
}: OccupancyTimelineCardProps) {
  const chartData = data.map((item, idx) => ({
    ...item,
    pointKey: item.pointKey ?? String(idx),
  }))

  return (
    <div
      className={cn(
        'bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-xl p-5 shadow-xs flex flex-col gap-4',
        className,
      )}
    >
      {/* Header & Binary Legends */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-neutral-n900 dark:text-neutral-n100">
            Occupancy Timeline (Biner)
          </h2>
          <p className="text-xs sm:text-sm text-neutral-n600 dark:text-neutral-n400 font-normal mt-0.5">
            Prediksi biner model ML per interval waktu: Ada Orang (1) vs Tidak
            Ada Orang (0)
          </p>
        </div>

        <div className="flex items-center gap-4 flex-wrap text-xs font-semibold text-neutral-n800 dark:text-neutral-n200 self-start sm:self-center">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-[#1166d8] shrink-0" />
            <span>Ada Orang (1)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-[#16a34a] shrink-0" />
            <span>Tidak Ada Orang (0)</span>
          </div>
        </div>
      </div>

      {/* Discrete Binary Bar Chart */}
      <div className="w-full h-56 sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              className="stroke-neutral-200 dark:stroke-neutral-700/60"
            />

            <XAxis
              dataKey="pointKey"
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickFormatter={(value) => {
                const idx = Number(value)
                return Number.isFinite(idx) && chartData[idx]
                  ? chartData[idx].time
                  : String(value)
              }}
            />

            <YAxis
              domain={[0, 1]}
              ticks={[0, 1]}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#64748b', fontSize: 11 }}
              width={90}
              tickFormatter={(value) =>
                Number(value) === 1 ? 'Ada Orang (1)' : 'Kosong (0)'
              }
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload.length) {
                  const entry = payload[0].payload as OccupancyDataPoint
                  const color = getOccupancyColor(entry.status)
                  const label = getOccupancyLabel(entry.status)

                  return (
                    <div className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-3 rounded-lg shadow-md text-xs space-y-1.5">
                      <div className="font-bold text-neutral-800 dark:text-neutral-200">
                        Waktu: {entry.fullTime ?? entry.time}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                          Status: {label} ({entry.occupancyValue})
                        </span>
                      </div>
                      <div className="text-neutral-500 text-[11px] space-y-0.5">
                        <div>
                          Confidence: <strong>{entry.confidence}%</strong>
                          {entry.occupiedRoomsCount !== undefined &&
                            entry.totalRoomsCount !== undefined && (
                              <span>
                                {' '}
                                · {entry.occupiedRoomsCount}/
                                {entry.totalRoomsCount} Ruangan Terisi
                              </span>
                            )}
                        </div>
                        {entry.totalSamples !== undefined &&
                          entry.totalSamples > 1 && (
                            <div>
                              Agregasi:{' '}
                              <strong>
                                {entry.occupancyRate ??
                                  Math.round(
                                    ((entry.occupiedSamples ?? 0) /
                                      entry.totalSamples) *
                                      100,
                                  )}
                                %
                              </strong>{' '}
                              terisi ({entry.occupiedSamples ?? 0}/
                              {entry.totalSamples} sampel)
                            </div>
                          )}
                      </div>
                      <div className="pt-1 border-t border-neutral-200 dark:border-neutral-700 text-[11px] text-neutral-600 dark:text-neutral-300 grid grid-cols-2 gap-x-3 gap-y-0.5">
                        <span>Temp: {entry.temperature.toFixed(2)}°C</span>
                        <span>Hum: {entry.humidity.toFixed(1)}%</span>
                        <span>Light: {entry.light.toFixed(1)} lx</span>
                        <span>CO2: {entry.co2.toFixed(0)} ppm</span>
                      </div>
                    </div>
                  )
                }
                return null
              }}
            />

            <Bar
              dataKey="occupancyValue"
              radius={[6, 6, 0, 0]}
              maxBarSize={42}
              minPointSize={8}
            >
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-bar-${entry.pointKey}-${index}`}
                  fill={getOccupancyColor(entry.status)}
                  className="transition-opacity hover:opacity-85"
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
