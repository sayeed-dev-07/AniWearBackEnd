import { prisma } from "../lib/prisma.js";





const getProducts = async (req, res) => {
    try {
        // ==========================================
        // STEP 1: GET DATA FROM THE URL
        // ==========================================
        // Everything after the "?" in your URL is stored in req.query.
        // Example URL: /api/products?page=2&category=SHIRT&minPrice=20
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

        // ==========================================
        // STEP 2: PAGINATION MATH
        // ==========================================
        // If the user doesn't provide a page, default to page 1.
        // If they don't provide a limit, default to 12 products per page.
        const pageNumber = parseInt(page) || 1;
        const limitNumber = parseInt(limit) || 12;

        // "Skip" tells the database how many items to bypass. 
        // If we are on Page 2 with a limit of 12, we must skip the first 12 items. (2 - 1) * 12 = 12.
        const skip = (pageNumber - 1) * limitNumber;

        // ==========================================
        // STEP 3: BUILD THE FILTER OBJECT (The "Where" Clause)
        // ==========================================
        // We start with a base object. We ALWAYS want to hide inactive products from the public.
        const whereClause = { isActive: true };

        // --- TEXT SEARCH ---
        if (search) {
            // Prisma's "OR" lets us search multiple columns.
            // "mode: 'insensitive'" means "shirt" will match "Shirt" or "SHIRT".
            whereClause.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } }
            ];
        }

        // --- ARRAY FILTERS (Categories) ---
        if (category) {
            // If the URL has one category (?category=SHIRT), Express makes it a string.
            // If it has two (?category=SHIRT&category=PANTS), Express makes it an array.
            // This line forces it to ALWAYS be an array so Prisma doesn't crash.
            const categoriesArray = Array.isArray(category) ? category : [category];

            // "in" tells Prisma: find products where the category is IN this array.
            whereClause.category = { in: categoriesArray.map(c => c.toUpperCase()) };
        }

        // --- NESTED RELATION FILTERS (Sizes) ---
        if (size) {
            const sizesArray = Array.isArray(size) ? size : [size];

            // Because "size" lives inside the ProductVariant table, we must look inside it.
            // "some" tells Prisma: return the Product if it has SOME (at least one) variant matching this size.
            whereClause.variants = {
                some: {
                    size: { in: sizesArray.map(s => s.toUpperCase()) }
                }
            };
        }

        // --- EXACT MATCH FILTERS ---
        if (brand) {
            whereClause.brand = { equals: brand, mode: 'insensitive' };
        }

        // --- BOOLEAN FILTERS ---
        // URL queries are ALWAYS strings. We must check if they equal the string 'true'.
        if (isHotSale === 'true') whereClause.isHotSale = true;
        if (isFeatured === 'true') whereClause.isFeatured = true;
        if (isNewArrival === 'true') whereClause.isNewArrival = true;

        // --- NUMBER/RANGE FILTERS (Price & Rating) ---
        if (minPrice || maxPrice) {
            whereClause.basePrice = {}; // Initialize the basePrice object first

            // "gte" = Greater Than or Equal (>=)
            // "lte" = Less Than or Equal (<=)
            if (minPrice) whereClause.basePrice.gte = parseFloat(minPrice);
            if (maxPrice) whereClause.basePrice.lte = parseFloat(maxPrice);
        }

        if (minRating) {
            whereClause.averageRating = { gte: parseFloat(minRating) };
        }

        // ==========================================
        // STEP 4: SAFE SORTING
        // ==========================================
        // Never trust frontend input directly in your orderBy clause (security risk).
        // We map frontend terms (like 'price') to actual database columns (like 'basePrice').

        let safeSortBy = 'createdAt'; // Default sorting

        if (sortBy === 'price') safeSortBy = 'basePrice';
        else if (sortBy === 'rating') safeSortBy = 'averageRating';
        else if (sortBy === 'name') safeSortBy = 'name';

        // Default to descending (newest first, highest price first, etc) unless they ask for 'asc'
        const safeSortOrder = sortOrder === 'asc' ? 'asc' : 'desc';

        // ==========================================
        // STEP 5: FETCH FROM DATABASE
        // ==========================================
        // Promise.all runs both database queries at the EXACT SAME TIME to save time.
        // Query 1 gets the actual 12 products. Query 2 counts the total matching products for our pagination UI.
        const [products, totalProducts] = await Promise.all([

            prisma.product.findMany({
                where: whereClause,
                skip: skip,
                take: limitNumber,
                orderBy: [
                    // Sort by whatever the user chose...
                    { [safeSortBy]: safeSortOrder },
                    // ...and use ID as a tie-breaker so products don't jump around on different pages
                    { id: 'desc' }
                ]
                // Notice we do NOT include variants here! This keeps the query blazing fast.
            }),

            prisma.product.count({
                where: whereClause
            })

        ]);

        // ==========================================
        // STEP 6: SEND THE RESPONSE TO FRONTEND
        // ==========================================
        res.status(200).json({
            data: products, // The array of products to display
            meta: {         // Metadata to help the frontend build the Pagination buttons (1, 2, 3, Next)
                total: totalProducts,
                currentPage: pageNumber,
                limit: limitNumber,
                totalPages: Math.ceil(totalProducts / limitNumber),
                hasPrevPage: pageNumber > 1,
                hasNextPage: pageNumber < Math.ceil(totalProducts / limitNumber)
            }
        });

    } catch (error) {
        console.error("Error in getProducts:", error);
        res.status(500).json({ error: "Failed to fetch products" });
    }
};

const getProductDetails = async (req, res, next) => {
    const { slug } = req.params;
    try {
        const productExist = await prisma.product.findUnique({
            where: {
                slug
            },
            include: {
                variants: true,
                reviews: true // NB: You are completely right! When reviews grow, it is much better to fetch them in a separate paginated API route.
            }
        })
        if (!productExist) {
            return res.status(403).json({
                status: 'error',
                message: 'Product does not exist'
            })
        }
        res.status(200).json({
            status: 'success',
            data: productExist
        })

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch product details" });
    }
}

export { getProducts, getProductDetails }