import passport from 'passport'
import { Strategy } from 'passport-google-oauth20';
import { prisma } from '../lib/prisma.js';
import { googleClientId, googleClientSecret, googleRedirectUri } from './config.js';


passport.use(
    new Strategy({
        clientID: googleClientId,
        clientSecret: googleClientSecret,
        callbackURL: googleRedirectUri,
    },
        async (accessToken, refreshToken, profile, done) => {
            try {
                if (!profile.emails || profile.emails.length === 0) {
                    return done(new Error("Google did not provide an email address"), null);
                }

                const email = profile.emails[0].value;
                const googleId = profile.id;

                let user = await prisma.user.findUnique({
                    where: {
                        googleId
                    }
                })

                if (user) {
                    return done(null, user);
                }
                user = await prisma.user.findUnique({
                    where: { email },
                });
                if (user) {
                    // They signed up with a password earlier, but are now using Google.
                    // Link the Google ID to their existing account!
                    user = await prisma.user.update({
                        where: { id: user.id },
                        data: { googleId: googleId },
                    });
                    return done(null, user);
                }

                const avatarUrl = profile.photos && profile.photos.length > 0
                    ? profile.photos[0].value
                    : null;

                user = await prisma.user.create({
                    data: {
                        email,
                        googleId,
                        displayName: profile.displayName,
                        avatarUrl,
                    },
                });

                return done(null, user);

            } catch (error) {
                return done(error, null);
            }
        }
    )
)

export default passport;