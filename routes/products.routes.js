import { Router } from 'express';
import { getProductDetails, getProducts } from '../controllers/product.controller.js';
import { addNewProduct, deleteProduct, editProduct } from '../controllers/admin.product.controller.js';
import { verifyAdmin, verifyAuth } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validations.js';
import { parseProductImages, validateProductImageBuffers } from '../middlewares/upload.js';
import {
    createProductSchema,
    updateProductSchema,
    productSlugParamsSchema,
} from '../validators/schema.js';

export const ProductRoutes = Router();

ProductRoutes.get('/', getProducts);
ProductRoutes.post(
    '/',
    verifyAuth,
    verifyAdmin,
    parseProductImages,
    validateProductImageBuffers,
    validateRequest(createProductSchema),
    addNewProduct
);

ProductRoutes.get('/:slug', validateRequest(productSlugParamsSchema), getProductDetails);
ProductRoutes.patch(
    '/:slug',
    verifyAuth,
    verifyAdmin,
    parseProductImages,
    validateProductImageBuffers,
    validateRequest(productSlugParamsSchema),
    validateRequest(updateProductSchema),
    editProduct
);
ProductRoutes.delete(
    '/:slug',
    verifyAuth,
    verifyAdmin,
    validateRequest(productSlugParamsSchema),
    deleteProduct
);