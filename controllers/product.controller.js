import { prisma } from "../lib/prisma.js";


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

        
        const pageNumber = parseInt(page) || 1;
        const limitNumber = parseInt(limit) || 12;

        
        const skip = (pageNumber - 1) * limitNumber;

        
        const whereClause = { isActive: true };

        // --- TEXT SEARCH ---
        if (search) {
           
            whereClause.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } }
            ];
        }

        // --- ARRAY FILTERS (Categories) ---
        if (category) {
            
            const categoriesArray = Array.isArray(category) ? category : [category];

            
            whereClause.category = { in: categoriesArray.map(c => c.toUpperCase()) };
        }

        // --- NESTED RELATION FILTERS (Sizes) ---
        if (size) {
            const sizesArray = Array.isArray(size) ? size : [size];

            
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
        
        if (isHotSale === 'true') whereClause.isHotSale = true;
        if (isFeatured === 'true') whereClause.isFeatured = true;
        if (isNewArrival === 'true') whereClause.isNewArrival = true;

        // --- NUMBER/RANGE FILTERS (Price & Rating) ---
        if (minPrice || maxPrice) {
            whereClause.basePrice = {}; 
            if (minPrice) whereClause.basePrice.gte = parseFloat(minPrice);
            if (maxPrice) whereClause.basePrice.lte = parseFloat(maxPrice);
        }

        if (minRating) {
            whereClause.averageRating = { gte: parseFloat(minRating) };
        }

       

        let safeSortBy = 'createdAt'; // Default sorting

        if (sortBy === 'price') safeSortBy = 'basePrice';
        else if (sortBy === 'rating') safeSortBy = 'averageRating';
        else if (sortBy === 'name') safeSortBy = 'name';

        // Default to descending (newest first, highest price first, etc) unless they ask for 'asc'
        const safeSortOrder = sortOrder === 'asc' ? 'asc' : 'desc';

        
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

        
        res.status(200).json({
            data: products,  
            meta: {         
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