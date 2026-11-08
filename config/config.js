import 'dotenv/config';


const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
    throw new Error("DATABASE_URL is not defined in the environment variables")
}
const jwtSecret = process.env.JWT_SECRET

if (!jwtSecret) {
    throw new Error("JWT_SECRET is not defined in the environment variables")
}
const accessTokenExpiresIn = process.env.ACCESS_TOKEN_EXPIRES_IN

if (!accessTokenExpiresIn) {
    throw new Error("ACCESS_TOKEN_EXPIRES_IN is not defined in the environment variables")
}
const refreshTokenExpiresIn = process.env.REFRESH_TOKEN_EXPIRES_IN

if (!refreshTokenExpiresIn) {
    throw new Error("REFRESH_TOKEN_EXPIRES_IN is not defined in the environment variables")
}

const googleClientId = process.env.GOOGLE_CLIENT_ID

if (!googleClientId) {
    throw new Error("GOOGLE_CLIENT_ID is not defined in the environment variables")
}

const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET

if (!googleClientSecret) {
    throw new Error("GOOGLE_CLIENT_SECRET is not defined in the environment variables")
}

const googleRedirectUri = process.env.GOOGLE_CALLBACK_URL

if (!googleRedirectUri) {
    throw new Error("GOOGLE_CALLBACK_URL is not defined in the environment variables")
}
const nodeEnv = process.env.NODE_ENV || 'development'

export { databaseUrl, jwtSecret, accessTokenExpiresIn, refreshTokenExpiresIn, googleClientId, googleClientSecret, googleRedirectUri, nodeEnv }