import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from '@/components/ui/chart';
import useRatingHistory from '@/hooks/useRatingHistory';
import type { GameType, Profile, RecentPerformance, TimePeriod } from '@/types';
import formatGameTypes from '@/utils/formatGameTypes';
import { DAY } from '@/utils/ratingHistory';

const config = {
  rating: { label: 'Rating', color: 'var(--secondary)' }
} satisfies ChartConfig;

interface RatingChartProps {
  profile: Profile;
  recent: RecentPerformance;
  currentRating?: number;
  mode: GameType;
  period: TimePeriod;
}

export default function RatingChart({
  profile,
  recent,
  currentRating,
  mode,
  period
}: RatingChartProps) {
  const { points, loading, error, retry } = useRatingHistory(
    profile,
    recent,
    mode,
    period,
    currentRating
  );
  const first = points[0];
  const last = points[points.length - 1];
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

  return (
    <Card
      role='region'
      aria-label='Rating history'
      className='gap-3 rounded-2xl bg-panel p-3 sm:gap-5 sm:p-6'
    >
      <div className='flex flex-wrap items-start justify-between gap-2'>
        <div>
          <h2 className='text-lg font-semibold tracking-tight'>
            Rating history
          </h2>
          <p className='text-sm text-muted-foreground'>
            {formatGameTypes(mode)} ·{' '}
            {period === '7' ? 'Rating over time (UTC)' : 'Daily rating (UTC)'}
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
              {Math.abs(change) === 1 ? 'point' : 'points'}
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
            margin={{ top: 6, right: 12 }}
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
              tickMargin={9}
              interval='preserveStartEnd'
              minTickGap={20}
              tickFormatter={value =>
                value === last.time ? 'Today' : tick.format(value * 1000)
              }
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
          </AreaChart>
        </ChartContainer>
      ) : !loading && !error ? (
        <p className='text-sm text-muted-foreground'>
          No rating available for this mode.
        </p>
      ) : null}
      {loading && (
        <p role='status' className='text-sm text-muted-foreground'>
          Loading older ratings…
        </p>
      )}
      {error && (
        <div role='alert' className='flex items-center gap-2 text-sm'>
          Older ratings are unavailable.
          <Button size='sm' variant='outline' onClick={retry}>
            Try again
          </Button>
        </div>
      )}
    </Card>
  );
}
