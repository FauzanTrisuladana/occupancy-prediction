import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { TempHumidityDataPoint } from './grafik-data'
import { cn } from '#/lib/utils'

export interface TempHumidityCardProps {
  data: TempHumidityDataPoint[]
  className?: string
}

export function TempHumidityCard({ data, className }: TempHumidityCardProps) {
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
            Temperature &amp; Humidity
          </h2>
          <p className="text-xs sm:text-sm text-neutral-n600 dark:text-neutral-n400 font-normal mt-0.5">
            Tren fitur suhu (°C) dan kelembapan relatif (%) per interval waktu
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold text-neutral-n800 dark:text-neutral-n200 self-start sm:self-center">
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-xs bg-[#EA580C] shrink-0" />
            <span>Temperature (°C)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-xs bg-[#267BEE] shrink-0" />
            <span>Humidity (%)</span>
          </div>
        </div>
      </div>

      <div className="w-full h-64 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 10, right: 8, left: -8, bottom: 0 }}
          >
            <defs>
              <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#EA580C" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#EA580C" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="humGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#267BEE" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#267BEE" stopOpacity={0.0} />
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
              yAxisId="temp"
              domain={[18, 25]}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#EA580C', fontSize: 11 }}
              tickFormatter={(val) => `${val}°C`}
            />

            <YAxis
              yAxisId="hum"
              orientation="right"
              domain={[15, 42]}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              tick={{ fill: '#267BEE', fontSize: 11 }}
              tickFormatter={(val) => `${val}%`}
            />

            <Tooltip
              content={({ active, payload, label }) => {
                if (active && payload.length) {
                  const point = payload[0]?.payload as
                    TempHumidityDataPoint | undefined
                  const displayTime =
                    point?.fullTime ?? point?.time ?? String(label)

                  return (
                    <div className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 p-2.5 rounded-lg shadow-md text-xs space-y-1">
                      <div className="font-bold text-neutral-800 dark:text-neutral-200">
                        Waktu: {displayTime}
                      </div>
                      <div className="flex items-center gap-2 text-[#EA580C] font-semibold">
                        <span className="size-2 rounded-full bg-[#EA580C]" />
                        <span>
                          Temperature: {point?.temperature.toFixed(2)} °C
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[#267BEE] font-semibold">
                        <span className="size-2 rounded-full bg-[#267BEE]" />
                        <span>Humidity: {point?.humidity.toFixed(2)} %</span>
                      </div>
                    </div>
                  )
                }
                return null
              }}
            />

            <Area
              yAxisId="temp"
              type="monotone"
              dataKey="temperature"
              stroke="#EA580C"
              strokeWidth={2.5}
              fill="url(#tempGrad)"
              dot={
                chartData.length <= 15
                  ? {
                      r: 3.5,
                      strokeWidth: 2,
                      stroke: '#EA580C',
                      fill: '#ffffff',
                    }
                  : false
              }
              activeDot={{ r: 5, strokeWidth: 2 }}
            />

            <Area
              yAxisId="hum"
              type="monotone"
              dataKey="humidity"
              stroke="#267BEE"
              strokeWidth={2.5}
              fill="url(#humGrad)"
              dot={
                chartData.length <= 15
                  ? {
                      r: 3.5,
                      strokeWidth: 2,
                      stroke: '#267BEE',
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
