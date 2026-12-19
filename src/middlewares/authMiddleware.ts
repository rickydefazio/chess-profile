import type { NextApiRequest, NextApiResponse } from 'next';
import { sendError } from '@/server/api';

type Handler = (
  req: NextApiRequest,
  res: NextApiResponse
) => void | Promise<void>;

export default function authMiddleware(handler: Handler) {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    const expected = process.env.NEXT_PUBLIC_API_KEY;
    if (!expected || req.headers['x-api-key'] !== expected)
      return sendError(res, 'UNAUTHORIZED');
    return handler(req, res);
  };
}
