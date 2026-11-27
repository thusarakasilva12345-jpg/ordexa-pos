import { Response } from 'express';

export function successResponse(res: Response, data: any, status: number = 200) {
    return res.status(status).json(data);
}

export function errorResponse(res: Response, message: string, status: number = 500, details?: any) {
    return res.status(status).json({
        error: message,
        ...(details && { details })
    });
}

export function validationError(res: Response, message: string, fields?: Record<string, string>) {
    return res.status(400).json({
        error: message,
        ...(fields && { fields })
    });
}

export function notFoundResponse(res: Response, resource: string = 'Resource') {
    return res.status(404).json({
        error: `${resource} not found`
    });
}
