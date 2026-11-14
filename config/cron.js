import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';


// This schedules the task to run automatically every night at Midnight
cron.schedule('0 0 * * *', async () => {
    console.log("Running nightly database cleanup...");

    try {

        const expiredSessions = await prisma.refreshSession.deleteMany({
            where: {
                expiresAt: {
                    lt: new Date()
                }
            }
        });

        console.log(`Cleaned up ${expiredSessions.count} expired sessions.`);

    } catch (error) {
        console.error("Nightly cleanup failed:", error);
    }
});