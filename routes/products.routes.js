import { Router } from 'express'
import { getProducts } from '../controllers/product.controller.js'


export const ProductRoutes = Router()

ProductRoutes.get('/products', getProducts)
ProductRoutes.get('/products/:slug')