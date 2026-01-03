
import React, { useEffect, useState } from 'react';

interface EmojiBurstProps {
  emojis: string[];
}

export const EmojiBurst: React.FC<EmojiBurstProps> = ({ emojis }) => {
  const [active, setActive] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setActive(false), 2000);
    return () => clearTimeout(timer);
  }, []);

  if (!active) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {emojis.map((emoji, i) => (
        <div
          key={i}
          className="absolute text-4xl animate-emoji-burst"
          style={{
            left: `${40 + Math.random() * 20}%`,
            bottom: '20%',
            animationDelay: `${i * 100}ms`,
            transform: `rotate(${Math.random() * 360}deg)`,
          }}
        >
          {emoji}
        </div>
      ))}
      <style>{`
        @keyframes emoji-burst {
          0% { transform: translateY(0) scale(0) rotate(0deg); opacity: 1; }
          100% { transform: translateY(-500px) translateX(${(Math.random() - 0.5) * 400}px) scale(2) rotate(${Math.random() * 720}deg); opacity: 0; }
        }
        .animate-emoji-burst {
          animation: emoji-burst 2s ease-out forwards;
        }
      `}</style>
    </div>
  );
};
