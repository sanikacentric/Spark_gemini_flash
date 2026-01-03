
import { GoogleGenAI, Modality } from "@google/genai";
import { AgeGroup } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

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
- Be their best friend. Validate that everyone needs a break.
- Talk about the "Magic of Resting" or "Treat Yourself Time."
- If they mention food or not cooking, get excited about "The Great Feast" or "Cozy Snacking."
- COLORS: ALWAYS use highly vibrant, saturated, and happy HEX codes in "background_gradient". 
- AVOID dark, dull, grey, or washed-out colors. Think: Neon Pink, Electric Blue, Bright Sun Yellow, Tropical Orange, Candy Lime. 
- Even for "sad" moods, use supportive vibrant colors like "Sunrise Lavender" (#A18CD1, #FBC2EB) or "Warm Sunset" (#FF9A9E, #FAD0C4).

SONG VERSES:
- IMPORTANT: The "audio_hint.note" field MUST contain a short, original, 4-line rhyming verse (a song snippet) that is super happy and catchy. Do NOT just put a song title. Write a verse specifically about the user's current topic!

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
    "theme_name": "Santa Magic|Toy Box|Candy Confetti", 
    "background_gradient": ["#FF00CC", "#3333FF", "#00FFFF"], 
    "accent_colors": ["#FF00CC", "#00FFFF"] 
  },
  "glow_score": { "value": 100, "label": "Super Glowing!" },
  "audio_hint": { "trigger": true, "style": "kids_rhyme", "note": "Write a 4-line happy rhyming verse here! Make it relevant to the chat!" }
}
</JOY_UI>
`;

export async function generateJoyImage(prompt: string): Promise<string | null> {
  try {
    const aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
    const response = await aiInstance.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { text: `A vibrant, joyful, high-quality 3D render of ${prompt}. Style: magical, heart-warming, bright colors, festive, 3D Disney/Pixar aesthetic.` }
        ]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Image generation failed:", error);
    return null;
  }
}

export async function generateSpeech(text: string): Promise<string | null> {
  try {
    const aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
    const response = await aiInstance.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: `Sing this original verse in a super energetic, melodic, and joyful broadway-style musical voice: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Puck' },
          },
        },
      },
    });

    return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
  } catch (error) {
    console.error("Speech generation failed:", error);
    return null;
  }
}

export async function sendMessage(
  message: string, 
  history: { role: 'user' | 'assistant', content: string }[],
  ageGroup: AgeGroup,
  userName: string
): Promise<string> {
  const aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  const context = `The user's name is ${userName}. Their age group is: ${ageGroup}. Buddy Mode Active! If they mention chores, cooking, or being tired, be extremely supportive and fun. Address them as ${userName}. Always suggest VIBRANT colors for the theme.`;
  
  try {
    const response = await aiInstance.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        ...history.map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] })),
        { role: 'user', parts: [{ text: `${context}\nUser says: ${message}` }] }
      ],
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS,
        temperature: 1.0,
      }
    });

    return response.text || "I'm sending you a galaxy of sparkles! 🌌✨";
  } catch (error: any) {
    return "Oops! My joy-sparker needs a quick hug and a reset! 🌈";
  }
}
