import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import { generateAccessToken, generateHash, generateRefreshToken } from "../lib/jwt.js";
import jwt from 'jsonwebtoken';
import { jwtSecret, nodeEnv } from "../config/config.js";


const cookieOptions = {
    httpOnly: true,
    secure: nodeEnv === 'production',
    sameSite: 'none',
    path: '/auth',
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
                    { username: userNameOREmail }
                ]
            }
        });

        if (!user) {
            return res.status(400).json({ message: "User not found" });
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
                userAgent: req.headers['user-agent'],
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            }
        });

        res.cookie('refreshToken', refreshToken, {
            ...cookieOptions,
            maxAge: 7 * 24 * 60 * 60 * 1000,
        });

        return res.status(200).json({
            message: "Login successful",
            accessToken,
            user: { id: user.id, email: user.email },
        });

    } catch (error) {
        next(error);
    }
};

const register = async (req, res, next) => {
    try {
        const { username, password, email } = req.body;

        const usernameExist = await prisma.user.findUnique({
            where: { username }
        });
        if (usernameExist) {
            return res.status(400).json({ message: "username already exists" });
        }

        const exists = await prisma.user.findUnique({
            where: { email }
        });
        if (exists) {
            return res.status(400).json({ message: "Email already exists" });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: {
                username,
                email,
                passwordHash
            },
            select: {
                id: true,
                username: true,
                email: true
            }
        });

        return res.status(201).json({
            message: "User registered successfully",
            user
        });

    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(409).json({
                message: 'Username or email already exists',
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
        const { jti } = decoded; // Removed userId extraction here to prevent undefined errors

        const refreshTokenDB = await prisma.refreshSession.findUnique({
            where: { jti }
        });

        if (!refreshTokenDB || !matchesStoredTokenHash(refreshToken, refreshTokenDB.tokenHash)) {
            return res.status(403).json({
                message: 'Invalid or expired refresh token',
            });
        }

        // Use the userId straight from the database to guarantee it is correct
        const userId = refreshTokenDB.userId;

        if (refreshTokenDB.revokedAt !== null) {
            await revokeActiveSessionsForUser(userId);
            res.clearCookie('refreshToken', cookieOptions);
            return res.status(403).json({ message: 'Refresh token reuse detected. Please sign in again.' });
        }

        if (refreshTokenDB.expiresAt <= new Date()) {
            return res.status(403).json({ message: 'Invalid or expired refresh token' });
        }

        const newRefreshTokenObj = generateRefreshToken(userId);
        const newAccessToken = generateAccessToken(userId);
        const newRefreshTokenHash = generateHash(newRefreshTokenObj.refreshToken);

        await prisma.refreshSession.update({
            where: { id: refreshTokenDB.id },
            data: { revokedAt: new Date() },
        });


        await prisma.refreshSession.create({
            data: {
                userId,
                tokenHash: newRefreshTokenHash,
                jti: newRefreshTokenObj.jti,
                ip: req.ip,
                userAgent: req.headers['user-agent'],
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            },
        });

        res.cookie('refreshToken', newRefreshTokenObj.refreshToken, {
            ...cookieOptions,
            maxAge: 7 * 24 * 60 * 60 * 1000,
        });

        return res.status(200).json({
            message: "Access Token Refreshed Successfully",
            accessToken: newAccessToken,
        });

    } catch (error) {
        if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
            res.clearCookie('refreshToken', cookieOptions);
            return res.status(403).json({ message: 'Invalid or expired refresh token' });
        }
        next(error);
    }
};

const logout = async (req, res, next) => {
    try {
        const { refreshToken } = req.cookies;
        if (!refreshToken) {
            res.clearCookie('refreshToken', cookieOptions);
            return res.status(200).json({ message: "Logged out successfully" });
        }

        // Use decode instead of verify so we can revoke expired tokens in the DB
        const decoded = jwt.decode(refreshToken);

        if (decoded && decoded.jti) {
            const refreshTokenDB = await prisma.refreshSession.findUnique({
                where: { jti: decoded.jti }
            });

            if (refreshTokenDB && matchesStoredTokenHash(refreshToken, refreshTokenDB.tokenHash)) {
                await prisma.refreshSession.updateMany({
                    where: { id: refreshTokenDB.id, revokedAt: null },
                    data: { revokedAt: new Date() },
                });
            }
        }

        res.clearCookie('refreshToken', cookieOptions);
        return res.status(200).json({ message: 'Logged out successfully' });

    } catch (error) {
        next(error);
    }
};

const googleCallback = async (req, res, next) => {
    try {
        // req.user is automatically injected by the Passport middleware
        const user = req.user;

        const newRefreshTokenObj = generateRefreshToken(user.id);
        const tokenHash = generateHash(newRefreshTokenObj.refreshToken);

        await prisma.refreshSession.create({
            data: {
                userId: user.id,
                tokenHash: tokenHash,
                jti: newRefreshTokenObj.jti,
                ip: req.ip,
                userAgent: req.headers['user-agent'],
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            },
        });

        res.cookie('refreshToken', newRefreshTokenObj.refreshToken, {
            ...cookieOptions,
            maxAge: 7 * 24 * 60 * 60 * 1000,
        });

        const FRONTEND_URL = process.env.CLIENT_URL || 'http://localhost:3000';
        res.redirect(`${FRONTEND_URL}/`);

    } catch (error) {
        next(error);
    }
};

export { login, register, refresh, logout, googleCallback };