import type { NextApiRequest, NextApiResponse } from 'next';
import { withRequestLimits } from '@/server/requestLimits';
import { readUsername, sendUpstreamError, type ApiError } from '@/server/api';
import type { ProfileResponse } from '@/types/api';
import { loadProfile } from '@/server/services/profile';

export const config = { maxDuration: 15 };

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ProfileResponse | ApiError>
) {
  const username = readUsername(req, res);

  if (!username) return;

  res.setHeader('Cache-Control', 'no-store');

  try {
    const player = await loadProfile(username);
    res.status(200).json(player);
  } catch (error) {
    sendUpstreamError(res, error);
  }
}

export default withRequestLimits('profile', handler);
