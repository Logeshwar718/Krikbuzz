
import { createRequire } from "node:module";
import pool from "../config/database.js";

const require = createRequire(import.meta.url);
const webpush = require("web-push");

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
const subject =
    process.env.VAPID_SUBJECT || "mailto:admin@krikbuzz.live";

let vapidConfigured = false;

if (publicKey && privateKey) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
} else {
    console.warn("Push notifications disabled: VAPID keys are missing.");
}

export function getVapidPublicKey() {
    return vapidConfigured ? publicKey : null;
}

export async function savePushSubscription(userId, subscription) {
    if (!vapidConfigured) {
        throw new Error("Push notifications are not configured.");
    }

    if (
        !subscription?.endpoint ||
        !subscription?.keys?.p256dh ||
        !subscription?.keys?.auth
    ) {
        throw new Error("Invalid push subscription.");
    }

    await pool.query(
        `INSERT INTO push_subscriptions
            (user_id, endpoint, subscription, created_at, updated_at)
         VALUES ($1, $2, $3, NOW(), NOW())
         ON CONFLICT (endpoint)
         DO UPDATE SET
            user_id = EXCLUDED.user_id,
            subscription = EXCLUDED.subscription,
            updated_at = NOW()`,
        [userId, subscription.endpoint, JSON.stringify(subscription)]
    );

    return { success: true };
}

export async function removePushSubscription(userId, endpoint) {
    await pool.query(
        `DELETE FROM push_subscriptions
         WHERE user_id = $1 AND endpoint = $2`,
        [userId, endpoint]
    );

    return { success: true };
}

export async function sendWicketNotification({
    matchId,
    batter,
    bowler,
    score,
    innings,
    over
}) {
    if (!vapidConfigured) {
        console.warn("Skipping wicket notification: VAPID is not configured.");
        return;
    }

    const result = await pool.query(
        `SELECT id, subscription
         FROM push_subscriptions`
    );

    const payload = JSON.stringify({
        title: "WICKET! 🏏",
        body: `${batter || "Batter"} dismissed by ${bowler || "Bowler"} | ${score || ""} | Innings ${innings}, Over ${over}`,
        matchId,
        url: `/matches/${encodeURIComponent(matchId)}`,
        tag: `wicket-${matchId}-${Date.now()}`
    });

    await Promise.allSettled(
        result.rows.map(async (row) => {
            try {
                await webpush.sendNotification(row.subscription, payload);
            } catch (error) {
                console.error(
                    "Push notification failed:",
                    error.statusCode || error.message
                );

                if (error.statusCode === 404 || error.statusCode === 410) {
                    await pool.query(
                        "DELETE FROM push_subscriptions WHERE id = $1",
                        [row.id]
                    );
                }
            }
        })
    );
}
