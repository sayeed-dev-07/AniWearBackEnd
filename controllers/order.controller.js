import { prisma } from '../lib/prisma.js';

const VALID_ORDER_STATUSES = new Set(['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED']);


const getEffectivePrice = (variant) => {
    const basePrice = Number(variant.price);
    const discountValue = variant.discountValue ? Number(variant.discountValue) : 0;

    if (variant.discountType === 'PERCENTAGE' && discountValue > 0) {
        return Number((basePrice * (1 - discountValue / 100)).toFixed(2));
    }
    if (variant.discountType === 'FIXED' && discountValue > 0) {
        return Number(Math.max(0, basePrice - discountValue).toFixed(2));
    }
    return Number(basePrice.toFixed(2));
};

const orderInclude = {
    items: {
        include: {
            productVariant: {
                select: {
                    id: true,
                    sku: true,
                    size: true,
                    color: true,
                    product: {
                        select: { id: true, name: true, slug: true, images: true }
                    }
                }
            }
        }
    }
};

export const createOrder = async (req, res, next) => {
    try {
        const userId = req.user?.id || null;
        const { shippingAddress, items, guestName, guestEmail, guestPhone } = req.body;

        // Require guest contact info if the user is not logged in
        if (!userId) {
            const missingFields = [];
            if (!guestName) missingFields.push('guestName');
            if (!guestEmail) missingFields.push('guestEmail');
            if (!guestPhone) missingFields.push('guestPhone');

            if (missingFields.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: `Guest checkout requires: ${missingFields.join(', ')}`
                });
            }
        }

        // Merge duplicate variant IDs if the client sent the same SKU twice
        const mergedQuantities = new Map();
        for (const item of items) {
            const current = mergedQuantities.get(item.productVariantId) || 0;
            mergedQuantities.set(item.productVariantId, current + item.quantity);
        }

        const variantIds = [...mergedQuantities.keys()];

        const createdOrder = await prisma.$transaction(async (tx) => {
            const variants = await tx.productVariant.findMany({
                where: {
                    id: { in: variantIds },
                    product: { isActive: true }
                },
                include: {
                    product: { select: { name: true } }
                }
            });

            if (variants.length !== variantIds.length) {
                const err = new Error('One or more selected product variants are unavailable.');
                err.statusCode = 400;
                throw err;
            }

            let totalAmount = 0;
            const orderItemsData = [];

            for (const variant of variants) {
                const requestedQty = mergedQuantities.get(variant.id);

                const updated = await tx.productVariant.updateMany({
                    where: {
                        id: variant.id,
                        stock: { gte: requestedQty }
                    },
                    data: {
                        stock: { decrement: requestedQty }
                    }
                });

                if (updated.count === 0) {
                    const err = new Error(
                        `Insufficient stock for ${variant.product.name} (${variant.size}${variant.color ? ` / ${variant.color}` : ''}).`
                    );
                    err.statusCode = 400;
                    throw err;
                }

                const priceAtPurchase = getEffectivePrice(variant);
                totalAmount += priceAtPurchase * requestedQty;

                orderItemsData.push({
                    productVariantId: variant.id,
                    quantity: requestedQty,
                    priceAtPurchase
                });
            }

            return tx.order.create({
                data: {
                    userId,
                    guestName: userId ? null : guestName,
                    guestEmail: userId ? null : guestEmail,
                    guestPhone: userId ? null : guestPhone,
                    shippingAddress,
                    totalAmount: Number(totalAmount.toFixed(2)),
                    items: {
                        create: orderItemsData
                    }
                },
                include: orderInclude
            });
        });

        return res.status(201).json({
            success: true,
            message: 'Order placed successfully',
            data: createdOrder
        });
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ success: false, message: error.message });
        }
        next(error);
    }
};

// Guest: Track a guest order by orderId + matching guestEmail
export const trackGuestOrder = async (req, res, next) => {
    try {
        const { orderId, guestEmail } = req.body;

        const order = await prisma.order.findUnique({
            where: { id: orderId },
            include: orderInclude
        });

        if (
            !order ||
            order.userId !== null ||
            !order.guestEmail ||
            order.guestEmail.toLowerCase() !== guestEmail
        ) {
            return res.status(404).json({
                success: false,
                message: 'Order not found'
            });
        }

        return res.status(200).json({
            success: true,
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// User: Get logged-in user's order history (paginated)
export const getMyOrders = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const pageNumber = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limitNumber = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const skip = (pageNumber - 1) * limitNumber;

        const [orders, totalOrders] = await Promise.all([
            prisma.order.findMany({
                where: { userId },
                skip,
                take: limitNumber,
                orderBy: { createdAt: 'desc' },
                include: orderInclude
            }),
            prisma.order.count({ where: { userId } })
        ]);

        const totalPages = Math.ceil(totalOrders / limitNumber);

        return res.status(200).json({
            success: true,
            data: orders,
            meta: {
                total: totalOrders,
                currentPage: pageNumber,
                limit: limitNumber,
                totalPages,
                hasPrevPage: pageNumber > 1,
                hasNextPage: pageNumber < totalPages
            }
        });
    } catch (error) {
        next(error);
    }
};

// User or Admin: Get a single order's details
export const getOrderById = async (req, res, next) => {
    try {
        const { id } = req.params;

        const order = await prisma.order.findUnique({
            where: { id },
            include: {
                ...orderInclude,
                user: { select: { id: true, username: true, email: true } }
            }
        });

        if (!order) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        // Only the order owner or an admin can view it
        if (order.userId !== req.user.id && req.user.role !== 'ADMIN') {
            return res.status(403).json({ success: false, message: 'Not authorized to view this order' });
        }

        return res.status(200).json({
            success: true,
            data: order
        });
    } catch (error) {
        next(error);
    }
};

// User: Cancel own PENDING order (restores stock)
export const cancelMyOrder = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const cancelledOrder = await prisma.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id },
                include: { items: true }
            });

            if (!order || order.userId !== userId) {
                const err = new Error('Order not found');
                err.statusCode = 404;
                throw err;
            }

            if (order.status !== 'PENDING') {
                const err = new Error(`Cannot cancel an order that is already ${order.status}`);
                err.statusCode = 400;
                throw err;
            }

            // Restore variant stock
            for (const item of order.items) {
                await tx.productVariant.update({
                    where: { id: item.productVariantId },
                    data: { stock: { increment: item.quantity } }
                });
            }

            return tx.order.update({
                where: { id },
                data: { status: 'CANCELLED' },
                include: orderInclude
            });
        });

        return res.status(200).json({
            success: true,
            message: 'Order cancelled and stock restored',
            data: cancelledOrder
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        next(error);
    }
};

// Admin: Get all orders (paginated + optional status filter)
export const getAllOrders = async (req, res, next) => {
    try {
        const pageNumber = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limitNumber = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const skip = (pageNumber - 1) * limitNumber;

        const whereClause = {};
        if (typeof req.query.status === 'string') {
            const normalized = req.query.status.trim().toUpperCase();
            if (VALID_ORDER_STATUSES.has(normalized)) {
                whereClause.status = normalized;
            }
        }

        const [orders, totalOrders] = await Promise.all([
            prisma.order.findMany({
                where: whereClause,
                skip,
                take: limitNumber,
                orderBy: { createdAt: 'desc' },
                include: {
                    ...orderInclude,
                    user: { select: { id: true, username: true, email: true } }
                }
            }),
            prisma.order.count({ where: whereClause })
        ]);

        const totalPages = Math.ceil(totalOrders / limitNumber);

        return res.status(200).json({
            success: true,
            data: orders,
            meta: {
                total: totalOrders,
                currentPage: pageNumber,
                limit: limitNumber,
                totalPages,
                hasPrevPage: pageNumber > 1,
                hasNextPage: pageNumber < totalPages
            }
        });
    } catch (error) {
        next(error);
    }
};

// Admin: Update order status (restores stock if cancelling a non-cancelled order)
export const updateOrderStatus = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status: nextStatus } = req.body;

        const updatedOrder = await prisma.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id },
                include: { items: true }
            });

            if (!order) {
                const err = new Error('Order not found');
                err.statusCode = 404;
                throw err;
            }

            if (order.status === 'CANCELLED') {
                const err = new Error('Cannot change status of an already cancelled order');
                err.statusCode = 400;
                throw err;
            }

            if (order.status === 'DELIVERED' && nextStatus === 'CANCELLED') {
                const err = new Error('Cannot cancel an order that has already been delivered');
                err.statusCode = 400;
                throw err;
            }

            // Restore stock when transitioning to CANCELLED
            if (nextStatus === 'CANCELLED') {
                for (const item of order.items) {
                    await tx.productVariant.update({
                        where: { id: item.productVariantId },
                        data: { stock: { increment: item.quantity } }
                    });
                }
            }

            return tx.order.update({
                where: { id },
                data: { status: nextStatus },
                include: orderInclude
            });
        });

        return res.status(200).json({
            success: true,
            message: `Order status updated to ${nextStatus}`,
            data: updatedOrder
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        next(error);
    }
};