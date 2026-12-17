import React from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HealthReading } from '../types/health';
import { formatReadableDateTime, formatShortChartDate } from '../utils/clinical';

interface ChartTargets {
  bpSystolic: number;
  bpDiastolic: number;
  fastingMax: number;
  postMealMax: number;
  /** Optional weight goal in kg (Caregiver admin → Setup → targets). */
  weightGoal?: number;
}

interface ClinicalChartsProps {
  readings: HealthReading[];
  targets?: Partial<ChartTargets>;
}

// Theme-bound colours so charts follow Teal / Blue / Plum / Dark like the rest of the app.
const PRIMARY = 'var(--color-primary)';
const PRIMARY_DEEP = 'var(--color-on-primary-container)';
const AXIS = 'var(--color-on-surface-variant)';
const GRID = 'var(--color-outline-variant)';
const INK = 'var(--color-on-surface)';
// Above-target accent stays amber — it is a clinical signal, not a brand colour.
const ALERT = 'var(--color-warning)';

// Give each data point breathing room; long series scroll horizontally instead of squishing.
const scrollMinWidth = (count: number) => Math.max(320, count * 46);

interface BPChartPoint {
  id: string;
  dateLabel: string;
  fullTime: string;
  systolic: number;
  diastolic: number;
  bpRange: [number, number];
  contextLabel: string;
}

interface BPStemShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: BPChartPoint;
  targetSys?: number;
  targetDia?: number;
}

const BPStemShape: React.FC<BPStemShapeProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  payload,
  targetSys = 130,
  targetDia = 80,
}) => {
  if (!payload) return null;
  const cx = x + width / 2;
  const topY = y;
  const bottomY = y + Math.max(0, height);
  const aboveTarget = payload.systolic >= targetSys || payload.diastolic >= targetDia;
  const sysColor = aboveTarget ? ALERT : PRIMARY;

  return (
    <g>
      <line x1={cx} y1={topY} x2={cx} y2={bottomY} stroke={PRIMARY} strokeWidth={3} strokeLinecap="round" />
      <circle cx={cx} cy={topY} r={6} fill={sysColor} stroke="var(--color-surface)" strokeWidth={2} />
      <circle cx={cx} cy={bottomY} r={6} fill={PRIMARY} stroke="var(--color-surface)" strokeWidth={2} />
      <text x={cx} y={topY - 10} textAnchor="middle" fill={INK} fontSize={12} fontWeight={600} fontFamily="Spline Sans Mono, monospace">
        {payload.systolic}
      </text>
      <text x={cx} y={bottomY + 18} textAnchor="middle" fill={AXIS} fontSize={12} fontWeight={600} fontFamily="Spline Sans Mono, monospace">
        {payload.diastolic}
      </text>
    </g>
  );
};

/** Fluid, full-width card whose chart scrolls horizontally when there are many points. */
const ChartCard: React.FC<{
  title: string;
  subtitle: string;
  legend?: React.ReactNode;
  empty?: boolean;
  emptyLabel: string;
  pointCount: number;
  heightClass?: string;
  children: React.ReactElement;
}> = ({ title, subtitle, legend, empty, emptyLabel, pointCount, heightClass = 'h-72 sm:h-80', children }) => (
  <article className="flex w-full min-w-0 flex-col gap-4 rounded-2xl border border-outline-variant bg-surface p-5 text-on-surface shadow-xs sm:p-6 print-break-avoid">
    <div className="flex flex-col items-start gap-3">
      <div>
        <h3 className="font-headline text-xl font-bold text-on-surface">{title}</h3>
        <p className="font-body text-base text-on-surface-variant">{subtitle}</p>
      </div>
      {legend}
    </div>
    {empty ? (
      <div className="py-12 text-center text-base text-on-surface-variant">{emptyLabel}</div>
    ) : (
      <div className="w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain [contain:inline-size]">
        <div className={heightClass} style={{ minWidth: scrollMinWidth(pointCount) }}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {children}
          </ResponsiveContainer>
        </div>
      </div>
    )}
  </article>
);

export const ClinicalCharts: React.FC<ClinicalChartsProps> = ({ readings, targets }) => {
  const targetSys = targets?.bpSystolic ?? 130;
  const targetDia = targets?.bpDiastolic ?? 80;
  const fastingMax = targets?.fastingMax ?? 7;
  const postMealMax = targets?.postMealMax ?? 8;
  const weightGoal = targets?.weightGoal && targets.weightGoal > 0 ? targets.weightGoal : undefined;

  const chronological = [...readings].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const bpData: BPChartPoint[] = chronological
    .filter((r) => r.systolic !== undefined && r.diastolic !== undefined)
    .map((r) => ({
      id: r.id,
      dateLabel: formatShortChartDate(r.timestamp),
      fullTime: formatReadableDateTime(r.timestamp),
      systolic: r.systolic as number,
      diastolic: r.diastolic as number,
      bpRange: [r.diastolic as number, r.systolic as number],
      contextLabel: r.contextLabel,
    }));

  const glucoseData = chronological
    .filter((r) => r.glucoseMmol !== undefined)
    .map((r) => {
      const ctx = r.glucoseContext ?? 'fasting';
      return {
        id: r.id,
        dateLabel: formatShortChartDate(r.timestamp),
        fullTime: formatReadableDateTime(r.timestamp),
        fastingMmol: ctx === 'fasting' ? r.glucoseMmol : null,
        postMealMmol: ctx === 'post-meal' ? r.glucoseMmol : null,
        contextLabel: r.contextLabel,
      };
    });

  const weightData = chronological
    .filter((r) => r.weightKg !== undefined)
    .map((r) => ({
      id: r.id,
      dateLabel: formatShortChartDate(r.timestamp),
      fullTime: formatReadableDateTime(r.timestamp),
      weightKg: r.weightKg as number,
      weightLabel: `${(r.weightKg as number).toFixed(1)} kg`,
    }));

  return (
    <div className="clinical-charts flex min-w-0 flex-col gap-6">
      {/* CHART 1: Blood Pressure connected range / stem chart */}
      <ChartCard
        title="Blood Pressure Trend (mmHg)"
        subtitle={`Systolic (top) to Diastolic (bottom) with <${targetSys}/${targetDia} target`}
        pointCount={bpData.length}
        empty={bpData.length === 0}
        emptyLabel="Log a blood pressure reading to see the clinical range chart."
        legend={
          <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
            <span className="inline-flex items-center gap-1.5 text-on-success-container">
              <span className="h-3 w-3 rounded-sm border border-success bg-success-container" />
              Normal (&lt;120/80)
            </span>
            <span className="inline-flex items-center gap-1.5 text-on-warning-container">
              <span className="h-3 w-3 rounded-sm border border-warning bg-warning-container" />
              Elevated (120–129)
            </span>
            <span className="inline-flex items-center gap-1.5 text-on-error-container">
              <span className="h-3 w-3 rounded-sm border border-error bg-error-container" />
              Above Target (≥{targetSys})
            </span>
          </div>
        }
      >
        <ComposedChart data={bpData} margin={{ top: 24, right: 12, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="dateLabel" interval="preserveStartEnd" minTickGap={16} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} />
          <YAxis domain={[60, 155]} ticks={[60, 80, 100, 120, 130, 140, 155]} tick={{ fill: AXIS, fontSize: 12 }} width={36} />

          <ReferenceArea y1={60} y2={120} fill="var(--color-success-container)" fillOpacity={0.6} />
          <ReferenceArea y1={120} y2={130} fill="var(--color-warning-container)" fillOpacity={0.5} />
          <ReferenceArea y1={130} y2={140} fill="var(--color-warning-container)" fillOpacity={0.85} />
          <ReferenceArea y1={140} y2={155} fill="var(--color-error-container)" fillOpacity={0.6} />

          <ReferenceLine
            y={targetSys}
            stroke={PRIMARY}
            strokeDasharray="6 4"
            strokeWidth={2}
            label={{ value: `Target Systolic <${targetSys}`, position: 'insideTopRight', fill: PRIMARY_DEEP, fontSize: 12, fontWeight: 600 }}
          />
          <ReferenceLine
            y={targetDia}
            stroke={PRIMARY}
            strokeDasharray="3 4"
            strokeWidth={1.5}
            label={{ value: `Target Diastolic <${targetDia}`, position: 'insideBottomRight', fill: PRIMARY_DEEP, fontSize: 12, fontWeight: 600 }}
          />

          <Tooltip
            trigger="click"
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as BPChartPoint;
              return (
                <div className="rounded-xl border border-outline-variant bg-surface p-3 text-base text-on-surface shadow-md">
                  <p className="font-semibold">{p.fullTime}</p>
                  <p className="font-mono font-semibold text-primary">{p.systolic} / {p.diastolic} mmHg</p>
                  <p className="text-sm text-on-surface-variant">{p.contextLabel}</p>
                </div>
              );
            }}
          />

          <Bar dataKey="bpRange" barSize={24} shape={<BPStemShape targetSys={targetSys} targetDia={targetDia} />} isAnimationActive={false} />
        </ComposedChart>
      </ChartCard>

      {/* CHART 2: Blood glucose fasting vs post-meal */}
      <ChartCard
        title="Blood Sugar Trend (mmol/L)"
        subtitle={`Morning Fasting (4.0–${fastingMax.toFixed(1)}) vs. Evening Post-Meal (4.0–${postMealMax.toFixed(1)})`}
        pointCount={glucoseData.length}
        empty={glucoseData.length === 0}
        emptyLabel="Log a blood sugar reading to see the clinical trend chart."
        legend={
          <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
            <span className="inline-flex items-center gap-2 text-on-surface">
              <span className="h-3.5 w-3.5 rounded-full" style={{ background: PRIMARY }} />
              Morning Fasting
            </span>
            <span className="inline-flex items-center gap-2 text-warning">
              <span className="h-3.5 w-3.5 rounded-full bg-warning" />
              Evening Post-Meal
            </span>
          </div>
        }
      >
        <ComposedChart data={glucoseData} margin={{ top: 20, right: 12, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="dateLabel" interval="preserveStartEnd" minTickGap={16} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} />
          <YAxis domain={[2, 13]} ticks={[2, 4, 6, 7, 8, 10, 12]} tick={{ fill: AXIS, fontSize: 12 }} width={36} />

          <ReferenceArea y1={4.0} y2={fastingMax} fill="var(--color-success-container)" fillOpacity={0.6} />
          <ReferenceArea y1={fastingMax} y2={postMealMax} fill="var(--color-primary-container)" fillOpacity={0.5} />

          <ReferenceLine y={4.0} stroke="var(--color-success)" strokeDasharray="4 4" strokeWidth={1.5} />
          <ReferenceLine
            y={fastingMax}
            stroke={PRIMARY}
            strokeDasharray="5 4"
            strokeWidth={1.5}
            label={{ value: `Fasting Max ${fastingMax.toFixed(1)}`, position: 'insideTopRight', fill: PRIMARY_DEEP, fontSize: 12, fontWeight: 600 }}
          />
          <ReferenceLine
            y={postMealMax}
            stroke="var(--color-warning)"
            strokeDasharray="5 4"
            strokeWidth={1.5}
            label={{ value: `Post-Meal Max ${postMealMax.toFixed(1)}`, position: 'insideTopLeft', fill: 'var(--color-warning)', fontSize: 12, fontWeight: 600 }}
          />

          <Tooltip
            trigger="click"
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof glucoseData)[number];
              const val = p.fastingMmol ?? p.postMealMmol;
              const kind = p.fastingMmol !== null ? 'Morning Fasting' : 'Evening Post-Meal';
              return (
                <div className="rounded-xl border border-outline-variant bg-surface p-3 text-base text-on-surface shadow-md">
                  <p className="font-semibold">{p.fullTime}</p>
                  <p className="font-mono font-semibold text-primary">{val?.toFixed(1)} mmol/L ({kind})</p>
                  <p className="text-sm text-on-surface-variant">{p.contextLabel}</p>
                </div>
              );
            }}
          />

          <Line type="monotone" dataKey="fastingMmol" name="Morning Fasting" stroke={PRIMARY} strokeWidth={2.5} connectNulls dot={{ r: 6, fill: PRIMARY, stroke: 'var(--color-surface)', strokeWidth: 2 }} activeDot={{ r: 8 }} isAnimationActive={false} />
          <Line type="monotone" dataKey="postMealMmol" name="Evening Post-Meal" stroke="var(--color-warning)" strokeWidth={2.5} connectNulls dot={{ r: 6, fill: 'var(--color-warning)', stroke: 'var(--color-surface)', strokeWidth: 2 }} activeDot={{ r: 8 }} isAnimationActive={false} />
        </ComposedChart>
      </ChartCard>

      {/* CHART 3: Weight smooth trend line */}
      <ChartCard
        title="Weight Trend (kg)"
        subtitle={weightGoal ? `Your weight over time, with the goal of ${weightGoal} kg` : 'Your weight over time'}
        pointCount={weightData.length}
        empty={weightData.length === 0}
        emptyLabel="Log a weight measurement to see the trend line."
        heightClass="h-64 sm:h-72"
      >
        <LineChart data={weightData} margin={{ top: 24, right: 32, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
          <XAxis dataKey="dateLabel" interval="preserveStartEnd" minTickGap={16} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} />
          <YAxis
            // Always include the goal so its line is visible even when readings are far from it.
            domain={[
              (dataMin: number) => Math.floor(Math.min(dataMin, weightGoal ?? dataMin) - 2),
              (dataMax: number) => Math.ceil(Math.max(dataMax, weightGoal ?? dataMax) + 2),
            ]}
            allowDecimals={false}
            tick={{ fill: AXIS, fontSize: 12 }}
            width={42}
          />
          {weightGoal && (
            <ReferenceLine
              y={weightGoal}
              stroke="var(--color-success)"
              strokeDasharray="6 4"
              strokeWidth={2}
              ifOverflow="extendDomain"
              label={{ value: `Goal ${weightGoal} kg`, position: 'insideBottomRight', fill: 'var(--color-success)', fontSize: 12, fontWeight: 700 }}
            />
          )}
          <Tooltip
            trigger="click"
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof weightData)[number];
              return (
                <div className="rounded-xl border border-outline-variant bg-surface p-3 text-base text-on-surface shadow-md">
                  <p className="font-semibold">{p.fullTime}</p>
                  <p className="font-mono font-semibold text-primary">{p.weightKg.toFixed(1)} kg</p>
                </div>
              );
            }}
          />
          <Line type="monotone" dataKey="weightKg" stroke={PRIMARY} strokeWidth={3} dot={{ r: 6, fill: PRIMARY, stroke: 'var(--color-surface)', strokeWidth: 2 }} activeDot={{ r: 8 }} isAnimationActive={false}>
            <LabelList dataKey="weightLabel" position="top" offset={12} fill={INK} fontSize={13} fontWeight={600} />
          </Line>
        </LineChart>
      </ChartCard>
    </div>
  );
};
