import { z } from 'zod';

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