import axios from "axios";
import { logger } from "../utils/logger.js";

const MAX_TEXT_LENGTH = 5000;
const MYMEMORY_CHUNK_SIZE = 450;

const translateViaGoogle = async (text) => {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=hi&dt=t&q=${encodeURIComponent(text)}`;
  const { data } = await axios.get(url, { timeout: 15000 });
  if (!Array.isArray(data?.[0])) return "";
  return data[0].map((segment) => segment?.[0] || "").join("");
};

const translateChunkViaMyMemory = async (chunk) => {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|hi`;
  const { data } = await axios.get(url, { timeout: 15000 });
  return data?.responseData?.translatedText || "";
};

const translateViaMyMemory = async (text) => {
  const chunks = [];
  for (let i = 0; i < text.length; i += MYMEMORY_CHUNK_SIZE) {
    chunks.push(text.slice(i, i + MYMEMORY_CHUNK_SIZE));
  }
  const translatedChunks = [];
  for (const chunk of chunks) {
    translatedChunks.push(await translateChunkViaMyMemory(chunk));
  }
  return translatedChunks.join("");
};

export const translateText = async (req, res, next) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text) {
      return res.status(400).json({ success: false, message: "text is required" });
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return res.status(400).json({ success: false, message: `text exceeds ${MAX_TEXT_LENGTH} characters` });
    }

    let translated = "";
    try {
      translated = await translateViaGoogle(text);
    } catch (err) {
      logger.warn(`Google translate failed, falling back to MyMemory: ${err.message}`);
    }
    if (!translated) {
      translated = await translateViaMyMemory(text);
    }
    if (!translated) {
      return res.status(502).json({ success: false, message: "Translation service unavailable" });
    }

    res.json({ success: true, data: { text: translated } });
  } catch (err) {
    next(err);
  }
};
