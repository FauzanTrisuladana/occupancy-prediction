import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { HumidityRatioDataPoint } from './grafik-data'
import { cn } from '#/lib/utils'

export interface HumidityRatioCardProps {
  data: HumidityRatioDataPoint[]
  className?: string
}

export function HumidityRatioCard({ data, className }: HumidityRatioCardProps) {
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-neutral-n900 dark:text-neutral-n100">
            Humidity Ratio
          </h2>
          <p className="text-xs sm:text-sm text-neutral-n600 dark:text-neutral-n400 font-normal mt-0.5">
            Rasio kelembapan absolut (kg uap air / kg udara kering) per interval
            waktu
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-n800 dark:text-neutral-n200 self-start sm:self-center">
          <span className="size-3 rounded-xs bg-[#7C3AED] shrink-0" />
          <span>HumidityRatio (kg/kg)</span>
        </div>
      </div>

      <div className="w-full h-56 sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 10, right: 12, left: 6, bottom: 0 }}
          >
            <defs>
              <linearGradient id="hrGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#7C3AED" stopOpacity={0.0} />
              </linearGradient>
            </defs>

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
              domain={[0.0025, 0.0066]}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickFormatter={(val) => Number(val).toFixed(4)}
            />

            <Tooltip
              content={({ active, payload, label }) => {
                if (active && payload.length) {
                  const point = payload[0]?.payload as
                    HumidityRatioDataPoint | undefined
                  const displayTime =
                    point?.fullTime ?? point?.time ?? String(label)

                  return (
                    <div className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-2.5 rounded-lg shadow-md text-xs space-y-1">
                      <div className="font-bold text-neutral-800 dark:text-neutral-200">
                        Waktu: {displayTime}
                      </div>
                      <div className="flex items-center gap-2 text-[#7C3AED] font-semibold">
                        <span className="size-2 rounded-full bg-[#7C3AED]" />
                        <span>
                          HumidityRatio: {point?.humidityRatio.toFixed(6)} kg/kg
                        </span>
                      </div>
                    </div>
                  )
                }
                return null
              }}
            />

            <Area
              type="monotone"
              dataKey="humidityRatio"
              stroke="#7C3AED"
              strokeWidth={2.5}
              fill="url(#hrGrad)"
              dot={
                chartData.length <= 15
                  ? {
                      r: 3.5,
                      strokeWidth: 2,
                      stroke: '#7C3AED',
                      fill: '#ffffff',
                    }
                  : false
              }
              activeDot={{ r: 5, strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
