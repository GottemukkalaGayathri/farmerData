import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';

/** Validates `req.body` against the given Zod schema before reaching the controller. */
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: result.error.issues.reduce<Record<string, string[]>>((all, issue) => {
          const path = issue.path.join('.') || 'request';
          all[path] = [...(all[path] ?? []), issue.message];
          return all;
        }, {}),
      });
      return;
    }

    req.body = result.data;
    next();
  };
}
