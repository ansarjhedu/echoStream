import cron from 'node-cron';
import { processDueCampaigns } from '../utils/campaignDelivery.js';
import { purgeExpiredData } from './purgeExpired.js';

// Local long-lived process only. Vercel runs the HTTP cron routes instead.
const startCronJobs = () => {
    if (process.env.VERCEL) {
        console.log('HTTP cron routes handle schedules on Vercel.');
        return;
    }
    console.log("⏳ Cron Jobs Initialized: Background workers are ready.");

    // Scheduled email campaigns (local / long-lived process). Vercel uses /api/cron/campaigns.
    cron.schedule('*/5 * * * *', async () => {
        try {
            const results = await processDueCampaigns({ limit: 25 });
            if (results.length) {
                console.log(`📬 Processed ${results.length} due campaign(s).`);
            }
        } catch (error) {
            console.error('❌ Scheduled campaign worker error:', error);
        }
    });

    // This runs automatically every day at midnight ('0 0 * * *')
    cron.schedule('0 0 * * *', async () => {
        try {
            console.log('🧹 Running daily cleanup job...');
            const summary = await purgeExpiredData();
            console.log('✨ Daily cleanup job completed.', summary);
        } catch (error) {
            console.error('❌ Error occurred while running daily cleanup job:', error);
        }
    });
};

export default startCronJobs;
