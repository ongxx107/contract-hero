import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');

// Accept a caller's request id only if it is short and boring, so it can't inject into logs.
const SAFE_REQUEST_ID = /^[\w.-]{1,64}$/;

/**
 * Gives every request an id (echoed as X-Request-Id, so a user-reported error
 * can be found in the logs) and writes one log line when the response is sent.
 */
export function requestLogging(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.get('x-request-id');
  const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const started = performance.now();
  res.on('finish', () => {
    const entry = {
      msg: 'request',
      requestId,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: Math.round(performance.now() - started),
    };
    if (res.statusCode >= 500) logger.error(entry);
    else logger.log(entry);
  });

  next();
}
