import { Router } from 'express'
import { getProductDetails, getProducts } from '../controllers/product.controller.js'
import { verifyAdmin, verifyAuth } from '../middlewares/auth.js'
import { addNewProduct, editProduct } from '../controllers/admin.product.controller.js'
import { validateRequest } from '../middlewares/validations.js'
import { createProductSchema, updateProductSchema } from '../validators/schema.js'


export const ProductRoutes = Router()


ProductRoutes.get('/products', getProducts)
ProductRoutes.post('/products', verifyAuth, verifyAdmin, validateRequest(createProductSchema), addNewProduct)

ProductRoutes.get('/products/:slug', getProductDetails)
ProductRoutes.patch('/products/:slug', verifyAuth, verifyAdmin, validateRequest(updateProductSchema), editProduct)