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
import { gameModeLabel } from '@/utils/gameModes';
import { DAY, ratingTimeline } from '@/utils/ratingHistory';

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
  const history =
    period === 'all'
      ? [
          ...recent.history
            .slice()
            .reverse()
            .flatMap(page => page.ratings?.[mode] ?? []),
          ...recent.ratings[mode]
        ]
      : recent.ratings[mode];
  const points = ratingTimeline(
    history,
    period,
    recent.timestamp,
    currentRating,
    profile.joined
  );
  const first = points[0];
  const last = points[points.length - 1];
  let high = first;
  let low = first;
  for (const point of points) {
    if (point.rating > high.rating) high = point;
    if (point.rating < low.rating) low = point;
  }
  const markers =
    high === low
      ? []
      : [
          { label: 'High', point: high, color: 'var(--success)' },
          { label: 'Low', point: low, color: 'var(--destructive)' }
        ];
  const change = first ? last.rating - first.rating : 0;
  const span = first ? last.time - first.time : 0;
  const intervals = Math.min(6, Math.floor(span / DAY));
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
      className='gap-3 rounded-2xl bg-panel p-3 sm:gap-5 sm:p-6'
    >
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div>
          <h2 className='text-lg font-semibold tracking-tight'>
            Rating History
          </h2>
          <p className='text-sm text-muted-foreground'>
            {gameModeLabel(mode)} ·{' '}
            {period === '7' ? 'Rating Over Time (UTC)' : 'Daily Rating (UTC)'}
          </p>
        </div>
        {intervals > 0 && (
          <div className='text-right tabular-nums'>
            <div
              className={`flex items-center justify-end gap-1 text-sm font-semibold ${change > 0 ? 'text-success' : change < 0 ? 'text-destructive' : 'text-muted-foreground'}`}
            >
              {change !== 0 && <Trend className='size-4' />}
              {change > 0 && '+'}
              {change.toLocaleString('en-US')}{' '}
              {Math.abs(change) === 1 ? 'Point' : 'Points'}
            </div>
            <p className='text-xs text-muted-foreground'>
              {first.rating.toLocaleString('en-US')} →{' '}
              {last.rating.toLocaleString('en-US')}
            </p>
          </div>
        )}
      </div>
      {intervals > 0 ? (
        <ChartContainer
          config={config}
          className='aspect-auto h-48 w-full sm:h-60'
        >
          <AreaChart
            accessibilityLayer
            data={points}
            margin={{ top: 14, right: 12 }}
          >
            <CartesianGrid vertical={false} stroke='var(--border)' />
            <XAxis
              dataKey='time'
              type='number'
              domain={['dataMin', 'dataMax']}
              ticks={Array.from({ length: intervals + 1 }, (_, i) =>
                i === intervals
                  ? last.time
                  : first.time + (span * i) / intervals
              )}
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
            {markers.map(({ label, point, color }) => (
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
                  dy: point === high ? -6 : 6,
                  fill: color,
                  fontWeight: 600,
                  halo: { stroke: 'var(--card)', strokeWidth: 4 },
                  pointerEvents: 'none',
                  'aria-hidden': true
                }}
                role='img'
                aria-label={`${label} Rating ${point.rating.toLocaleString('en-US')} on ${date.format(point.time * 1000)}`}
              />
            ))}
          </AreaChart>
        </ChartContainer>
      ) : (
        <p className='flex h-48 items-center justify-center text-sm text-muted-foreground sm:h-60'>
          No Rating Available for This Format.
        </p>
      )}
    </Card>
  );
}
