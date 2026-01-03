
import React from 'react';

interface StickerProps {
  name: string;
}

const stickerMap: Record<string, string> = {
  HugCloud: "☁️",
  TinyTrophy: "🏆",
  SparkleHeart: "💖",
  RainbowBurst: "🌈",
  ToyBox: "🧸",
  GoldenFlower: "🌼",
  CampusCoffee: "☕",
  Lightning: "⚡",
  Book: "📚",
  Star: "🌟",
  Balloon: "🎈",
};

export const Sticker: React.FC<StickerProps> = ({ name }) => {
  const emoji = stickerMap[name] || "✨";
  return (
    <div className="sticker-bounce inline-flex items-center justify-center bg-white p-3 rounded-2xl shadow-lg border border-pink-100 transform hover:scale-110 transition-transform cursor-pointer m-2">
      <span className="text-4xl">{emoji}</span>
      <div className="absolute -top-1 -right-1 bg-yellow-400 w-3 h-3 rounded-full animate-ping"></div>
    </div>
  );
};
