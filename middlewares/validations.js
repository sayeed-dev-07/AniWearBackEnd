import { ZodError } from 'zod';

export const validateRequest = (schema) => async (req, res, next) => {
    try {
        // Validates the incoming request against the wrapped schema
        await schema.parseAsync({
            body: req.body,
            query: req.query,
            params: req.params,
        });

        return next();
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                message: "Validation failed",
                errors: error.issues.map(issue => ({
                    field: issue.path.join('.'),
                    message: issue.message
                }))
            });
        }
        return next(error);
    }
};