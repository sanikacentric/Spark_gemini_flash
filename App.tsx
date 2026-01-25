
import React, { useState, useEffect, useRef } from 'react';
import { AgeGroup, Message, JoyUIBlock } from './types';
import { sendMessage, generateJoyImage, generateSpeech } from './services/geminiService';
import { parseJoyUI, generateGradient } from './utils';
import { Send, Music, Loader2, PlayCircle, PauseCircle, Sparkles, Star, Zap, PartyPopper } from 'lucide-react';
import confetti from 'https://esm.sh/canvas-confetti';
import { EmojiBurst } from './components/EmojiBurst';
import { Sticker } from './components/Sticker';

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

const App: React.FC = () => {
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
    if (celebration.type === 'confetti') confetti({ ...defaults, particleCount: 150, spread: 70, colors: ['#FF00CC', '#3333FF', '#00FFFF', '#FFCC00'] });
    else if (celebration.type === 'fireworks') {
      const duration = celebration.duration_ms || 2000;
      const animationEnd = Date.now() + duration;
      const interval: any = setInterval(() => {
        if (Date.now() > animationEnd) return clearInterval(interval);
        confetti({ ...defaults, particleCount: 40, spread: 360, startVelocity: 30, origin: { x: Math.random(), y: Math.random() - 0.2 } });
      }, 250);
    } else if (celebration.type === 'balloons') {
       confetti({ ...defaults, particleCount: 80, scalar: 3, shapes: ['circle'], colors: ['#FF69B4', '#87CEEB', '#DDA0DD'] });
    }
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
    const group = (age => { const n = parseInt(age); if (isNaN(n)) return 'unknown'; return n <= 12 ? 'kid' : n <= 17 ? 'teen' : n <= 24 ? 'college' : 'adult'; })(userAge);
    setAgeGroup(group);
    setIsLoggedIn(true);
    setLoading(true);
    const result = await sendMessage(`Hooray! I'm ${userName} and I'm ${userAge}.`, [], group, userName, 'buddy');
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
    if (lower.includes('food') || lower.includes('cook') || lower.includes('lazy') || lower.includes('tired') || lower.includes('magic')) {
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
    <div className="min-h-screen flex flex-col p-4 md:p-10 transition-all duration-1000" style={{ background: currentUI ? generateGradient(currentUI.theme.background_gradient) : 'linear-gradient(135deg, #FF00CC 0%, #3333FF 100%)' }}>
      {currentUI?.emoji_burst && <EmojiBurst emojis={currentUI.emoji_burst} />}
      
      <header className="max-w-4xl mx-auto w-full flex justify-between items-center mb-6 glass p-6 rounded-[3.5rem] shadow-2xl border-4 border-white/80">
        <div className="flex items-center gap-5 text-white">
          <span className="text-6xl animate-bounce-slow drop-shadow-lg">🌈</span>
          <div>
            <h1 className="text-4xl font-black drop-shadow-xl italic tracking-tighter font-brand">JoySpark Buddy</h1>
            <p className="text-xs font-bold uppercase tracking-[0.3em] opacity-90 flex items-center gap-1"><Zap size={14} className="text-yellow-300 fill-current"/> Celebration Mode</p>
          </div>
        </div>
        <div className="hidden md:flex gap-2">
           {currentUI?.stickers.map((s, idx) => <Sticker key={idx} name={s.name} />)}
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full flex-grow flex flex-col glass rounded-[4.5rem] shadow-2xl overflow-hidden border-[10px] border-white relative">
        <div ref={scrollRef} className="flex-grow overflow-y-auto p-10 space-y-10 no-scrollbar">
          {!isLoggedIn ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="w-full max-w-md p-12 bg-white/95 rounded-[4rem] shadow-2xl border-8 border-pink-50 text-center">
                <span className="text-9xl block mb-8 animate-pulse">🦄</span>
                <h2 className="text-5xl font-black text-pink-600 mb-4 tracking-tighter italic font-brand">Ready for Joy?</h2>
                <p className="text-gray-400 font-bold mb-10 text-lg uppercase tracking-widest">Magic is about to happen!</p>
                <form onSubmit={handleLogin} className="space-y-6">
                  <input type="text" value={userName} onChange={e => setUserName(e.target.value)} placeholder="Your Name" required className="w-full p-6 rounded-[2.5rem] border-4 border-pink-100 text-3xl font-black outline-none focus:border-pink-300 transition-all text-center placeholder:opacity-30" />
                  <input type="number" value={userAge} onChange={e => setUserAge(e.target.value)} placeholder="Age" required className="w-full p-6 rounded-[2.5rem] border-4 border-pink-100 text-3xl font-black outline-none focus:border-pink-300 transition-all text-center placeholder:opacity-30" />
                  <button type="submit" className="w-full p-7 bg-gradient-to-r from-pink-500 to-purple-500 text-white rounded-[2.5rem] font-black text-3xl shadow-xl hover:scale-105 active:scale-95 uppercase tracking-tighter transition-all">Unlock Magic ✨</button>
                </form>
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-8 duration-500`}>
                <div className={`max-w-[85%] p-10 rounded-[3.5rem] shadow-2xl text-2xl font-bold leading-snug ${m.role === 'user' ? 'bg-white text-gray-800 rounded-tr-none' : 'bg-white/95 text-gray-800 rounded-tl-none border-4 border-pink-50'}`}>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                  {m.images?.map((img, idx) => (
                    <div key={idx} className="mt-8 rounded-[3rem] overflow-hidden border-8 border-white shadow-2xl transition-transform hover:scale-102">
                      <img src={img} alt="JoySpark Magic" className="w-full h-auto" />
                    </div>
                  ))}
                  {m.role === 'assistant' && m.uiBlock?.audio_hint.trigger && (
                    <div className="mt-8 p-8 bg-pink-50/50 rounded-[3rem] border-4 border-white flex flex-col gap-5 shadow-inner">
                      <p className="text-sm font-black text-pink-500 uppercase tracking-widest flex items-center gap-2">
                        <PartyPopper size={20} /> Your Magic Rhyme
                      </p>
                      <div className="text-3xl italic text-gray-800 bg-white/80 p-8 rounded-[2.5rem] shadow-sm whitespace-pre-wrap leading-relaxed tracking-tight">
                        {m.uiBlock.audio_hint.note}
                      </div>
                      <button onClick={() => playJoyAudio(m.uiBlock?.audio_hint.note || '')} className="w-full py-6 bg-pink-500 text-white rounded-full font-black text-2xl flex items-center justify-center gap-4 hover:bg-pink-600 transition-all shadow-xl active:scale-95">
                        {audioLoading ? <Loader2 className="animate-spin" /> : isPlaying ? <PauseCircle size={32} /> : <PlayCircle size={32} />} Listen to Rhyme!
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-white/90 p-8 rounded-[3rem] shadow-2xl border-4 border-pink-50 flex items-center gap-5">
                <Star className="text-yellow-400 animate-spin" size={40} />
                <span className="text-3xl font-black text-pink-500 italic font-brand">Casting Magic Dust...</span>
              </div>
            </div>
          )}
        </div>

        {isLoggedIn && (
          <div className="p-10 bg-white/95 border-t-[10px] border-white">
            <div className="flex gap-4 relative">
              <input type="text" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()} placeholder={`What's up, ${userName}? ✨`} className="flex-grow p-10 pr-28 rounded-[3.5rem] border-4 border-pink-50 text-3xl font-black outline-none shadow-inner focus:border-pink-200" />
              <button onClick={() => handleSend()} disabled={loading} className="absolute right-5 top-5 w-24 h-24 bg-pink-500 text-white rounded-[2.5rem] flex items-center justify-center shadow-2xl hover:scale-110 active:scale-90 transition-all">
                <Send size={48} />
              </button>
            </div>
            <div className="mt-6 flex gap-3 overflow-x-auto no-scrollbar pb-2">
              {["Magic! ✨", "Pizza party! 🍕", "Dance off! 💃", "I'm sleepy 🌙", "Tell a joke! 😂"].map(s => (
                <button key={s} onClick={() => handleSend(s)} className="flex-shrink-0 px-8 py-4 bg-white rounded-full text-xl font-black text-pink-500 border-2 border-pink-100 shadow-md hover:scale-105 transition-all">{s}</button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
