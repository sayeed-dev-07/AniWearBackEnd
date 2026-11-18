import slugify from 'slugify';
import { prisma } from '../lib/prisma.js';

export const generateUniqueSlug = async (name) => {

    const baseSlug = slugify(name, {
        lower: true,
        strict: true,
        trim: true
    });

    let uniqueSlug = baseSlug;
    let counter = 1;


    while (true) {
        const existingProduct = await prisma.product.findUnique({
            where: { slug: uniqueSlug }
        });

        if (!existingProduct) {
            break;
        }

        uniqueSlug = `${baseSlug}-${counter}`;
        counter++;
    }

    return uniqueSlug;
};