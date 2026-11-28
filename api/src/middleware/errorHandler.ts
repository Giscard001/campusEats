import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
      serverTime: new Date().toISOString(),
    });
    return;
  }

  // Mongoose duplicate key error
  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000) {
    res.status(409).json({
      code: 'CONFLICT',
      message: 'Cette ressource existe déjà.',
      serverTime: new Date().toISOString(),
    });
    return;
  }

  // Multer file error
  if (typeof err === 'object' && err !== null && 'name' in err && (err as { name?: string }).name === 'MulterError') {
    res.status(400).json({
      code: 'UPLOAD_ERROR',
      message: 'Erreur lors du téléversement du fichier.',
      serverTime: new Date().toISOString(),
    });
    return;
  }

  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'Une erreur serveur est survenue. Réessayez plus tard.',
    serverTime: new Date().toISOString(),
  });
}
