import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  XAxis,
  YAxis
} from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from '@/components/ui/chart';
import type {
  GameMode,
  PlayerPerformance,
  PlayerProfile,
  TimePeriod
} from '@/types/domain';
import { gameModeLabel } from '@/domain/modes';
import { DAY } from '@/domain/ratings';
import { ratingSeries } from '@/features/overview/ratingSeries';

const config = {
  rating: { label: 'Rating', color: 'var(--secondary)' }
} satisfies ChartConfig;

interface RatingChartProps {
  profile: PlayerProfile;
  recent: PlayerPerformance;
  currentRating?: number;
  mode: GameMode;
  period: TimePeriod;
}

export default function RatingChart({
  profile,
  recent,
  currentRating,
  mode,
  period
}: RatingChartProps) {
  const { points, first, last, change, span, ticks, markers } = ratingSeries(
    recent,
    mode,
    period,
    currentRating,
    profile.joined
  );
  const Trend = change > 0 ? TrendingUp : TrendingDown;
  const date = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(period === '7' && {
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short'
    })
  });
  const tick = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    ...(span > 180 * DAY
      ? { month: 'short', year: '2-digit' }
      : { month: 'short', day: 'numeric' })
  });

  const formatTick = (time: number) => {
    if (time === last.time) return 'Today';

    return tick
      .formatToParts(time * 1000)
      .map(({ type, value }) => (type === 'year' ? `'${value}` : value))
      .join('');
  };

  return (
    <Card
      role='region'
      aria-label='Rating History'
      className='bg-panel gap-3 rounded-2xl p-3 sm:gap-5 sm:p-6'
    >
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div>
          <h2 className='text-lg font-semibold tracking-tight'>
            Rating History
          </h2>
          <p className='text-muted-foreground text-sm'>
            {gameModeLabel(mode)} ·{' '}
            {period === '7' ? 'Rating Over Time (UTC)' : 'Daily Rating (UTC)'}
          </p>
        </div>
        {ticks.length > 0 && (
          <div className='text-right tabular-nums'>
            <div
              className={`flex items-center justify-end gap-1 text-sm font-semibold ${change > 0 ? 'text-success' : change < 0 ? 'text-destructive' : 'text-muted-foreground'}`}
            >
              {change !== 0 && <Trend className='size-4' />}
              {change > 0 && '+'}
              {change.toLocaleString('en-US')}{' '}
              {Math.abs(change) === 1 ? 'Point' : 'Points'}
            </div>
            <p className='text-muted-foreground text-xs'>
              {first.rating.toLocaleString('en-US')} →{' '}
              {last.rating.toLocaleString('en-US')}
            </p>
          </div>
        )}
      </div>
      {ticks.length > 0 ? (
        <ChartContainer
          config={config}
          className='aspect-auto h-48 w-full sm:h-60'
        >
          <AreaChart
            accessibilityLayer
            data={points}
            margin={{ top: 14, right: 12 }}
          >
            <CartesianGrid
              vertical={false}
              stroke='var(--border)'
            />
            <XAxis
              dataKey='time'
              type='number'
              domain={['dataMin', 'dataMax']}
              ticks={ticks}
              axisLine={false}
              tickLine={false}
              height={34}
              tickMargin={16}
              interval='preserveStartEnd'
              minTickGap={20}
              tickFormatter={formatTick}
            />
            <YAxis
              width={44}
              axisLine={false}
              tickLine={false}
              domain={['dataMin - 10', 'dataMax + 10']}
              allowDecimals={false}
              tickFormatter={value => value.toLocaleString('en-US')}
            />
            <ChartTooltip
              cursor={{
                stroke: 'var(--muted-foreground)',
                strokeDasharray: '3 4'
              }}
              content={
                <ChartTooltipContent
                  labelFormatter={(_, items) =>
                    date.format(items[0].payload.time * 1000)
                  }
                />
              }
            />
            <Area
              dataKey='rating'
              type='linear'
              baseValue='dataMin'
              fill='var(--color-rating)'
              fillOpacity={0.2}
              stroke='var(--color-rating)'
              strokeWidth={2}
              isAnimationActive={false}
              dot={false}
            />
            {markers.map(({ label, point }) => {
              const color =
                label === 'High' ? 'var(--success)' : 'var(--destructive)';

              return (
                <ReferenceDot
                  key={label}
                  x={point.time}
                  y={point.rating}
                  r={5}
                  fill={color}
                  stroke='var(--card)'
                  strokeWidth={2}
                  label={{
                    value: point.rating.toLocaleString('en-US'),
                    position:
                      point.time < first.time + span / 2 ? 'right' : 'left',
                    dy: label === 'High' ? -6 : 6,
                    fill: color,
                    fontWeight: 600,
                    halo: { stroke: 'var(--card)', strokeWidth: 4 },
                    pointerEvents: 'none',
                    'aria-hidden': true
                  }}
                  role='img'
                  aria-label={`${label} Rating ${point.rating.toLocaleString('en-US')} on ${date.format(point.time * 1000)}`}
                />
              );
            })}
          </AreaChart>
        </ChartContainer>
      ) : (
        <p className='text-muted-foreground flex h-48 items-center justify-center text-sm sm:h-60'>
          No Rating Available for This Format.
        </p>
      )}
    </Card>
  );
}
