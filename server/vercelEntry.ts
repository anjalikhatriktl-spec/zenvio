import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServerApp } from './index.ts';

const app = createServerApp();

export default function handler(
  req: IncomingMessage & { url?: string },
  res: ServerResponse
): void {
  if (req.url) {
    const parsed = new URL(req.url, 'http://localhost');
    const zpath = parsed.searchParams.get('__zpath');
    if (zpath) {
      parsed.searchParams.delete('__zpath');
      const qs = parsed.searchParams.toString();
      req.url = zpath + (qs ? `?${qs}` : '');
    }
  }
  app(req, res);
}
