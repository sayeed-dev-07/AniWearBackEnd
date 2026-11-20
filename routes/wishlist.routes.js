import { Router } from 'express';
import { verifyAuth } from '../middlewares/auth.js';
import { addToWishlist, getWishlist, removeFromWishlist, syncWishlist } from '../controllers/wishlist.controller.js';
import { validateRequest } from '../middlewares/validations.js';
import { syncWishlistSchema, wishlistProductIdBodySchema, wishlistProductIdParamsSchema } from '../validators/schema.js';


export const WishlistRoutes = Router();


WishlistRoutes.use('/', verifyAuth);

WishlistRoutes.get('/', getWishlist);
WishlistRoutes.post('/', validateRequest(wishlistProductIdBodySchema), addToWishlist);
WishlistRoutes.post('/sync', validateRequest(syncWishlistSchema), syncWishlist);
WishlistRoutes.delete('/:productId', validateRequest(wishlistProductIdParamsSchema), removeFromWishlist);