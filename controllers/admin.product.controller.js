import { prisma } from "../lib/prisma.js";
import { generateUniqueSlug } from "../utils/generateUniqueSlug.js";



const addNewProduct = async (req, res, next) => {
    try {
        const { name, description, category, brand, isFeatured, isHotSale, isNewArrival, variants, isActive } = req.body;
        const slug = generateUniqueSlug(product.name)
        const basePrice = variants?.reduce(
            (min, cur) => min.price < cur.price ? min : cur
        )?.price;

        const newProduct = await prisma.product.create({
            data: {
                name,
                slug,
                description,
                brand,
                category,
                isActive,
                isNewArrival,
                isFeatured,
                isHotSale,
                basePrice,
                variants: {
                    create: variants.map((variant) => ({
                        sizeType: variant.sizeType,
                        size: variant.size,
                        color: variant.color,
                        price: variant.price,
                        discountType: variant.discountType,
                        discountValue: variant.discountValue,
                        stock: variant.stock,
                        sku: variant.sku
                    }))
                }
            }
        })

    } catch (error) {

    }

}