import { prisma } from "../lib/prisma.js";



export const getProducts = async (req, res) => {

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;


    const skip = (page - 1) * limit;

    try {

        const [posts, totalPosts] = await Promise.all([
            prisma.product.findMany({
                skip: skip,
                take: limit,
                orderBy: { createdAt: 'desc' } // Always order paginated data!
            }),
            prisma.product.count() // Counts every post in the table
        ]);

        // 4. Send a structured standard response
        res.status(200).json({
            status: 'success',
            data: posts,
            meta: {
                total: totalPosts,
                currentPage: page,
                limit: limit,
                totalPages: Math.ceil(totalPosts / limit), // e.g., 45 posts / 10 = 4.5 -> 5 pages
                hasNextPage: page < Math.ceil(totalPosts / limit),
                hasPreviousPage: page > 1,
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch posts" });
    }
};