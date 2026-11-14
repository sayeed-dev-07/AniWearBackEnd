// src/validators/schema.js
import { z } from 'zod';

// --- ENUMS & REUSABLE PREPROCESSORS ---
const ProductCategoryEnum = z.enum(['DRESS', 'SHIRT', 'TSHIRT', 'JACKET', 'PANTS', 'SHOES', 'JERSEY']);
const SizeTypeEnum = z.enum(['CLOTHING', 'PANTS', 'SHOES']);
const DiscountTypeEnum = z.enum(['PERCENTAGE', 'FIXED']);

// Helper to convert form-data strings ("true"/"false") back to actual booleans for Zod
const stringToBoolean = z.preprocess((val) => {
    if (val === 'true') return true;
    if (val === 'false') return false;
    return val;
}, z.boolean().optional());

// --- VARIANTS ---
const variantSchema = z.object({
    sizeType: SizeTypeEnum,
    size: z.string().trim().min(1, "Size cannot be empty"),
    color: z.string().trim().optional(),
    price: z.number().positive("Price must be greater than 0"),
    discountType: DiscountTypeEnum.optional(),
    discountValue: z.number().nonnegative().optional(),
    stock: z.number().int().nonnegative("Stock cannot be negative").default(0),
    sku: z.string().optional()
});

// --- PRODUCT SCHEMA ---
export const createProductSchema = z.object({
    body: z.object({
        name: z.string().trim().min(2, "Product name must be at least 2 characters"),
        description: z.string().trim().optional(),
        category: ProductCategoryEnum,
        brand: z.string().trim().optional(),
        
        // Use the preprocessor to handle stringified booleans from Multer
        isFeatured: stringToBoolean,
        isHotSale: stringToBoolean,
        isNewArrival: stringToBoolean,
        isActive: stringToBoolean,
        
        // Preprocess the stringified JSON array from Multer back into a real array
        variants: z.preprocess((val) => {
            if (typeof val === 'string') {
                try { return JSON.parse(val); } catch (e) { return val; }
            }
            return val;
        }, z.array(variantSchema).min(1, "A product must have at least one variant"))
    })
});

// --- ANNOUNCEMENT SCHEMA ---
export const createAnnouncementSchema = z.object({
    body: z.object({
        title: z.string().trim().min(3, "Title must be at least 3 characters"),
        content: z.string().trim().min(10, "Announcement content is too short"),
        isActive: z.boolean().optional() // No preprocess needed here if not using multer for announcements
    })
});

// --- REVIEW SCHEMA ---
export const createReviewSchema = z.object({
    body: z.object({
        productId: z.string().uuid("Invalid Product ID format"),
        rating: z.number().int("Rating must be a whole number").min(1).max(5),
        comment: z.string().trim().max(500, "Comment cannot exceed 500 characters").optional()
    })
});