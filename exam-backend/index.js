// server.js
require("dotenv").config();
const express = require("express");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const axios = require("axios");
const cors = require("cors");

const app = express();
app.use(express.json());
app.use(cors());

// Razorpay instance
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const ZAPIER_WEBHOOK = process.env.ZAPIER_WEBHOOK;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

// 👉 Create Order
app.post("/create-order", async (req, res) => {
  try {
    const { amount = 299, name, email, phone } = req.body;
    const order = await razorpay.orders.create({
      amount: amount * 100,
      currency: "INR",
      receipt: "rcpt_" + Date.now(),
      notes: { name, email, phone },
    });
    res.json({ orderId: order.id });
  } catch (err) {
    console.error("Order error:", err);
    res.status(500).json({ error: "Failed to create order" });
  }
});

// 👉 Webhook from Razorpay
app.post("/razorpay-webhook", (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const body = JSON.stringify(req.body);

    // Verify signature
    const expected = crypto
      .createHmac("sha256", WEBHOOK_SECRET)
      .update(body)
      .digest("hex");

    if (signature !== expected) {
      console.warn("❌ Invalid signature");
      return res.status(400).send("Invalid signature");
    }

    // Extract payment
    const payment = req.body.payload.payment.entity;
    console.log("✅ Payment verified:", payment.id);

    const payload = {
      name: payment.notes?.name || "",
      email: payment.notes?.email || "",
      phone: payment.notes?.phone || "",
      amount: payment.amount / 100,
      currency: payment.currency,
      payment_id: payment.id,
      order_id: payment.order_id,
      status: payment.status,
      date: new Date().toISOString(),
    };

    // Send to Zapier
    axios
      .post(ZAPIER_WEBHOOK, payload, {
        headers: { "Content-Type": "application/json" },
      })
      .then(() => console.log("📤 Sent to Zapier:", payload.payment_id))
      .catch((err) => console.error("Zapier error:", err.message));

    res.json({ status: "ok" });
  } catch (err) {
    console.error("Webhook error:", err);
    res.status(500).send("Server error");
  }
});

// Health check
app.get("/", (req, res) => res.send("Backend running ✅"));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
