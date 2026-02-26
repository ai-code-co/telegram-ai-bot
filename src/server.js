const express = require("express");
const cors = require("cors");
const { generateResponse } = require("./services/openaiService");
require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// User chat memory
const userChats = {};
const MAX_HISTORY = 20;
const MAX_TELEGRAM_LENGTH = 4000;

const PORT = process.env.PORT || 5000;

const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN);

// Webhook endpoint
app.post("/webhook", (req, res) => {
  bot.processUpdate(req.body);
  res.sendStatus(200);
});

// Health check
app.get("/", (req, res) => {
  res.send("Telegram AI Bot is running 🚀");
});

// Bot handler
bot.on("message", async (msg) => {
  try {
    const chatId = msg.chat.id;
    const userId = msg.from.id;
    const text = msg.text;

    if (!text) return;

    console.log("Received:", text);

    // Initialize memory if not exists
    if (!userChats[userId]) {
      userChats[userId] = [
        {
          role: "system",
          content: "You are a helpful AI assistant.",
        },
      ];
    }

    // Add user message
    userChats[userId].push({
      role: "user",
      content: text,
    });

    await bot.sendChatAction(chatId, "typing");

    const aiReply = await generateResponse(userChats[userId]);

    // Length guard
    if (aiReply.length > MAX_TELEGRAM_LENGTH) {
      await bot.sendMessage(
        chatId,
        "The response is too long to be sent on Telegram.\nPlease ask a shorter question (e.g., 300-500 words).",
      );
      return;
    }

    // Add assistant reply to memory
    userChats[userId].push({
      role: "assistant",
      content: aiReply,
    });

    // Trim history
    if (userChats[userId].length > MAX_HISTORY + 1) {
      const systemMessage = userChats[userId][0];
      const recentMessages = userChats[userId].slice(-MAX_HISTORY);
      userChats[userId] = [systemMessage, ...recentMessages];
    }

    await bot.sendMessage(chatId, aiReply);
  } catch (error) {
    console.error("Error handling message:", error);
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
