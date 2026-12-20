import type { NextApiRequest, NextApiResponse } from 'next';
import { DateTime } from 'luxon';
import { withRequestLimits } from '@/server/requestLimits';
import {
  isArchiveMonth,
  readUsername,
  sendError,
  sendUpstreamError,
  type ApiError
} from '@/server/api';
import type { PerformanceResponse } from '@/types/api';
import { getPerformance } from '@/server/services/performance';

export const config = { maxDuration: 60 };

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<PerformanceResponse | ApiError>
) {
  const username = readUsername(req, res);

  if (!username) return;

  const { before, since } = req.query;
  const now = DateTime.utc();
  const cutoff = now.minus({ days: 365 }).toFormat('yyyy-MM');

  if (
    (before !== undefined && !isArchiveMonth(before, cutoff)) ||
    (since !== undefined &&
      (before !== undefined || !isArchiveMonth(since, now.toFormat('yyyy-MM'))))
  ) {
    return sendError(res, 'INVALID_MONTH');
  }

  // Overview can request saved pages before the profile supplies a join month.
  const includeSaved = !before && !since && req.query.saved === '1';

  try {
    const result = await getPerformance(username, {
      before,
      since,
      cutoff,
      includeSaved,
      recoverMissing: req.query.recover === '1'
    });

    if (result.ratings) {
      res.setHeader(
        'Cache-Control',
        result.provisional ? 'no-store' : 'private, max-age=31536000, immutable'
      );

      return res.status(200).json(result.ratings);
    }

    const { summary, complete } = result;

    if (complete !== undefined) {
      const maxAge = Math.max(
        0,
        Math.floor(summary.timestamp + 3600 - Date.now() / 1000)
      );
      const cacheControl = `private, max-age=${maxAge}`;
      res.setHeader('Cache-Control', complete ? cacheControl : 'no-store');
    }

    res.status(200).json(summary);
  } catch (error) {
    sendUpstreamError(res, error);
  }
}

export default withRequestLimits('performance', handler);
