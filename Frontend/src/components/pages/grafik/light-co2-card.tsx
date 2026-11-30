import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { LightCo2DataPoint } from './grafik-data'
import { cn } from '#/lib/utils'

export interface LightCo2CardProps {
  data: LightCo2DataPoint[]
  className?: string
}

export function LightCo2Card({ data, className }: LightCo2CardProps) {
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
            Light &amp; CO2
          </h2>
          <p className="text-xs sm:text-sm text-neutral-n600 dark:text-neutral-n400 font-normal mt-0.5">
            Tren fitur intensitas cahaya (Lux) dan kadar karbon dioksida (ppm)
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold text-neutral-n800 dark:text-neutral-n200 self-start sm:self-center">
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-xs bg-[#0D9488] shrink-0" />
            <span>Light (Lux)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-xs bg-[#E11D48] shrink-0" />
            <span>CO2 (ppm)</span>
          </div>
        </div>
      </div>

      <div className="w-full h-64 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="lightGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#0D9488" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="co2Grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#E11D48" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#E11D48" stopOpacity={0.0} />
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
              yAxisId="light"
              domain={[0, 'auto']}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#0D9488', fontSize: 11 }}
              tickFormatter={(val) => `${val} lx`}
            />

            <YAxis
              yAxisId="co2"
              orientation="right"
              domain={[400, 'auto']}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#E11D48', fontSize: 11 }}
              tickFormatter={(val) => `${val} ppm`}
            />

            <Tooltip
              content={({ active, payload, label }) => {
                if (active && payload.length) {
                  const point = payload[0]?.payload as
                    LightCo2DataPoint | undefined
                  const displayTime =
                    point?.fullTime ?? point?.time ?? String(label)

                  return (
                    <div className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-2.5 rounded-lg shadow-md text-xs space-y-1">
                      <div className="font-bold text-neutral-800 dark:text-neutral-200">
                        Waktu: {displayTime}
                      </div>
                      <div className="flex items-center gap-2 text-[#0D9488] font-semibold">
                        <span className="size-2 rounded-full bg-[#0D9488]" />
                        <span>Light: {point?.light.toFixed(1)} Lux</span>
                      </div>
                      <div className="flex items-center gap-2 text-[#E11D48] font-semibold">
                        <span className="size-2 rounded-full bg-[#E11D48]" />
                        <span>CO2: {point?.co2.toFixed(1)} ppm</span>
                      </div>
                    </div>
                  )
                }
                return null
              }}
            />

            <Area
              yAxisId="light"
              type="monotone"
              dataKey="light"
              stroke="#0D9488"
              strokeWidth={2.5}
              fill="url(#lightGrad)"
              dot={
                chartData.length <= 15
                  ? {
                      r: 3.5,
                      strokeWidth: 2,
                      stroke: '#0D9488',
                      fill: '#ffffff',
                    }
                  : false
              }
              activeDot={{ r: 5, strokeWidth: 2 }}
            />

            <Area
              yAxisId="co2"
              type="monotone"
              dataKey="co2"
              stroke="#E11D48"
              strokeWidth={2.5}
              fill="url(#co2Grad)"
              dot={
                chartData.length <= 15
                  ? {
                      r: 3.5,
                      strokeWidth: 2,
                      stroke: '#E11D48',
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
