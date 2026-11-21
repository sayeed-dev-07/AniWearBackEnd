import { prisma } from '../lib/prisma.js';

// Shared helper: recalculates averageRating & reviewCount inside the active transaction
const syncProductRatingStats = async (tx, productId) => {
    const stats = await tx.review.aggregate({
        where: { productId },
        _avg: { rating: true },
        _count: { id: true }
    });

    await tx.product.update({
        where: { id: productId },
        data: {
            reviewCount: stats._count.id,
            averageRating: stats._avg.rating
                ? Number(stats._avg.rating.toFixed(2))
                : 0
        }
    });
};

// User: Create a review (1 per user per product)
export const createReview = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const { productId, rating, comment } = req.body;

        const product = await prisma.product.findFirst({
            where: { id: productId, isActive: true },
            select: { id: true }
        });

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        const newReview = await prisma.$transaction(async (tx) => {
            const created = await tx.review.create({
                data: {
                    productId,
                    userId,
                    rating,
                    comment: comment ?? null
                },
                include: {
                    user: { select: { id: true, username: true, avatarUrl: true } }
                }
            });

            await syncProductRatingStats(tx, productId);
            return created;
        });

        return res.status(201).json({
            success: true,
            message: 'Review submitted successfully',
            data: newReview
        });
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(409).json({
                success: false,
                message: 'You have already reviewed this product'
            });
        }
        next(error);
    }
};

// User: Edit own review
export const updateReview = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { rating, comment } = req.body;

        const updatedReview = await prisma.$transaction(async (tx) => {
            const existing = await tx.review.findUnique({ where: { id } });

            if (!existing) {
                const err = new Error('Review not found');
                err.statusCode = 404;
                throw err;
            }

            if (existing.userId !== userId) {
                const err = new Error('You can only edit your own reviews');
                err.statusCode = 403;
                throw err;
            }

            const updated = await tx.review.update({
                where: { id },
                data: {
                    ...(rating !== undefined && { rating }),
                    ...(comment !== undefined && { comment })
                },
                include: {
                    user: { select: { id: true, username: true, avatarUrl: true } }
                }
            });

            // Only recalculate product rating if the numeric score changed
            if (rating !== undefined && rating !== existing.rating) {
                await syncProductRatingStats(tx, existing.productId);
            }

            return updated;
        });

        return res.status(200).json({
            success: true,
            message: 'Review updated successfully',
            data: updatedReview
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        next(error);
    }
};

// User (author) or Admin: Delete a review
export const deleteReview = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const isAdmin = req.user.role === 'ADMIN';

        await prisma.$transaction(async (tx) => {
            const existing = await tx.review.findUnique({ where: { id } });

            if (!existing) {
                const err = new Error('Review not found');
                err.statusCode = 404;
                throw err;
            }

            if (existing.userId !== userId && !isAdmin) {
                const err = new Error('Not authorized to delete this review');
                err.statusCode = 403;
                throw err;
            }

            await tx.review.delete({ where: { id } });
            await syncProductRatingStats(tx, existing.productId);
        });

        return res.status(200).json({
            success: true,
            message: 'Review deleted successfully'
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        next(error);
    }
};