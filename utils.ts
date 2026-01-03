
import { JoyUIBlock } from "./types";

export function parseJoyUI(text: string): { cleanText: string; uiBlock?: JoyUIBlock } {
  const regex = /<JOY_UI>([\s\S]*?)<\/JOY_UI>/;
  const match = text.match(regex);
  
  if (match) {
    try {
      const jsonStr = match[1].trim();
      const uiBlock = JSON.parse(jsonStr) as JoyUIBlock;
      const cleanText = text.replace(regex, '').trim();
      return { cleanText, uiBlock };
    } catch (e) {
      console.error("Failed to parse JoyUI block", e);
      return { cleanText: text.replace(regex, '').trim() };
    }
  }
  
  return { cleanText: text };
}

export function generateGradient(colors: string[]): string {
  if (!colors || colors.length === 0) return 'linear-gradient(135deg, #FF00CC 0%, #3333FF 100%)';
  return `linear-gradient(135deg, ${colors.join(', ')})`;
}
