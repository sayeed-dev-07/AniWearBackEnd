import { ZodError } from 'zod';

export const validateRequest = (schema) => async (req, res, next) => {
    try {
        const parsed = await schema.parseAsync({
            body: req.body,
            query: req.query,
            params: req.params,
        });

        if (parsed.body) {
            req.body = parsed.body;
        }
        if (parsed.query) {
            req.validatedQuery = parsed.query;
        }

        return next();
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: error.issues.map((issue) => ({
                    field: issue.path.join('.'),
                    message: issue.message
                }))
            });
        }
        return next(error);
    }
};