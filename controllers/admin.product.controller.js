import { prisma } from "../lib/prisma.js";
import { generateUniqueSlug } from "../utils/generateUniqueSlug.js";

const addNewProduct = async (req, res, next) => {
    try {
        const {
            name,
            description,
            category,
            brand,
            isFeatured,
            isHotSale,
            isNewArrival,
            variants,
            isActive
        } = req.body;

        // 1. FAIL-FAST VALIDATION: Block duplicate variants before touching the DB
        if (variants && variants.length > 0) {
            const seenCombinations = new Set();
            for (const variant of variants) {
                const comboKey = `${variant.color || 'BASE'}-${variant.size}`.toUpperCase();
                if (seenCombinations.has(comboKey)) {
                    return res.status(400).json({
                        success: false,
                        message: `Duplicate variant detected: ${variant.color || 'Base Color'} - ${variant.size}. Each variant must be unique.`
                    });
                }
                seenCombinations.add(comboKey);
            }
        }

        const slug = await generateUniqueSlug(name);

        const prices = variants.map(v => v.price);
        const basePrice = Math.min(...prices);

        const images = req.files ? req.files.map(file => file.path) : [];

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
                images,
                variants: {
                    create: variants.map((variant) => {
                        // Clean, index-free SKU generation
                        const sku = `${slug}-${variant.color || 'BASE'}-${variant.size}`
                            .toUpperCase()
                            .replace(/[^A-Z0-9-]/g, '');

                        return {
                            sizeType: variant.sizeType,
                            size: variant.size,
                            color: variant.color,
                            price: variant.price,
                            discountType: variant.discountType,
                            discountValue: variant.discountValue,
                            stock: variant.stock,
                            sku
                        }
                    })
                }
            },
            include: {
                variants: true
            }
        });

        return res.status(201).json({
            success: true,
            message: "Product created successfully",
            data: newProduct
        });

    } catch (error) {
        if (error.code === 'P2002' && error.meta?.target?.includes('slug')) {
            return res.status(400).json({ success: false, message: "A product with this name already exists." });
        }
        next(error);
    }
}

const editProduct = async (req, res, next) => {
    try {
        const { slug } = req.params;

        const product = await prisma.product.findUnique({
            where: { slug }
        });

        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        const updateData = { ...req.body };

        if (updateData.variants && updateData.variants.length > 0) {

            // 1. FAIL-FAST VALIDATION: Block duplicate variants before touching the DB
            const seenCombinations = new Set();
            for (const variant of updateData.variants) {
                const comboKey = `${variant.color || 'BASE'}-${variant.size}`.toUpperCase();
                if (seenCombinations.has(comboKey)) {
                    return res.status(400).json({
                        success: false,
                        message: `Duplicate variant detected: ${variant.color || 'Base Color'} - ${variant.size}. Each variant must be unique.`
                    });
                }
                seenCombinations.add(comboKey);
            }

            const prices = updateData.variants.map(v => v.price);
            updateData.basePrice = Math.min(...prices);

            const existingVariants = updateData.variants.filter(v => v.id);
            const newVariants = updateData.variants.filter(v => !v.id);

            const variantsToKeep = existingVariants.map(v => v.id);

            updateData.variants = {
                deleteMany: {
                    id: { notIn: variantsToKeep }
                }
            };

            if (existingVariants.length > 0) {
                updateData.variants.update = existingVariants.map((variant) => ({
                    where: { id: variant.id },
                    data: {
                        sizeType: variant.sizeType,
                        size: variant.size,
                        color: variant.color,
                        price: variant.price,
                        discountType: variant.discountType,
                        discountValue: variant.discountValue,
                        stock: variant.stock
                    }
                }));
            }

            if (newVariants.length > 0) {
                // Because of the fail-fast validation, we no longer need the index logic here!
                updateData.variants.create = newVariants.map((variant) => {
                    const generatedSku = `${slug}-${variant.color || 'BASE'}-${variant.size}`
                        .toUpperCase()
                        .replace(/[^A-Z0-9-]/g, '');

                    return {
                        sizeType: variant.sizeType,
                        size: variant.size,
                        color: variant.color,
                        price: variant.price,
                        discountType: variant.discountType,
                        discountValue: variant.discountValue,
                        stock: variant.stock,
                        sku: generatedSku
                    };
                });
            }
        }

        const updatedProduct = await prisma.product.update({
            where: { slug },
            data: updateData,
            include: { variants: true }
        });

        return res.status(200).json({
            success: true,
            message: "Product updated successfully",
            data: updatedProduct
        });
    } catch (error) {
        if (error.code === 'P2002' && error.meta?.target?.includes('sku')) {
            return res.status(400).json({ success: false, message: "A variant SKU collision occurred in the database." });
        }
        next(error);
    }
}

export {
    addNewProduct, editProduct
}