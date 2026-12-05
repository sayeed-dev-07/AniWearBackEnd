import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import {
    generateAccessToken,
    generateHash,
    generateRefreshToken,
} from "../lib/jwt.js";
import { jwtSecret, nodeEnv } from "../config/config.js";

const isProd = nodeEnv === "production" || Boolean(process.env.VERCEL);
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/auth",
};

const matchesStoredTokenHash = (refreshToken, storedHash) => {
    if (!storedHash) return false;
    return generateHash(refreshToken) === storedHash;
};

const revokeActiveSessionsForUser = (userId, prismaClient = prisma) =>
    prismaClient.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
    });

const login = async (req, res, next) => {
    try {
        const { userNameOREmail, password } = req.body;
        const user = await prisma.user.findFirst({
            where: {
                OR: [
                    { email: userNameOREmail },
                    { username: userNameOREmail },
                ],
            },
        });

        if (!user) {
            return res.status(400).json({ message: "User not found" });
        }

        if (!user.passwordHash) {
            return res.status(400).json({
                message: "This account uses Google Sign-In. Please continue with Google.",
            });
        }

        const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
        if (!isPasswordValid) {
            return res.status(400).json({ message: "Invalid password" });
        }

        const accessToken = generateAccessToken(user.id);
        const { refreshToken, jti } = generateRefreshToken(user.id);
        const hashRefreshToken = generateHash(refreshToken);

        await prisma.refreshSession.create({
            data: {
                userId: user.id,
                tokenHash: hashRefreshToken,
                jti,
                ip: req.ip,
                userAgent: req.headers["user-agent"],
                expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
            },
        });

        res.cookie("refreshToken", refreshToken, {
            ...cookieOptions,
            maxAge: REFRESH_TTL_MS,
        });

        return res.status(200).json({
            message: "Login successful",
            accessToken,
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                displayName: user.displayName,
                avatarUrl: user.avatarUrl,
                role: user.role,
            },
        });
    } catch (error) {
        next(error);
    }
};

const register = async (req, res, next) => {
    try {
        const { username, password, email } = req.body;

        const usernameExist = await prisma.user.findUnique({
            where: { username },
        });
        if (usernameExist) {
            return res.status(400).json({ message: "Username already exists" });
        }

        const exists = await prisma.user.findUnique({
            where: { email },
        });
        if (exists) {
            return res.status(400).json({ message: "Email already exists" });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: {
                username,
                email,
                passwordHash,
            },
            select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                email: true,
                role: true,
            },
        });

        return res.status(201).json({
            message: "User registered successfully",
            user,
        });
    } catch (error) {
        if (error.code === "P2002") {
            return res.status(409).json({
                message: "Username or email already exists",
            });
        }
        next(error);
    }
};

const refresh = async (req, res, next) => {
    try {
        const { refreshToken } = req.cookies;
        if (!refreshToken) {
            return res.status(401).json({ message: "Refresh token not found" });
        }

        const decoded = jwt.verify(refreshToken, jwtSecret);
        const { jti } = decoded;

        const refreshTokenDB = await prisma.refreshSession.findUnique({
            where: { jti },
        });

        if (!refreshTokenDB || !matchesStoredTokenHash(refreshToken, refreshTokenDB.tokenHash)) {
            res.clearCookie("refreshToken", cookieOptions);
            return res.status(403).json({
                message: "Invalid or expired refresh token",
            });
        }

        const userId = refreshTokenDB.userId;

        if (refreshTokenDB.revokedAt !== null) {
            await revokeActiveSessionsForUser(userId);
            res.clearCookie("refreshToken", cookieOptions);
            return res.status(403).json({
                message: "Refresh token reuse detected. Please sign in again.",
            });
        }

        if (refreshTokenDB.expiresAt <= new Date()) {
            res.clearCookie("refreshToken", cookieOptions);
            return res.status(403).json({ message: "Invalid or expired refresh token" });
        }

        const newRefreshTokenObj = generateRefreshToken(userId);
        const newAccessToken = generateAccessToken(userId);
        const newRefreshTokenHash = generateHash(newRefreshTokenObj.refreshToken);

        await prisma.$transaction([
            prisma.refreshSession.update({
                where: { id: refreshTokenDB.id },
                data: { revokedAt: new Date() },
            }),
            prisma.refreshSession.create({
                data: {
                    userId,
                    tokenHash: newRefreshTokenHash,
                    jti: newRefreshTokenObj.jti,
                    ip: req.ip,
                    userAgent: req.headers["user-agent"],
                    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
                },
            }),
        ]);

        res.cookie("refreshToken", newRefreshTokenObj.refreshToken, {
            ...cookieOptions,
            maxAge: REFRESH_TTL_MS,
        });

        return res.status(200).json({
            message: "Access Token Refreshed Successfully",
            accessToken: newAccessToken,
        });
    } catch (error) {
        if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
            res.clearCookie("refreshToken", cookieOptions);
            return res.status(403).json({ message: "Invalid or expired refresh token" });
        }
        next(error);
    }
};

const logout = async (req, res, next) => {
    try {
        const { refreshToken } = req.cookies;
        if (!refreshToken) {
            res.clearCookie("refreshToken", cookieOptions);
            return res.status(200).json({ message: "Logged out successfully" });
        }

        const decoded = jwt.decode(refreshToken);

        if (decoded && decoded.jti) {
            const refreshTokenDB = await prisma.refreshSession.findUnique({
                where: { jti: decoded.jti },
            });

            if (refreshTokenDB && matchesStoredTokenHash(refreshToken, refreshTokenDB.tokenHash)) {
                await prisma.refreshSession.updateMany({
                    where: { id: refreshTokenDB.id, revokedAt: null },
                    data: { revokedAt: new Date() },
                });
            }
        }

        res.clearCookie("refreshToken", cookieOptions);
        return res.status(200).json({ message: "Logged out successfully" });
    } catch (error) {
        next(error);
    }
};

const googleCallback = async (req, res, next) => {
    try {
        const user = req.user;

        const newRefreshTokenObj = generateRefreshToken(user.id);
        const tokenHash = generateHash(newRefreshTokenObj.refreshToken);

        await prisma.refreshSession.create({
            data: {
                userId: user.id,
                tokenHash,
                jti: newRefreshTokenObj.jti,
                ip: req.ip,
                userAgent: req.headers["user-agent"],
                expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
            },
        });

        res.cookie("refreshToken", newRefreshTokenObj.refreshToken, {
            ...cookieOptions,
            maxAge: REFRESH_TTL_MS,
        });

        const FRONTEND_URL = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/$/, "");
        res.redirect(`${FRONTEND_URL}/`);
    } catch (error) {
        next(error);
    }
};

export { login, register, refresh, logout, googleCallback };