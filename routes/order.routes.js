import { Router } from 'express';
import {
    createOrder,
    trackGuestOrder,
    getMyOrders,
    getOrderById,
    cancelMyOrder,
    getAllOrders,
    updateOrderStatus
} from '../controllers/order.controller.js';
import { verifyAuth, verifyAdmin, optionalAuth } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validations.js';
import {
    createOrderSchema,
    trackOrderSchema,
    orderIdParamsSchema,
    updateOrderStatusSchema
} from '../validators/schema.js';

export const OrderRoutes = Router();

// Admin list route (must be declared BEFORE /orders/:id)
OrderRoutes.get('/all', verifyAuth, verifyAdmin, getAllOrders);

// Guest OR Logged-in user can place an order
OrderRoutes.post('/', optionalAuth, validateRequest(createOrderSchema), createOrder);

// Public guest order tracking (must be declared BEFORE /orders/:id)
OrderRoutes.post('/track', validateRequest(trackOrderSchema), trackGuestOrder);

// Logged-in user routes
OrderRoutes.get('/', verifyAuth, getMyOrders);
OrderRoutes.get('/:id', verifyAuth, validateRequest(orderIdParamsSchema), getOrderById);
OrderRoutes.patch('/:id/cancel', verifyAuth, validateRequest(orderIdParamsSchema), cancelMyOrder);

// Admin status update
OrderRoutes.patch(
    '/:id/status',
    verifyAuth,
    verifyAdmin,
    validateRequest(orderIdParamsSchema),
    validateRequest(updateOrderStatusSchema),
    updateOrderStatus
);