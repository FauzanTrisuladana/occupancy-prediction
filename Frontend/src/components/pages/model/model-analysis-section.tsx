import { BarChart3, CheckCircle2, Grid2X2, Sliders } from 'lucide-react'
import type { ModelInfoData } from '#/services/modelService'
import { cn } from '#/lib/utils'

export interface ModelAnalysisSectionProps {
  data: ModelInfoData
  className?: string
}

const FEATURE_UNITS: Record<string, string> = {
  Temperature: '°C',
  Humidity: '%',
  Light: 'Lux',
  CO2: 'ppm',
  HumidityRatio: 'kg/kg',
}

export function ModelAnalysisSection({
  data,
  className,
}: ModelAnalysisSectionProps) {
  const cm = data.confusion_matrix
  const tn = cm[0][0]
  const fp = cm[0][1]
  const fn = cm[1][0]
  const tp = cm[1][1]

  const correlations = Object.entries(data.dataset.feature_correlations).sort(
    (a, b) => Math.abs(b[1]) - Math.abs(a[1]),
  )

  return (
    <div className={cn('space-y-5', className)}>
      {/* Confusion Matrix & Feature Correlation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Confusion Matrix 2x2 */}
        <div className="lg:col-span-5 bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Grid2X2 className="size-4 text-primary-600" />
            <div>
              <h3 className="text-base font-bold text-neutral-n900 dark:text-neutral-n10">
                Matriks Konfusi (Test Set)
              </h3>
              <p className="text-xs text-muted-foreground">
                Evaluasi pada {data.dataset.test_rows.toLocaleString('id-ID')}{' '}
                data uji biner
              </p>
            </div>
          </div>

          <div className="grid grid-cols-[auto_1fr_1fr] gap-2.5 text-center items-center">
            <div />
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-n500">
              Prediksi: Kosong (0)
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-n500">
              Prediksi: Ada Orang (1)
            </div>

            <div className="text-[11px] font-bold text-neutral-n600 dark:text-neutral-n300 pr-2 text-right">
              Aktual:
              <br />
              Kosong (0)
            </div>
            <div className="rounded-xl p-3.5 bg-success-5 dark:bg-success-950/40 border border-success-20 dark:border-success-80">
              <div className="text-[11px] font-semibold text-success-70 dark:text-success-30">
                True Negative (TN)
              </div>
              <div className="text-2xl font-extrabold text-success-80 dark:text-success-20 tabular-nums mt-0.5">
                {tn.toLocaleString('id-ID')}
              </div>
            </div>
            <div className="rounded-xl p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
              <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                False Positive (FP)
              </div>
              <div className="text-2xl font-extrabold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                {fp.toLocaleString('id-ID')}
              </div>
            </div>

            <div className="text-[11px] font-bold text-neutral-n600 dark:text-neutral-n300 pr-2 text-right">
              Aktual:
              <br />
              Ada Orang (1)
            </div>
            <div className="rounded-xl p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                False Negative (FN)
              </div>
              <div className="text-2xl font-extrabold text-amber-800 dark:text-amber-300 tabular-nums mt-0.5">
                {fn.toLocaleString('id-ID')}
              </div>
            </div>
            <div className="rounded-xl p-3.5 bg-primary-50 dark:bg-primary-950/50 border border-primary-200 dark:border-primary-800">
              <div className="text-[11px] font-semibold text-primary-600 dark:text-primary-300">
                True Positive (TP)
              </div>
              <div className="text-2xl font-extrabold text-primary-800 dark:text-primary-200 tabular-nums mt-0.5">
                {tp.toLocaleString('id-ID')}
              </div>
            </div>
          </div>
        </div>

        {/* 5 ML Features & Correlations */}
        <div className="lg:col-span-7 bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="size-4 text-primary-600" />
            <div>
              <h3 className="text-base font-bold text-neutral-n900 dark:text-neutral-n10">
                5 Fitur Input &amp; Korelasi terhadap Okupansi
              </h3>
              <p className="text-xs text-muted-foreground">
                Rentang nilai valid berdasarkan dataset{' '}
                <code className="font-mono">ocupancy_dataset.csv</code> (
                {data.dataset.total_rows.toLocaleString('id-ID')} baris)
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {correlations.map(([feature, corr]) => {
              const range = data.dataset.feature_ranges[feature]
              const pct = Math.min(100, Math.round(Math.abs(corr) * 100))
              const unit = FEATURE_UNITS[feature] || ''
              const decimals = feature === 'HumidityRatio' ? 6 : 2

              return (
                <div
                  key={feature}
                  className="p-3 rounded-xl bg-neutral-n10 dark:bg-neutral-n700/50 border border-neutral-n30 dark:border-neutral-n600 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-neutral-n900 dark:text-neutral-n10">
                        {feature}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        [{range.min.toFixed(decimals)} –{' '}
                        {range.max.toFixed(decimals)} {unit}]
                      </span>
                    </div>
                    <span className="font-bold text-primary-600 dark:text-primary-300 tabular-nums">
                      r = {corr >= 0 ? `+${corr.toFixed(4)}` : corr.toFixed(4)}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-neutral-n30 dark:bg-neutral-n600 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Benchmark 5 Model Table */}
      <div className="bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-4 text-primary-600" />
          <div>
            <h3 className="text-base font-bold text-neutral-n900 dark:text-neutral-n10">
              Perbandingan 5 Model Klasifikasi (UTS_PPD.ipynb)
            </h3>
            <p className="text-xs text-muted-foreground">
              Seluruh kandidat model dilatih menggunakan{' '}
              <code className="font-mono">StandardScaler</code> pada split 70/30
              (<code className="font-mono">random_state=8</code>)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-neutral-n40 dark:border-neutral-n700 bg-neutral-n10 dark:bg-neutral-n700/60 text-neutral-n700 dark:text-neutral-n200">
                <th className="py-3 px-4 font-bold">Algoritma Model</th>
                <th className="py-3 px-4 font-bold text-right">Accuracy</th>
                <th className="py-3 px-4 font-bold text-right">Precision</th>
                <th className="py-3 px-4 font-bold text-right">Recall</th>
                <th className="py-3 px-4 font-bold text-right">F1-Score</th>
                <th className="py-3 px-4 font-bold text-right">Specificity</th>
              </tr>
            </thead>
            <tbody>
              {data.models_comparison.map((model) => {
                const isBest = model.name === data.model_name
                return (
                  <tr
                    key={model.name}
                    className={cn(
                      'border-b border-neutral-n30/70 dark:border-neutral-n700/70 transition-colors',
                      isBest
                        ? 'bg-primary-50/70 dark:bg-primary-950/30 font-semibold'
                        : 'hover:bg-neutral-n10/60 dark:hover:bg-neutral-n700/30',
                    )}
                  >
                    <td className="py-3 px-4 flex items-center gap-2 text-neutral-n900 dark:text-neutral-n10">
                      <span>{model.name}</span>
                      {isBest && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-600 text-white">
                          <CheckCircle2 className="size-3" />
                          Dipakai
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {(model.accuracy * 100).toFixed(2)}%
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {model.precision_macro.toFixed(4)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {model.recall_macro.toFixed(4)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {model.f1_macro.toFixed(4)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {(model.specificity * 100).toFixed(2)}%
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
