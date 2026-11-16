// src/validators/schema.js
import { z } from 'zod';

// --- ENUMS & REUSABLE PREPROCESSORS ---
const ProductCategoryEnum = z.enum(
    ['DRESS', 'SHIRT', 'TSHIRT', 'JACKET', 'PANTS', 'SHOES', 'JERSEY'],
    { error: (issue) => issue.input === undefined ? "Category is required" : "Invalid category selected" }
);

const SizeTypeEnum = z.enum(
    ['CLOTHING', 'PANTS', 'SHOES'],
    { error: (issue) => issue.input === undefined ? "Size type is required" : "Invalid size type" }
);

const DiscountTypeEnum = z.enum(
    ['PERCENTAGE', 'FIXED'],
    { error: (issue) => "Invalid discount type" }
);

// Helper to convert form-data strings ("true"/"false") back to actual booleans for Zod
const stringToBoolean = z.preprocess((val) => {
    if (val === 'true') return true;
    if (val === 'false') return false;
    return val;
}, z.boolean({ error: (issue) => "Must be a boolean value" }).optional());

// --- VARIANTS ---
const variantSchema = z.object({
    sizeType: SizeTypeEnum,
    size: z.string({
        error: (issue) => issue.input === undefined ? "Size is required" : "Size must be text"
    })
        .trim()
        .min(1, { error: "Size cannot be empty" }),
        
    color: z.string({
        error: (issue) => "Color must be text"
    }).trim().optional(),
    
    price: z.number({
        error: (issue) => issue.input === undefined ? "Price is required" : "Price must be a number"
    }).positive({ error: "Price must be greater than 0" }),
    
    discountType: DiscountTypeEnum.optional(),
    
    discountValue: z.number({
        error: (issue) => "Discount value must be a number"
    }).nonnegative({ error: "Discount cannot be negative" }).optional(),
    
    stock: z.number({
        error: (issue) => "Stock must be a number"
    })
        .int({ error: "Stock must be an integer" })
        .nonnegative({ error: "Stock cannot be negative" })
        .default(0),
        
    sku: z.string({
        error: (issue) => "SKU must be text"
    }).optional()
});

// --- PRODUCT SCHEMA ---
export const createProductSchema = z.object({
    body: z.object({
        name: z.string({
            error: (issue) => issue.input === undefined ? "Product name is required" : "Product name must be text"
        })
            .trim()
            .min(2, { error: "Product name must be at least 2 characters" }),
            
        description: z.string({
            error: (issue) => "Description must be text"
        }).trim().optional(),
        
        category: ProductCategoryEnum,
        
        brand: z.string({
            error: (issue) => "Brand must be text"
        }).trim().optional(),
        
        isFeatured: stringToBoolean,
        isHotSale: stringToBoolean,
        isNewArrival: stringToBoolean,
        isActive: stringToBoolean,
        
        variants: z.preprocess((val) => {
            if (typeof val === 'string') {
                try { return JSON.parse(val); } catch (e) { return val; }
            }
            return val;
        }, z.array(variantSchema, {
            error: (issue) => issue.input === undefined ? "Variants are required" : "Variants must be an array"
        }).min(1, { error: "A product must have at least one variant" }))
    })
});

// --- ANNOUNCEMENT SCHEMA ---
export const createAnnouncementSchema = z.object({
    body: z.object({
        title: z.string({
            error: (issue) => issue.input === undefined ? "Title is required" : "Title must be text"
        })
            .trim()
            .min(3, { error: "Title must be at least 3 characters" }),
            
        content: z.string({
            error: (issue) => issue.input === undefined ? "Content is required" : "Content must be text"
        })
            .trim()
            .min(10, { error: "Announcement content is too short" }),
            
        isActive: z.boolean({
            error: (issue) => "isActive must be a boolean"
        }).optional()
    })
});

// --- REVIEW SCHEMA ---
export const createReviewSchema = z.object({
    body: z.object({
        productId: z.string({
            error: (issue) => issue.input === undefined ? "Product ID is required" : "Product ID must be text"
        }).regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, { error: "Invalid Product ID format" }),
        
        rating: z.number({
            error: (issue) => issue.input === undefined ? "Rating is required" : "Rating must be a number"
        })
            .int({ error: "Rating must be a whole number" })
            .min(1, { error: "Rating must be at least 1" })
            .max(5, { error: "Rating cannot exceed 5" }),
            
        comment: z.string({
            error: (issue) => "Comment must be text"
        })
            .trim()
            .max(500, { error: "Comment cannot exceed 500 characters" })
            .optional()
    })
});

// --- AUTH SCHEMA ---
export const registerSchema = z.object({
    body: z.object({
        username: z.string({
            error: (issue) => issue.input === undefined ? "Username is required" : "Username must be text",
        })
            .min(3, { error: "Username must be at least 3 characters" })
            .max(20, { error: "Username must be less than 20 characters" })
            .regex(/^[a-zA-Z0-9_]+$/, { error: "Username can only contain letters, numbers, and underscores" }),

        email: z.email({
            error: (issue) => issue.input === undefined ? "Email is required" : "Invalid email address format",
        }),

        password: z.string({
            error: (issue) => issue.input === undefined ? "Password is required" : "Password must be text",
        })
            .min(4, { error: "Password must be at least 4 characters" })
    })
});