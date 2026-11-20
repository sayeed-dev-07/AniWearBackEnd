import { prisma } from '../lib/prisma.js';
import { generateUniqueSlug } from '../utils/generateUniqueSlug.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../config/cloudinary.js';

const MAX_PRODUCT_IMAGES = 6;

export const addNewProduct = async (req, res, next) => {
    const uploadedImages = [];

    try {
        const {
            name,
            description,
            category,
            brand,
            isFeatured,
            isHotSale,
            isNewArrival,
            isActive,
            variants
        } = req.body;

        // 1. Validate images count before doing any work
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one product image is required.'
            });
        }
        if (req.files.length > MAX_PRODUCT_IMAGES) {
            return res.status(400).json({
                success: false,
                message: `A product can have at most ${MAX_PRODUCT_IMAGES} images.`
            });
        }

        // 2. Fail-fast duplicate variant check
        const seenCombinations = new Set();
        for (const variant of variants) {
            const comboKey = `${variant.sizeType}-${variant.color || 'BASE'}-${variant.size}`.toUpperCase();
            if (seenCombinations.has(comboKey)) {
                return res.status(400).json({
                    success: false,
                    message: `Duplicate variant detected: ${variant.color || 'Base Color'} - ${variant.size}.`
                });
            }
            seenCombinations.add(comboKey);
        }

        const slug = await generateUniqueSlug(name);
        const basePrice = Math.min(...variants.map((v) => v.price));

        // 3. Upload to Cloudinary (track each URL immediately for safe rollback)
        await Promise.all(
            req.files.map(async (file) => {
                const url = await uploadToCloudinary(file.buffer);
                uploadedImages.push(url);
            })
        );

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
                images: uploadedImages,
                variants: {
                    create: variants.map((variant) => ({
                        sizeType: variant.sizeType,
                        size: variant.size,
                        color: variant.color,
                        price: variant.price,
                        discountType: variant.discountType,
                        discountValue: variant.discountValue,
                        stock: variant.stock,
                        sku: `${slug}-${variant.color || 'BASE'}-${variant.size}`
                            .toUpperCase()
                            .replace(/[^A-Z0-9-]/g, '')
                    }))
                }
            },
            include: { variants: true }
        });

        return res.status(201).json({
            success: true,
            message: 'Product created successfully',
            data: newProduct
        });
    } catch (error) {
        if (uploadedImages.length > 0) {
            await deleteFromCloudinary(uploadedImages);
        }
        if (error.code === 'P2002') {
            return res.status(400).json({
                success: false,
                message: 'A product with this slug or variant SKU already exists.'
            });
        }
        next(error);
    }
};

export const editProduct = async (req, res, next) => {
    const newlyUploadedImages = [];

    try {
        const { slug } = req.params;
        const incomingFiles = req.files || [];

        if (Object.keys(req.body).length === 0 && incomingFiles.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Provide at least one field or image to update.'
            });
        }

        const product = await prisma.product.findUnique({
            where: { slug },
            include: { variants: true }
        });

        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        const updateData = { ...req.body };
        const imagesToDelete = req.body.deleteImages || [];
        delete updateData.deleteImages; 

        
        const isUpdatingImages = imagesToDelete.length > 0 || incomingFiles.length > 0;
        let keptImages = product.images;

        if (isUpdatingImages) {
            
            const invalidUrls = imagesToDelete.filter((url) => !product.images.includes(url));
            if (invalidUrls.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: 'One or more URLs in deleteImages do not belong to this product.'
                });
            }

            const deleteSet = new Set(imagesToDelete);
            keptImages = product.images.filter((url) => !deleteSet.has(url));

            const totalImagesAfterUpdate = keptImages.length + incomingFiles.length;

            if (totalImagesAfterUpdate > MAX_PRODUCT_IMAGES) {
                const remainingSlots = MAX_PRODUCT_IMAGES - keptImages.length;
                return res.status(400).json({
                    success: false,
                    message: `A product can have at most ${MAX_PRODUCT_IMAGES} images. After deletions you have ${keptImages.length}, so you can only upload up to ${remainingSlots} more.`
                });
            }

            if (totalImagesAfterUpdate === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'A product must keep at least one image. Upload a replacement before deleting the last image.'
                });
            }
        }

        // 2. Validate & prepare variants (update + create only; no deleteMany)
        if (updateData.variants && updateData.variants.length > 0) {
            const seenCombinations = new Set();
            for (const variant of updateData.variants) {
                const comboKey = `${variant.sizeType}-${variant.color || 'BASE'}-${variant.size}`.toUpperCase();
                if (seenCombinations.has(comboKey)) {
                    return res.status(400).json({
                        success: false,
                        message: `Duplicate variant detected: ${variant.color || 'Base Color'} - ${variant.size}.`
                    });
                }
                seenCombinations.add(comboKey);
            }

            const existingVariants = updateData.variants.filter((v) => v.id);
            const newVariants = updateData.variants.filter((v) => !v.id);

            const productVariantIds = new Set(product.variants.map((v) => v.id));
            if (existingVariants.some((v) => !productVariantIds.has(v.id))) {
                return res.status(400).json({
                    success: false,
                    message: 'One or more variant IDs do not belong to this product.'
                });
            }

            // Recalculate basePrice across untouched DB variants + incoming updates/creates
            const incomingIds = new Set(existingVariants.map((v) => v.id));
            const untouchedPrices = product.variants
                .filter((v) => !incomingIds.has(v.id))
                .map((v) => Number(v.price));
            const incomingPrices = updateData.variants.map((v) => Number(v.price));
            updateData.basePrice = Math.min(...untouchedPrices, ...incomingPrices);

            updateData.variants = {};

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
                updateData.variants.create = newVariants.map((variant) => ({
                    sizeType: variant.sizeType,
                    size: variant.size,
                    color: variant.color,
                    price: variant.price,
                    discountType: variant.discountType,
                    discountValue: variant.discountValue,
                    stock: variant.stock,
                    sku: `${slug}-${variant.color || 'BASE'}-${variant.size}`
                        .toUpperCase()
                        .replace(/[^A-Z0-9-]/g, '')
                }));
            }
        }

        // 3. Upload new images to Cloudinary now that all validation passed
        if (isUpdatingImages) {
            if (incomingFiles.length > 0) {
                await Promise.all(
                    incomingFiles.map(async (file) => {
                        const url = await uploadToCloudinary(file.buffer);
                        newlyUploadedImages.push(url); // Track immediately for rollback safety
                    })
                );
            }
            updateData.images = [...keptImages, ...newlyUploadedImages];
        }

        const updatedProduct = await prisma.product.update({
            where: { slug },
            data: updateData,
            include: { variants: true }
        });

        // 4. Delete removed images from Cloudinary ONLY after DB update succeeds
        if (imagesToDelete.length > 0) {
            await deleteFromCloudinary(imagesToDelete);
        }

        return res.status(200).json({
            success: true,
            message: 'Product updated successfully',
            data: updatedProduct
        });
    } catch (error) {
        // Rollback only newly uploaded images if DB update fails
        if (newlyUploadedImages.length > 0) {
            await deleteFromCloudinary(newlyUploadedImages);
        }
        if (error.code === 'P2002') {
            return res.status(400).json({
                success: false,
                message: 'A variant with this color and size (or SKU) already exists for this product.'
            });
        }
        next(error);
    }
};

export const deleteProduct = async (req, res, next) => {
    try {
        const { slug } = req.params;

        const product = await prisma.product.findUnique({
            where: { slug },
            include: {
                variants: {
                    include: {
                        _count: { select: { orderItems: true } }
                    }
                }
            }
        });

        if (!product) {
            return res.status(404).json({ success: false, message: 'Product not found' });
        }

        const hasOrders = product.variants.some((v) => v._count.orderItems > 0);

        // If ordered before -> Soft Delete (keep Cloudinary images for past order receipts)
        if (hasOrders) {
            const archivedProduct = await prisma.product.update({
                where: { slug },
                data: { isActive: false }
            });

            return res.status(200).json({
                success: true,
                message: 'Product has existing orders, so it was archived instead of permanently deleted.',
                data: archivedProduct
            });
        }

        // If never ordered -> Hard Delete + clean up Cloudinary storage
        const deletedProduct = await prisma.product.delete({
            where: { slug }
        });

        if (product.images.length > 0) {
            await deleteFromCloudinary(product.images);
        }

        return res.status(200).json({
            success: true,
            message: 'Product permanently deleted',
            data: deletedProduct
        });
    } catch (error) {
        if (error.code === 'P2003') {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete this product because it is referenced in existing orders.'
            });
        }
        next(error);
    }
};