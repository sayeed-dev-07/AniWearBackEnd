import { Router } from 'express';
import {
    createReview,
    updateReview,
    deleteReview
} from '../controllers/review.controller.js';
import { verifyAuth } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validations.js';
import {
    createReviewSchema,
    reviewIdParamsSchema,
    updateReviewSchema
} from '../validators/schema.js';

export const ReviewRoutes = Router();

// All review write operations require authentication
ReviewRoutes.use(verifyAuth);

ReviewRoutes.post('/', validateRequest(createReviewSchema), createReview);
ReviewRoutes.patch(
    '/:id',
    validateRequest(reviewIdParamsSchema),
    validateRequest(updateReviewSchema),
    updateReview
);
ReviewRoutes.delete('/:id', validateRequest(reviewIdParamsSchema), deleteReview);