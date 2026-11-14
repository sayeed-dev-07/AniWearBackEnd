import { z } from 'zod';

export const registerSchema = z.object({
    body: z.object({
        username: z.string({
            required_error: "Username is required",
            invalid_type_error: "Username must be text",
        })
            .min(3, { message: "Username must be at least 3 characters" })
            .max(20, { message: "Username must be less than 20 characters" })
            .regex(/^[a-zA-Z0-9_]+$/, { message: "Username can only contain letters, numbers, and underscores" }),

        email: z.string({
            required_error: "Email is required",
            invalid_type_error: "Email must be text",
        })
            .email({ message: "Invalid email address format" }),

        password: z.string({
            required_error: "Password is required",
            invalid_type_error: "Password must be text",
        })
            .min(4, { message: "Password must be at least 4 characters" })
    })
});