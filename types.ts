
export type AgeGroup = "kid" | "teen" | "college" | "adult" | "elderly" | "unknown";

export interface StickerTrigger {
  name: string;
  trigger: string;
}

export interface CelebrationConfig {
  trigger: boolean;
  type: "confetti" | "sparkles" | "balloons" | "fireworks" | "none";
  intensity: number;
  duration_ms: number;
}

export interface JoyTheme {
  theme_name: string;
  background_gradient: string[];
  accent_colors: string[];
}

export interface GlowScore {
  value: number;
  label: "Low" | "Okay" | "Rising" | "Bright" | "Glowing";
}

export interface AudioHint {
  trigger: boolean;
  style: "kids_rhyme" | "lofi_study" | "calm_piano" | "oldies" | "soft_jazz" | "none";
  note: string;
}

export interface JoyUIBlock {
  age_group_used: AgeGroup;
  mood_detected: string;
  mode_detected: "mood_to_magic" | "compliment_generator" | "gratitude_glow_journal" | string;
  vibe: "calm" | "funny" | "hype" | "gentle" | string;
  celebration: CelebrationConfig;
  emoji_burst: string[];
  stickers: StickerTrigger[];
  theme: JoyTheme;
  glow_score: GlowScore;
  audio_hint: AudioHint;
}

export interface CompanionUIBlock {
  avatar_style: "realistic" | "cartoon" | "soft_human";
  avatar_emotion: "calm" | "empathetic" | "encouraging" | "happy";
  voice_style: "slow" | "gentle" | "warm";
  celebration: CelebrationConfig;
  stickers: string[];
  theme_colors: string[];
  audio_hint: {
    trigger: boolean;
    style: string;
    note?: string;
  };
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
  images?: string[]; 
  uiBlock?: JoyUIBlock;
  companionUIBlock?: CompanionUIBlock;
  timestamp: number;
  sources?: { uri: string; title: string }[];
}
