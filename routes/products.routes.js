import { Router } from 'express'
import { getProductDetails, getProducts } from '../controllers/product.controller.js'
import { verifyAdmin, verifyAuth } from '../middlewares/auth.js'


export const ProductRoutes = Router()


ProductRoutes.get('/products', getProducts)
ProductRoutes.get('/products/:slug', getProductDetails)
ProductRoutes.post('/products', verifyAuth, verifyAdmin, (req, res) => {
    res.status(201).json({ message: 'Product created successfully' })
})