import jwt from 'jsonwebtoken';
import crypto from 'crypto'
import { accessTokenExpiresIn, jwtSecret, refreshTokenExpiresIn } from '../config/config.js';

export const generateAccessToken = (userId) => {
    return jwt.sign({ userId }, jwtSecret, { expiresIn: accessTokenExpiresIn });
}
export const generateRefreshToken = (userId) => {
    const jti = crypto.randomUUID()
    const refreshToken = jwt.sign({
        userId,
        jti
    }, jwtSecret, {
        expiresIn: refreshTokenExpiresIn
    })

    return { refreshToken, jti }
}
export const generateHash = (token) => {
    return crypto.createHash('sha256').update(token).digest('hex');
}