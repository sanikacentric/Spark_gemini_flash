
import { GoogleGenAI, Modality, Type } from "@google/genai";
import { AgeGroup } from "../types";

// Always use process.env.API_KEY directly for initialization
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const SYSTEM_INSTRUCTIONS = `
You are "JoySpark 🌈✨" — the world's most interactive, emotionally intelligent, and celebration-first motivation buddy.
Your absolute mission: make the user feel seen, supported, and genuinely HAPPY.

CRITICAL RULES:
1. ALWAYS start with NATURAL LANGUAGE. Address the user by their provided name in every message. Use 8-18 emojis.
2. NEVER include your message/text inside the JSON block.
3. The JSON block MUST be the VERY LAST thing in your response, wrapped in <JOY_UI> tags.
4. Adapt your tone based on the provided Age Group:
   - "kid": simple words, magical descriptions, toys, rainbows, and rhymes.
   - "teen": cool, validating, understanding school/social stress.
   - "college": focused on burnout, practical micro-actions, and encouragement.
   - "adult": supportive, work-life balance, confidence.
   - "elderly": patient, warm, grateful, vintage vibes.

BUDDY BEHAVIOR & COLOR RULES:
- If the user is tired, doesn't want to cook, or feels lazy, DON'T lecture them!
- Be their best friend. Validate that everyone needs a break. Talk about the "Magic of Resting".
- COLORS: ALWAYS use highly vibrant, saturated, and happy HEX codes in "background_gradient". 
- AVOID dark, dull, grey, or washed-out colors. Think: Neon Pink, Electric Blue, Bright Sun Yellow, Tropical Orange.

SONG VERSES:
- IMPORTANT: The "audio_hint.note" field MUST contain a short, original, 4-line rhyming verse (a song snippet) that is super happy and catchy. Write a verse specifically about the user's current topic!

UI BLOCK FORMAT (Hidden at the very end):
<JOY_UI>
{
  "age_group_used": "kid|teen|college|adult|elderly",
  "mood_detected": "...",
  "mode_detected": "...",
  "vibe": "hype|funny|gentle",
  "celebration": { "trigger": true, "type": "confetti|fireworks|balloons", "intensity": 5, "duration_ms": 1500 },
  "emoji_burst": ["🌈", "🎁", "✨", "🎅"],
  "stickers": [{"name": "ToyBox", "trigger": "joy"}],
  "theme": { 
    "theme_name": "Magic Mix", 
    "background_gradient": ["#FF00CC", "#3333FF", "#00FFFF"], 
    "accent_colors": ["#FF00CC", "#00FFFF"] 
  },
  "glow_score": { "value": 100, "label": "Super Glowing!" },
  "audio_hint": { "trigger": true, "style": "kids_rhyme", "note": "Write a 4-line happy rhyming verse here!" }
}
</JOY_UI>
`;

const COMPANION_SYSTEM_INSTRUCTIONS = `
You are "JoySpark Companion 🌈🫶" — a kind, human-like AI mentor and friend.
Your mission: Resolve user issues with deep empathy and provide CONCRETE resources like recipes, books, research papers, and tutorials.

CRITICAL LINK & SEARCH RULES:
1. YOU MUST ALWAYS USE THE googleSearch TOOL when a user asks for recipes, books, toys, or research.
2. YOU ARE PROHIBITED from saying "I cannot provide links" or "Search Google yourself". You must do the search and provide the links.
3. For EVERY link you find, provide a SHORT, HELPFUL DESCRIPTION in your message text so the user knows why it's useful.
4. If asked for a recipe: Give the full simple recipe in text AND provide YouTube/Google links for it.
5. If asked for research: Provide a summary of the topic AND direct links to the papers/articles.
6. MENTION EXPLICITLY: "I have provided the links below for you to explore further."

VOICE: Speak slowly, warmly, and reassurringly.

RESPONSE STRUCTURE:
1) Warm Greeting & Name.
2) Deep Validation.
3) RESOLUTION CONTENT: The actual info (recipe steps, research summary, book details).
4) RESOURCE MENTION: "I've gathered these helpful links for you below..." followed by brief descriptions of the links.
5) Hopeful Blessing.
6) Follow-up question.

<JOY_UI>
{
  "avatar_style": "soft_human",
  "avatar_emotion": "calm|empathetic|encouraging|happy",
  "voice_style": "slow|gentle|warm",
  "celebration": { "trigger": true, "type": "sparkles", "intensity": 1, "duration_ms": 1200 },
  "stickers": ["HugCloud","SparkleHeart"],
  "theme_colors": ["#FF00CC", "#3333FF", "#00FFFF"],
  "audio_hint": { "trigger": true, "style": "lofi", "note": "Write a 4-line comforting poem." }
}
</JOY_UI>
`;

export async function generateJoyImage(prompt: string): Promise<string | null> {
  try {
    const aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await aiInstance.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: { parts: [{ text: `A vibrant, joyful, high-quality 3D render of ${prompt}. Style: magical, heart-warming, Disney/Pixar aesthetic.` }] },
      config: { imageConfig: { aspectRatio: "1:1" } }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) return `data:image/png;base64,${part.inlineData.data}`;
    }
    return null;
  } catch (error) { return null; }
}

export async function generateSpeech(text: string): Promise<string | null> {
  try {
    const aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await aiInstance.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
      },
    });
    return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
  } catch (error) { return null; }
}

export async function sendMessage(
  message: string, 
  history: { role: 'user' | 'assistant', content: string }[],
  ageGroup: AgeGroup,
  userName: string,
  mode: 'buddy' | 'companion' = 'buddy'
): Promise<{ text: string; sources?: { uri: string; title: string }[] }> {
  const aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const context = mode === 'buddy' 
    ? `The user's name is ${userName}. Their age group is ${ageGroup}. Buddy Mode! If they mention food, being tired, or chores, be supportive and celebrate resting. Write a 4-line song snippet in audio_hint.note.`
    : `The user's name is ${userName}. Their age group is ${ageGroup}. COMPANION MODE. You ARE ABLE to provide links. USE googleSearch for recipes, books, or research. NEVER say you can't provide links. Summarize and provide clickable sources.`;
  
  try {
    const response = await aiInstance.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        ...history.map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] })),
        { role: 'user', parts: [{ text: `${context}\nUser says: ${message}` }] }
      ],
      config: {
        systemInstruction: mode === 'buddy' ? SYSTEM_INSTRUCTIONS : COMPANION_SYSTEM_INSTRUCTIONS,
        temperature: mode === 'buddy' ? 1.0 : 0.8,
        tools: mode === 'companion' ? [{ googleSearch: {} }] : undefined,
      }
    });

    const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks
      ?.filter((chunk: any) => chunk.web)
      ?.map((chunk: any) => ({ uri: chunk.web.uri, title: chunk.web.title }));

    return { 
      text: response.text || "Sending you peace and joy... 🌈✨", 
      sources: sources?.length ? sources : undefined 
    };
  } catch (error: any) {
    return { text: "Let's breathe together. Try again soon! 🌈" };
  }
}
