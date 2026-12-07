import { prisma } from "../lib/prisma.js";

const VALID_CATEGORIES = new Set([
    'DRESS', 'SHIRT', 'TSHIRT', 'JACKET', 'PANTS', 'SHOES', 'JERSEY'
]);

const getProducts = async (req, res) => {
    try {
        const {
            page,
            limit,
            search,
            category,
            size,
            brand,
            minPrice,
            maxPrice,
            minRating,
            isHotSale,
            isFeatured,
            isNewArrival,
            sortBy,
            sortOrder
        } = req.query;

        // 1. Safe pagination (clamped so negative/huge values never crash Prisma)
        const pageNumber = Math.max(1, parseInt(page, 10) || 1);
        const limitNumber = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));
        const skip = (pageNumber - 1) * limitNumber;

        const whereClause = { isActive: true };

        // 2. Text search
        if (typeof search === 'string' && search.trim()) {
            const term = search.trim();
            whereClause.OR = [
                { name: { contains: term, mode: 'insensitive' } },
                { description: { contains: term, mode: 'insensitive' } }
            ];
        }

        // 3. Category filter (only keep valid Prisma enum values)
        if (category) {
            const rawCategories = Array.isArray(category) ? category : [category];
            const validCategories = rawCategories
                .filter((c) => typeof c === 'string')
                .map((c) => c.trim().toUpperCase())
                .filter((c) => VALID_CATEGORIES.has(c));

            if (validCategories.length > 0) {
                whereClause.category = { in: validCategories };
            }
        }

        // 4. Size filter
        if (size) {
            const rawSizes = Array.isArray(size) ? size : [size];
            const validSizes = rawSizes
                .filter((s) => typeof s === 'string' && s.trim())
                .map((s) => s.trim().toUpperCase());

            if (validSizes.length > 0) {
                whereClause.variants = {
                    some: { size: { in: validSizes } }
                };
            }
        }

        // 5. Exact match & boolean filters
        if (typeof brand === 'string' && brand.trim()) {
            whereClause.brand = { equals: brand.trim(), mode: 'insensitive' };
        }

        if (isHotSale === 'true') whereClause.isHotSale = true;
        if (isFeatured === 'true') whereClause.isFeatured = true;
        if (isNewArrival === 'true') whereClause.isNewArrival = true;

        // 6. Number/range filters (guard against NaN and negatives)
        const parsedMinPrice = parseFloat(minPrice);
        const parsedMaxPrice = parseFloat(maxPrice);
        const hasMinPrice = !Number.isNaN(parsedMinPrice) && parsedMinPrice >= 0;
        const hasMaxPrice = !Number.isNaN(parsedMaxPrice) && parsedMaxPrice >= 0;

        if (hasMinPrice || hasMaxPrice) {
            whereClause.basePrice = {};
            if (hasMinPrice) whereClause.basePrice.gte = parsedMinPrice;
            if (hasMaxPrice) whereClause.basePrice.lte = parsedMaxPrice;
        }

        const parsedMinRating = parseFloat(minRating);
        if (!Number.isNaN(parsedMinRating) && parsedMinRating >= 0 && parsedMinRating <= 5) {
            whereClause.averageRating = { gte: parsedMinRating };
        }

        // 7. Whitelisted sorting
        let safeSortBy = 'createdAt';
        if (sortBy === 'price') safeSortBy = 'basePrice';
        else if (sortBy === 'rating') safeSortBy = 'averageRating';
        else if (sortBy === 'name') safeSortBy = 'name';

        const safeSortOrder = sortOrder === 'asc' ? 'asc' : 'desc';

        const [rawProducts, totalProducts] = await Promise.all([
            prisma.product.findMany({
                where: whereClause,
                skip,
                take: limitNumber,
                orderBy: [
                    { [safeSortBy]: safeSortOrder },
                    { id: 'desc' }
                ],
                include: {
                    variants: {
                        where: { color: { not: null } },
                        select: { color: true },
                        distinct: ['color']
                    }
                }
            }),
            prisma.product.count({ where: whereClause })
        ]);

        const products = rawProducts.map(({ variants, ...product }) => ({
            ...product,
            colors: Array.from(
                new Set(
                    variants
                        .map((v) => v.color?.trim().toLowerCase())
                        .filter(Boolean)
                )
            )
        }));

        const totalPages = Math.ceil(totalProducts / limitNumber);

        return res.status(200).json({
            success: true,
            data: products,
            meta: {
                total: totalProducts,
                currentPage: pageNumber,
                limit: limitNumber,
                totalPages,
                hasPrevPage: pageNumber > 1,
                hasNextPage: pageNumber < totalPages
            }
        });
    } catch (error) {
        console.error('Error in getProducts:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch products' });
    }
};

const getProductDetails = async (req, res, next) => {
    try {
        const { slug } = req.params;

        const product = await prisma.product.findFirst({
            where: {
                slug,
                isActive: true
            },
            include: {
                variants: {
                    orderBy: { price: 'asc' }
                },
                reviews: {
                    take: 10,
                    orderBy: { createdAt: 'desc' },
                    include: {
                        user: {
                            select: { id: true, username: true, displayName: true, avatarUrl: true }
                        }
                    }
                }
            }
        });

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        return res.status(200).json({
            success: true,
            data: product
        });
    } catch (error) {
        next(error);
    }
};

export { getProducts, getProductDetails };
