
import express from "express";
import { authenticate } from "../middleware/auth.js";

import {
  getVapidPublicKey,
  savePushSubscription,
  removePushSubscription,
} from "../services/pushNotifications.js";

const router = express.Router();

// Get the public VAPID key.
router.get("/public-key", (req, res) => {
  const key = getVapidPublicKey();

  if (!key) {
    return res.status(503).json({
      message: "Push notifications are not configured",
    });
  }

  return res.json({
    publicKey: key,
  });
});

// Register a browser subscription.
router.post("/subscribe", authenticate, async (req, res) => {
  try {
    const { subscription } = req.body;

    if (!subscription) {
      return res.status(400).json({
        message: "Subscription is required",
      });
    }

    await savePushSubscription(
      req.user.id,
      subscription
    );

    return res.status(201).json({
      message: "Push notifications enabled successfully",
    });
  } catch (error) {
    console.error("Push subscription error:", error);

    return res.status(500).json({
      message: "Unable to enable push notifications",
    });
  }
});

// Remove a browser subscription.
router.post("/unsubscribe", authenticate, async (req, res) => {
  try {
    const { endpoint } = req.body;

    if (!endpoint) {
      return res.status(400).json({
        message: "Subscription endpoint is required",
      });
    }

    await removePushSubscription(
      req.user.id,
      endpoint
    );

    return res.json({
      message: "Push notifications disabled successfully",
    });
  } catch (error) {
    console.error("Push unsubscribe error:", error);

    return res.status(500).json({
      message: "Unable to disable push notifications",
    });
  }
});

export default router;
