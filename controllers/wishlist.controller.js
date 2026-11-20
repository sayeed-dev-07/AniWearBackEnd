import { prisma } from '../lib/prisma.js';

const productSelect = {
    id: true,
    name: true,
    slug: true,
    category: true,
    brand: true,
    images: true,
    basePrice: true,
    averageRating: true,
    reviewCount: true,
    isHotSale: true,
    isNewArrival: true
};

// Get logged-in user's wishlist (only active products)
export const getWishlist = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const items = await prisma.wishlistItem.findMany({
            where: {
                userId,
                product: { isActive: true }
            },
            orderBy: { createdAt: 'desc' },
            include: {
                product: { select: productSelect }
            }
        });

        return res.status(200).json({
            success: true,
            data: items
        });
    } catch (error) {
        next(error);
    }
};

// Add a single product to wishlist
export const addToWishlist = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const { productId } = req.body;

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

        const wishlistItem = await prisma.wishlistItem.create({
            data: { userId, productId },
            include: {
                product: { select: productSelect }
            }
        });

        return res.status(201).json({
            success: true,
            message: 'Product added to wishlist',
            data: wishlistItem
        });
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(409).json({
                success: false,
                message: 'Product is already in your wishlist'
            });
        }
        next(error);
    }
};

// Remove a single product from wishlist
export const removeFromWishlist = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const { productId } = req.params;

        await prisma.wishlistItem.delete({
            where: {
                userId_productId: { userId, productId }
            }
        });

        return res.status(200).json({
            success: true,
            message: 'Product removed from wishlist'
        });
    } catch (error) {
        if (error.code === 'P2025') {
            return res.status(404).json({
                success: false,
                message: 'Product not found in your wishlist'
            });
        }
        next(error);
    }
};

// Merge guest localStorage wishlist into DB right after login
export const syncWishlist = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const uniqueIds = [...new Set(req.body.productIds)];

        if (uniqueIds.length > 0) {
            // Only insert products that actually exist and are active
            const validProducts = await prisma.product.findMany({
                where: {
                    id: { in: uniqueIds },
                    isActive: true
                },
                select: { id: true }
            });

            if (validProducts.length > 0) {
                await prisma.wishlistItem.createMany({
                    data: validProducts.map((p) => ({
                        userId,
                        productId: p.id
                    })),
                    skipDuplicates: true
                });
            }
        }

        const updatedWishlist = await prisma.wishlistItem.findMany({
            where: {
                userId,
                product: { isActive: true }
            },
            orderBy: { createdAt: 'desc' },
            include: {
                product: { select: productSelect }
            }
        });

        return res.status(200).json({
            success: true,
            message: 'Wishlist synced successfully',
            data: updatedWishlist
        });
    } catch (error) {
        next(error);
    }
};