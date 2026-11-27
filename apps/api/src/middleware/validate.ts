import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

export function validateBody(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', issues: result.error.issues });
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateParams(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', issues: result.error.issues });
      return;
    }
    req.params = result.data as typeof req.params;
    next();
  };
}

/** req.query is read-only in Express 5; parsed, stripped values live in res.locals. */
export function validateQuery(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', issues: result.error.issues });
      return;
    }
    res.locals.query = result.data;
    next();
  };
}
