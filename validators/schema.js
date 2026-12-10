// src/validators/schema.js
import { z } from 'zod';

// --- CONSTANTS & ENUMS ---
const MAX_DECIMAL_10_2 = 99_999_999.99;
const PRODUCT_CATEGORIES = ['DRESS', 'SHIRT', 'TSHIRT', 'JACKET', 'PANTS', 'SHOES', 'JERSEY'];
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ProductCategoryEnum = z.enum(PRODUCT_CATEGORIES, {
    error: (issue) => issue.input === undefined ? 'Category is required' : `Category must be one of: ${PRODUCT_CATEGORIES.join(', ')}`
});

const SizeTypeEnum = z.enum(['CLOTHING', 'PANTS', 'SHOES'], {
    error: (issue) => issue.input === undefined ? 'Size type is required' : 'Size type must be CLOTHING, PANTS, or SHOES'
});

const DiscountTypeEnum = z.enum(['PERCENTAGE', 'FIXED'], {
    error: () => 'Discount type must be PERCENTAGE or FIXED'
});

// --- REUSABLE HELPERS & PREPROCESSORS ---
const requiredString = (label) => z.string({
    error: (issue) => issue.input === undefined ? `${label} is required` : `${label} must be text`
});

const optionalString = (label) => z.string({
    error: () => `${label} must be text`
});

const requiredUuid = (label) => requiredString(label)
    .regex(uuidRegex, { error: `${label} must be a valid UUID` });

const emptyToUndefined = (value) => (value === '' ? undefined : value);

const formBoolean = (label) => z.preprocess((value) => {
    if (value === '' || value === undefined || value === null) return undefined;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (normalized === 'true') return true;
        if (normalized === 'false') return false;
    }
    return value;
}, z.boolean({ error: () => `${label} must be true or false` }).optional());

const decimal10_2 = (label, { positive = false, required = false } = {}) => z.preprocess(
    emptyToUndefined,
    z.coerce.number({
        error: (issue) => required && issue.input === undefined
            ? `${label} is required`
            : `${label} must be a valid number`
    })
        .finite({ error: `${label} must be a finite number` })
        .refine((value) => value <= MAX_DECIMAL_10_2, { error: `${label} cannot exceed ${MAX_DECIMAL_10_2}` })
        .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-8, { error: `${label} can have at most 2 decimal places` })
        .refine((value) => (positive ? value > 0 : value >= 0), {
            error: positive ? `${label} must be greater than 0` : `${label} cannot be negative`
        })
);

const formDataArray = (itemSchema, label, { max } = {}) => z.preprocess((value) => {
    if (value === undefined || value === '') return undefined;
    if (Array.isArray(value)) return value;
    if (typeof value !== 'string') return value;
    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [value];
    } catch {
        return [value];
    }
}, max === undefined
    ? z.array(itemSchema, { error: () => `${label} must be an array` })
    : z.array(itemSchema, { error: () => `${label} must be an array` })
        .max(max, { error: `${label} can contain at most ${max} items` })
);

const deleteImageUrl = z.string({ error: () => 'Image URL must be text' })
    .trim()
    .min(1, { error: 'Image URL cannot be empty' });

// --- VARIANTS ---
const variantSchema = z.object({
    id: requiredUuid('Variant ID').optional(),
    sizeType: SizeTypeEnum,
    size: requiredString('Size')
        .trim()
        .toUpperCase()
        .min(1, { error: 'Size cannot be empty' })
        .max(10, { error: 'Size cannot exceed 10 characters' }),
    color: optionalString('Color')
        .trim()
        .min(1, { error: 'Color cannot be empty' })
        .max(50, { error: 'Color cannot exceed 50 characters' })
        .nullish(),
    price: decimal10_2('Price', { positive: true, required: true }),
    discountType: DiscountTypeEnum.nullish(),
    discountValue: decimal10_2('Discount value').nullish(),
    stock: z.preprocess(
        emptyToUndefined,
        z.coerce.number({ error: () => 'Stock must be a number' })
            .int({ error: 'Stock must be a whole number' })
            .min(0, { error: 'Stock cannot be negative' })
            .max(2_147_483_647, { error: 'Stock exceeds maximum allowed value' })
            .default(0)
    )
}).strict().superRefine((data, ctx) => {
    const validSizes = {
        CLOTHING: /^(XS|S|M|L|XL|XXL|3XL|FREE)$/,
        PANTS: /^(24|26|28|30|32|34|36|38|40|42|44|46|48)$/,
        SHOES: /^(4|4\.5|5|5\.5|6|6\.5|7|7\.5|8|8\.5|9|9\.5|10|10\.5|11|11\.5|12|12\.5|13|13\.5|14|14\.5|15|15\.5|16)$/
    };
    const sizeHints = {
        CLOTHING: 'XS, S, M, L, XL, XXL, 3XL, or FREE',
        PANTS: 'an even waist size between 24 and 48',
        SHOES: 'a size between 4 and 16 (half sizes allowed)'
    };

    if (!validSizes[data.sizeType].test(data.size)) {
        ctx.addIssue({
            code: 'custom',
            path: ['size'],
            message: `Invalid ${data.sizeType.toLowerCase()} size. Expected ${sizeHints[data.sizeType]}`
        });
    }
    if ((data.discountType == null) !== (data.discountValue == null)) {
        ctx.addIssue({
            code: 'custom',
            path: ['discountValue'],
            message: 'Discount type and discount value must be provided together'
        });
    }
    if (data.discountType === 'PERCENTAGE' && data.discountValue > 100) {
        ctx.addIssue({
            code: 'custom',
            path: ['discountValue'],
            message: 'Percentage discount cannot exceed 100%'
        });
    }
    if (data.discountType === 'FIXED' && data.discountValue >= data.price) {
        ctx.addIssue({
            code: 'custom',
            path: ['discountValue'],
            message: 'Fixed discount must be less than the variant price'
        });
    }
});

const variantsInput = z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return value; }
}, z.array(variantSchema, {
    error: (issue) => issue.input === undefined
        ? 'Variants are required'
        : 'Variants must be a valid JSON array'
}).min(1, { error: 'A product must have at least one variant' }));

// --- PRODUCT SCHEMAS ---
const productBodyShape = {
    name: requiredString('Product name')
        .trim()
        .min(2, { error: 'Product name must be at least 2 characters' })
        .max(200, { error: 'Product name cannot exceed 200 characters' }),
    description: optionalString('Description')
        .trim()
        .max(5_000, { error: 'Description cannot exceed 5,000 characters' })
        .optional(),
    category: ProductCategoryEnum,
    brand: optionalString('Brand')
        .trim()
        .min(1, { error: 'Brand cannot be empty' })
        .max(100, { error: 'Brand cannot exceed 100 characters' })
        .optional(),
    isFeatured: formBoolean('isFeatured'),
    isHotSale: formBoolean('isHotSale'),
    isNewArrival: formBoolean('isNewArrival'),
    isActive: formBoolean('isActive'),
    variants: variantsInput
};

const createProductSchema = z.object({
    body: z.object(productBodyShape).strict().superRefine((data, ctx) => {
        const expected = data.category === 'PANTS' ? 'PANTS' : data.category === 'SHOES' ? 'SHOES' : 'CLOTHING';
        data.variants.forEach((variant, index) => {
            if (variant.sizeType !== expected) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['variants', index, 'sizeType'],
                    message: `${data.category} products must use ${expected} sizes`
                });
            }
        });
    })
});

const updateProductSchema = z.object({
    body: z.object(productBodyShape).partial().extend({
        deleteImages: formDataArray(deleteImageUrl, 'deleteImages', { max: 6 }).optional()
    }).strict().superRefine((body, ctx) => {
        if (body.category && body.variants) {
            const expected = body.category === 'PANTS' ? 'PANTS' : body.category === 'SHOES' ? 'SHOES' : 'CLOTHING';
            body.variants.forEach((variant, index) => {
                if (variant.sizeType !== expected) {
                    ctx.addIssue({
                        code: 'custom',
                        path: ['variants', index, 'sizeType'],
                        message: `${body.category} products must use ${expected} sizes`
                    });
                }
            });
        }
    })
});

// --- PARAMS & QUERY SCHEMAS ---
const productSlugParamsSchema = z.object({
    params: z.object({
        slug: requiredString('Product slug')
            .trim()
            .toLowerCase()
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'Product slug must contain only lowercase letters, numbers, and hyphens' })
    }).strict()
});

const variantIdParamsSchema = z.object({
    params: z.object({
        id: requiredUuid('Variant ID'),
        slug: optionalString('Product slug')
            .trim()
            .toLowerCase()
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'Product slug must contain only lowercase letters, numbers, and hyphens' })
            .optional()
    }).strict()
});



// --- ANNOUNCEMENT, REVIEW & AUTH SCHEMAS ---
const createAnnouncementSchema = z.object({
    body: z.object({
        title: requiredString('Title')
            .trim()
            .min(3, { error: 'Title must be at least 3 characters' })
            .max(200, { error: 'Title cannot exceed 200 characters' }),
        content: requiredString('Content')
            .trim()
            .min(10, { error: 'Content must be at least 10 characters' })
            .max(10_000, { error: 'Content cannot exceed 10,000 characters' }),
        isActive: formBoolean('isActive')
    }).strict()
});
const announcementIdParamsSchema = z.object({
    params: z.object({
        id: requiredUuid('Announcement ID')
    }).strict()
});

const updateAnnouncementSchema = z.object({
    body: z.object({
        title: optionalString('Title')
            .trim()
            .min(3, { error: 'Title must be at least 3 characters' })
            .max(200, { error: 'Title cannot exceed 200 characters' })
            .optional(),
        content: optionalString('Content')
            .trim()
            .min(10, { error: 'Content must be at least 10 characters' })
            .max(10_000, { error: 'Content cannot exceed 10,000 characters' })
            .optional(),
        isActive: formBoolean('isActive')
    }).strict().superRefine((body, ctx) => {
        if (Object.keys(body).length === 0) {
            ctx.addIssue({
                code: 'custom',
                message: 'Provide at least one field (title, content, or isActive) to update'
            });
        }
    })
});




const registerSchema = z.object({
    body: z.object({
        username: requiredString('Username')
            .trim()
            .min(3, { error: 'Username must be at least 3 characters' })
            .max(20, { error: 'Username cannot exceed 20 characters' })
            .regex(/^[a-zA-Z0-9_]+$/, { error: 'Username can only contain letters, numbers, and underscores' }),
        email: z.email({
            error: (issue) => issue.input === undefined ? 'Email is required' : 'Please enter a valid email address'
        })
            .trim()
            .toLowerCase()
            .max(320, { error: 'Email cannot exceed 320 characters' }),
        password: requiredString('Password')
            .min(4, { error: 'Password must be at least 4 characters' })
            .max(128, { error: 'Password cannot exceed 128 characters' })
    }).strict()
});

const loginSchema = z.object({
    body: z.object({
        userNameOREmail: requiredString('Username or email')
            .trim()
            .min(1, { error: 'Username or email cannot be empty' })
            .max(320, { error: 'Username or email cannot exceed 320 characters' }),
        password: requiredString('Password')
            .min(1, { error: 'Password cannot be empty' })
            .max(128, { error: 'Password cannot exceed 128 characters' })
    }).strict()
});



// whish list schema 

const wishlistProductIdBodySchema = z.object({
    body: z.object({
        productId: requiredUuid('Product ID')
    }).strict()
});

const wishlistProductIdParamsSchema = z.object({
    params: z.object({
        productId: requiredUuid('Product ID')
    }).strict()
});

const syncWishlistSchema = z.object({
    body: z.object({
        productIds: z.array(requiredUuid('Product ID'), {
            error: (issue) => issue.input === undefined
                ? 'productIds is required'
                : 'productIds must be an array of valid UUIDs'
        }).max(100, { error: 'You can sync at most 100 wishlist items at once' })
    }).strict()
});


// order schemas 

const ORDER_STATUSES = ['PENDING', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

const OrderStatusEnum = z.enum(ORDER_STATUSES, {
    error: (issue) => issue.input === undefined
        ? 'Order status is required'
        : `Order status must be one of: ${ORDER_STATUSES.join(', ')}`
});

const orderItemInputSchema = z.object({
    productVariantId: requiredUuid('Product Variant ID'),
    quantity: z.preprocess(
        emptyToUndefined,
        z.coerce.number({
            error: (issue) => issue.input === undefined ? 'Quantity is required' : 'Quantity must be a number'
        })
            .int({ error: 'Quantity must be a whole number' })
            .min(1, { error: 'Quantity must be at least 1' })
            .max(100, { error: 'Quantity cannot exceed 100 per item' })
    )
}).strict();

const createOrderSchema = z.object({
    body: z.object({
        shippingAddress: requiredString('Shipping address')
            .trim()
            .min(10, { error: 'Shipping address must be at least 10 characters' })
            .max(500, { error: 'Shipping address cannot exceed 500 characters' }),
        guestName: optionalString('Guest name')
            .trim()
            .min(2, { error: 'Guest name must be at least 2 characters' })
            .max(100, { error: 'Guest name cannot exceed 100 characters' })
            .optional(),
        guestEmail: z.email({ error: 'Please enter a valid guest email address' })
            .trim()
            .toLowerCase()
            .max(320, { error: 'Guest email cannot exceed 320 characters' })
            .optional(),
        guestPhone: optionalString('Guest phone')
            .trim()
            .min(7, { error: 'Guest phone number must be at least 7 characters' })
            .max(20, { error: 'Guest phone number cannot exceed 20 characters' })
            .regex(/^[+\d\s()-]+$/, { error: 'Guest phone number contains invalid characters' })
            .optional(),
        items: z.array(orderItemInputSchema, {
            error: (issue) => issue.input === undefined ? 'Order items are required' : 'Order items must be an array'
        })
            .min(1, { error: 'An order must contain at least one item' })
            .max(50, { error: 'An order cannot contain more than 50 line items' })
    }).strict()
});

const orderIdParamsSchema = z.object({
    params: z.object({
        id: requiredUuid('Order ID')
    }).strict()
});

const updateOrderStatusSchema = z.object({
    body: z.object({
        status: OrderStatusEnum
    }).strict()
});

const trackOrderSchema = z.object({
    body: z.object({
        orderId: requiredUuid('Order ID'),
        guestEmail: z.email({
            error: (issue) => issue.input === undefined
                ? 'Guest email is required'
                : 'Please enter a valid guest email address'
        })
            .trim()
            .toLowerCase()
            .max(320, { error: 'Guest email cannot exceed 320 characters' })
    }).strict()
});

// review schema 

const reviewRatingField = z.preprocess(
    emptyToUndefined,
    z.coerce.number({
        error: (issue) => issue.input === undefined ? 'Rating is required' : 'Rating must be a number'
    })
        .int({ error: 'Rating must be a whole number' })
        .min(1, { error: 'Rating must be at least 1' })
        .max(5, { error: 'Rating cannot exceed 5' })
);

const createReviewSchema = z.object({
    body: z.object({
        productId: requiredUuid('Product ID'),
        rating: reviewRatingField,
        comment: optionalString('Comment')
            .trim()
            .max(2000, { error: 'Comment cannot exceed 2000 characters' })
            .optional()
    }).strict()
});

const reviewIdParamsSchema = z.object({
    params: z.object({
        id: requiredUuid('Review ID')
    }).strict()
});

const updateReviewSchema = z.object({
    body: z.object({
        rating: reviewRatingField.optional(),
        comment: optionalString('Comment')
            .trim()
            .max(2000, { error: 'Comment cannot exceed 2000 characters' })
            .optional()
    }).strict().superRefine((body, ctx) => {
        if (body.rating === undefined && body.comment === undefined) {
            ctx.addIssue({
                code: 'custom',
                message: 'Provide at least one field (rating or comment) to update'
            });
        }
    })
});


export {
    registerSchema,
    loginSchema,
    createAnnouncementSchema,
    createProductSchema,
    updateProductSchema,
    productSlugParamsSchema,
    variantIdParamsSchema,
    announcementIdParamsSchema,
    updateAnnouncementSchema,
    wishlistProductIdBodySchema,
    wishlistProductIdParamsSchema,
    syncWishlistSchema,
    createOrderSchema,
    orderIdParamsSchema,
    updateOrderStatusSchema,
    trackOrderSchema,
    createReviewSchema,
    reviewIdParamsSchema,
    updateReviewSchema
};
