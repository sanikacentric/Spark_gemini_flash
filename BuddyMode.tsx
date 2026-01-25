
import React, { useState, useEffect, useRef } from 'react';
import { AgeGroup, Message, JoyUIBlock } from './types';
import { sendMessage, generateJoyImage, generateSpeech } from './services/geminiService';
import { parseJoyUI, generateGradient } from './utils';
import { Send, Music, Loader2, PlayCircle, PauseCircle, ChevronLeft, Sparkles, Image as ImageIcon } from 'lucide-react';
import confetti from 'https://esm.sh/canvas-confetti';

interface BuddyModeProps {
  onBack: () => void;
}

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(data: Uint8Array, ctx: AudioContext, sampleRate: number, numChannels: number): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const BuddyMode: React.FC<BuddyModeProps> = ({ onBack }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState('');
  const [userAge, setUserAge] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('unknown');
  const [currentUI, setCurrentUI] = useState<JoyUIBlock | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading]);

  const triggerCelebration = (celebration: any) => {
    if (!celebration?.trigger) return;
    const defaults = { origin: { y: 0.7 }, zIndex: 1000 };
    if (celebration.type === 'confetti') confetti({ ...defaults, particleCount: 200, spread: 80, colors: ['#FF00CC', '#3333FF', '#00FFFF'] });
    else if (celebration.type === 'fireworks') {
      const animationEnd = Date.now() + (celebration.duration_ms || 1500);
      const interval: any = setInterval(() => {
        if (Date.now() > animationEnd) return clearInterval(interval);
        confetti({ ...defaults, particleCount: 50, spread: 360, startVelocity: 30, origin: { x: Math.random(), y: Math.random() - 0.2 } });
      }, 250);
    } else if (celebration.type === 'balloons') confetti({ ...defaults, particleCount: 100, scalar: 2, shapes: ['circle'] });
  };

  const stopAudio = () => {
    if (audioSourceRef.current) {
      try { audioSourceRef.current.stop(); } catch(e) {}
      audioSourceRef.current = null;
    }
    setIsPlaying(false);
  };

  const playJoyAudio = async (text: string) => {
    if (isPlaying) { stopAudio(); return; }
    setAudioLoading(true);
    const audioData = await generateSpeech(text);
    setAudioLoading(false);
    if (!audioData) return;
    if (!audioContextRef.current) audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') await ctx.resume();
    const buffer = await decodeAudioData(decode(audioData), ctx, 24000, 1);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => setIsPlaying(false);
    audioSourceRef.current = source;
    source.start();
    setIsPlaying(true);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !userAge.trim()) return;
    const group = (age => { const n = parseInt(age); if (isNaN(n)) return 'unknown'; return n <= 12 ? 'kid' : n <= 17 ? 'teen' : n <= 24 ? 'college' : n <= 64 ? 'adult' : 'elderly'; })(userAge);
    setAgeGroup(group);
    setIsLoggedIn(true);
    setLoading(true);
    const result = await sendMessage(`My name is ${userName} and I'm ${userAge}.`, [], group, userName, 'buddy');
    const { cleanText, uiBlock } = parseJoyUI(result.text);
    if (uiBlock) setCurrentUI(uiBlock);
    setMessages([{ role: 'assistant', content: cleanText, uiBlock, timestamp: Date.now() }]);
    setLoading(false);
    if (uiBlock) triggerCelebration(uiBlock.celebration);
  };

  const handleSend = async (custom?: string) => {
    const text = (custom || input).trim();
    if (!text || loading) return;
    setMessages(prev => [...prev, { role: 'user', content: text, timestamp: Date.now() }]);
    setInput('');
    setLoading(true);
    stopAudio();

    let validImages: string[] = [];
    const lower = text.toLowerCase();
    if (lower.includes('food') || lower.includes('cook') || lower.includes('tired') || lower.includes('happy') || lower.includes('magic')) {
      const img = await generateJoyImage(text);
      if (img) validImages = [img];
    }

    const result = await sendMessage(text, messages.map(m => ({ role: m.role, content: m.content })), ageGroup, userName, 'buddy');
    const { cleanText, uiBlock } = parseJoyUI(result.text);
    if (uiBlock) setCurrentUI(uiBlock);
    setMessages(prev => [...prev, { role: 'assistant', content: cleanText, images: validImages.length > 0 ? validImages : undefined, uiBlock, timestamp: Date.now() }]);
    setLoading(false);
    if (uiBlock) triggerCelebration(uiBlock.celebration);
  };

  return (
    <div className="min-h-screen flex flex-col transition-all duration-1000 p-4 md:p-10" style={{ background: currentUI ? generateGradient(currentUI.theme.background_gradient) : 'linear-gradient(135deg, #FF00CC 0%, #FFCC00 100%)' }}>
      <header className="max-w-4xl mx-auto w-full flex justify-between items-center mb-6 glass p-6 rounded-[3rem] shadow-2xl border-4 border-white">
        <div className="flex items-center gap-5 text-white">
          <button onClick={onBack} className="p-3 bg-white/20 rounded-full hover:bg-white/40 transition-colors">
            <ChevronLeft size={32} />
          </button>
          <span className="text-5xl">🌈</span>
          <div>
            <h1 className="text-4xl font-black drop-shadow-lg italic tracking-tight">JoySpark Buddy</h1>
            <p className="text-xs font-bold uppercase tracking-widest opacity-80">Magic Motivation App</p>
          </div>
        </div>
        <div className="px-6 py-2 bg-white/20 rounded-full font-black text-white border-2 border-white/50">
           {currentUI?.glow_score.label || 'Sparkling!'}
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full flex-grow flex flex-col glass rounded-[4rem] shadow-2xl overflow-hidden border-8 border-white relative">
        <div ref={scrollRef} className="flex-grow overflow-y-auto p-8 space-y-8 no-scrollbar">
          {!isLoggedIn ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-full max-w-md p-12 bg-white rounded-[4rem] shadow-2xl border-8 border-pink-50">
                <span className="text-8xl block mb-8">🦄</span>
                <h2 className="text-5xl font-black text-pink-600 mb-4 tracking-tighter italic">Ready for Magic?</h2>
                <form onSubmit={handleLogin} className="space-y-6">
                  <input type="text" value={userName} onChange={e => setUserName(e.target.value)} placeholder="Your Name" required className="w-full p-6 rounded-[2rem] border-4 border-pink-100 text-3xl font-black outline-none focus:border-pink-300 transition-colors" />
                  <input type="number" value={userAge} onChange={e => setUserAge(e.target.value)} placeholder="Your Age" required className="w-full p-6 rounded-[2rem] border-4 border-pink-100 text-3xl font-black outline-none focus:border-pink-300 transition-colors" />
                  <button type="submit" className="w-full p-6 bg-pink-500 text-white rounded-[2rem] font-black text-3xl shadow-xl hover:scale-105 uppercase tracking-widest transition-all">Start the Joy!</button>
                </form>
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-5 duration-300`}>
                <div className={`max-w-[85%] p-8 rounded-[3rem] shadow-xl text-2xl font-bold ${m.role === 'user' ? 'bg-white text-gray-800 rounded-tr-none' : 'bg-white/95 text-gray-800 rounded-tl-none border-4 border-pink-50'}`}>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                  {m.images?.map((img, idx) => (
                    <div key={idx} className="mt-6 rounded-[2rem] overflow-hidden border-4 border-white shadow-xl animate-pulse-slow">
                      <img src={img} alt="JoySpark Magic" className="w-full h-auto" />
                    </div>
                  ))}
                  {m.role === 'assistant' && m.uiBlock?.audio_hint.trigger && (
                    <div className="mt-6 p-6 bg-pink-50 rounded-[2rem] border-2 border-pink-100 flex flex-col gap-4">
                      <p className="text-sm font-black text-pink-400 uppercase tracking-widest flex items-center gap-2">
                        <Music size={16} /> Your Original Song Verse
                      </p>
                      <div className="text-2xl italic text-gray-700 bg-white p-6 rounded-2xl shadow-inner whitespace-pre-wrap leading-relaxed">
                        {m.uiBlock.audio_hint.note}
                      </div>
                      <button onClick={() => playJoyAudio(m.uiBlock?.audio_hint.note || '')} className="w-full py-5 bg-pink-500 text-white rounded-full font-black text-xl flex items-center justify-center gap-3 hover:bg-pink-600 transition-all shadow-lg active:scale-95">
                        {audioLoading ? <Loader2 className="animate-spin" /> : isPlaying ? <PauseCircle /> : <PlayCircle />} Sing It Out!
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-white/90 p-8 rounded-[3rem] shadow-xl border-4 border-pink-50 flex items-center gap-4">
                <Loader2 className="animate-spin text-pink-500" size={32} />
                <span className="text-2xl font-bold text-pink-500 italic">Mixing some magic colors...</span>
              </div>
            </div>
          )}
        </div>

        {isLoggedIn && (
          <div className="p-8 bg-white/90 border-t-8 border-white">
            <div className="flex gap-4 relative">
              <input type="text" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()} placeholder={`Tell me something fun, ${userName}!`} className="flex-grow p-8 pr-24 rounded-[3rem] border-4 border-pink-50 text-3xl font-black outline-none shadow-inner" />
              <button onClick={() => handleSend()} disabled={loading} className="absolute right-4 top-4 w-20 h-20 bg-pink-500 text-white rounded-[2rem] flex items-center justify-center shadow-xl hover:scale-110 active:scale-95 transition-all">
                <Send size={40} />
              </button>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar pb-2">
              {["Magic! ✨", "I'm hungry! 🍕", "Dance party! 💃", "I'm sleepy 🌙"].map(s => (
                <button key={s} onClick={() => handleSend(s)} className="flex-shrink-0 px-6 py-3 bg-white rounded-full text-lg font-black text-pink-500 border-2 border-pink-100 shadow-sm hover:scale-105 transition-all">{s}</button>
              ))}
            </div>
          </div>
        )}
      </main>

      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        @keyframes pulse-slow { 0%, 100% { opacity: 1; } 50% { opacity: 0.95; } }
        .animate-pulse-slow { animation: pulse-slow 3s infinite ease-in-out; }
      `}</style>
    </div>
  );
};

export default BuddyMode;
