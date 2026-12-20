import type { NextApiRequest, NextApiResponse } from 'next';
import type { HistoryResponse } from '@/types/api';
import { withRequestLimits } from '@/server/requestLimits';
import {
  isArchiveMonth,
  readUsername,
  sendError,
  sendUpstreamError,
  type ApiError
} from '@/server/api';
import { fetchGameArchive } from '@/server/services/history';

export const config = { maxDuration: 60 };

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HistoryResponse | ApiError>
) {
  const username = readUsername(req, res);

  if (!username) return;

  const { month } = req.query;
  const current = new Date().toISOString().slice(0, 7);

  if (!isArchiveMonth(month, current)) return sendError(res, 'INVALID_MONTH');

  try {
    const entry = await fetchGameArchive(username, month);

    if (!entry) return sendError(res, 'PLAYER_NOT_FOUND');

    const ttl = Math.max(0, Math.floor((entry.expires - Date.now()) / 1000));
    res.setHeader('Cache-Control', `private, max-age=${ttl}`);
    res.status(200).json({ games: entry.games });
  } catch (error) {
    sendUpstreamError(res, error);
  }
}

export default withRequestLimits('history', handler);
