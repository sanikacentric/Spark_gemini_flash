
import React, { useState, useEffect, useRef } from 'react';
import { AgeGroup, Message, JoyUIBlock } from './types';
import { sendMessage, generateJoyImage, generateSpeech } from './services/geminiService';
import { parseJoyUI, generateGradient } from './utils';
import { Sticker } from './components/Sticker';
import { EmojiBurst } from './components/EmojiBurst';
import { Sparkles, Send, User, Bot, Trophy, Activity, Music, Heart, Sun, LogIn, Image as ImageIcon, Volume2, PlayCircle, PauseCircle, Gift, Star, Loader2 } from 'lucide-react';
import confetti from 'https://esm.sh/canvas-confetti';

function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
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

const BackgroundSparkles: React.FC = () => {
  const [sparkles, setSparkles] = useState<{ id: number; left: string; top: string; size: number; delay: string }[]>([]);

  useEffect(() => {
    const items = Array.from({ length: 20 }).map((_, i) => ({
      id: i,
      left: `${Math.random() * 100}%`,
      top: `${Math.random() * 100}%`,
      size: Math.random() * 10 + 10,
      delay: `${Math.random() * 5}s`,
    }));
    setSparkles(items);
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {sparkles.map((s) => (
        <div
          key={s.id}
          className="absolute animate-sparkle"
          style={{
            left: s.left,
            top: s.top,
            fontSize: `${s.size}px`,
            animationDelay: s.delay,
            color: '#FFD700',
            opacity: 0,
          }}
        >
          ✨
        </div>
      ))}
    </div>
  );
};

const App: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState('');
  const [userAge, setUserAge] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('unknown');
  const [currentUI, setCurrentUI] = useState<JoyUIBlock | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const determineAgeGroup = (age: string): AgeGroup => {
    const n = parseInt(age);
    if (isNaN(n)) return 'unknown';
    if (n <= 12) return 'kid';
    if (n <= 17) return 'teen';
    if (n <= 24) return 'college';
    if (n <= 64) return 'adult';
    return 'elderly';
  };

  const stopAudio = () => {
    if (audioSourceRef.current) {
      try { audioSourceRef.current.stop(); } catch(e) {}
      audioSourceRef.current = null;
    }
    setIsPlaying(false);
  };

  const playJoyAudio = async (text: string) => {
    if (isPlaying) {
      stopAudio();
      return;
    }

    setAudioLoading(true);
    const audioData = await generateSpeech(text);
    setAudioLoading(false);

    if (!audioData) return;

    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }

    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const decodedBytes = decodeBase64(audioData);
    const buffer = await decodeAudioData(decodedBytes, ctx, 24000, 1);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => {
      setIsPlaying(false);
      audioSourceRef.current = null;
    };

    audioSourceRef.current = source;
    source.start();
    setIsPlaying(true);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !userAge.trim()) return;

    const group = determineAgeGroup(userAge);
    setAgeGroup(group);
    setIsLoggedIn(true);

    setLoading(true);
    const rawResponse = await sendMessage(`My name is ${userName} and I'm ${userAge} years old. I'm ready for happiness!`, [], group, userName);
    const { cleanText, uiBlock } = parseJoyUI(rawResponse);
    
    setMessages([{
      role: 'assistant',
      content: cleanText,
      uiBlock,
      timestamp: Date.now()
    }]);
    setLoading(false);

    if (uiBlock) {
      setCurrentUI(uiBlock);
      setBurstKey(prev => prev + 1);
      if (uiBlock.celebration.trigger) {
        triggerCelebration(uiBlock.celebration);
      }
    }
  };

  const triggerCelebration = (celebration: JoyUIBlock['celebration']) => {
    if (!celebration.trigger) return;

    const defaults = { origin: { y: 0.7 }, zIndex: 1000 };
    if (celebration.type === 'confetti') {
      confetti({ ...defaults, particleCount: 200, spread: 80, colors: currentUI?.theme.accent_colors });
    } else if (celebration.type === 'fireworks') {
      const duration = celebration.duration_ms || 1500;
      const animationEnd = Date.now() + duration;
      const interval: any = setInterval(function() {
        const timeLeft = animationEnd - Date.now();
        if (timeLeft <= 0) return clearInterval(interval);
        confetti({ ...defaults, particleCount: 50, spread: 360, startVelocity: 30, origin: { x: Math.random(), y: Math.random() - 0.2 } });
      }, 250);
    } else if (celebration.type === 'balloons') {
       confetti({ ...defaults, particleCount: 100, scalar: 2, shapes: ['circle'] });
    }
  };

  const handleSend = async (customMsg?: string) => {
    const textToSubmit = customMsg || input;
    if (!textToSubmit.trim() || loading) return;

    const userMsgText = textToSubmit.trim();
    const userMsgLower = userMsgText.toLowerCase();
    const newMessage: Message = { role: 'user', content: userMsgText, timestamp: Date.now() };
    setMessages(prev => [...prev, newMessage]);
    setInput('');
    setLoading(true);
    stopAudio();

    const imagePrompts: string[] = [];
    if (userMsgLower.includes('santa') || userMsgLower.includes('christmas')) {
      imagePrompts.push("Smiling Santa Claus in a magical snow world with bright lights");
    }
    if (userMsgLower.includes('happy') || userMsgLower.includes('happiness') || userMsgLower.includes('joy')) {
      imagePrompts.push("A magical rainbow over a field of sparkly flowers and balloons");
    }
    if (userMsgLower.includes('toy')) {
      imagePrompts.push("A giant colorful toy box full of teddy bears and magic toys");
    }
    if (userMsgLower.includes('cook') || userMsgLower.includes('food') || userMsgLower.includes('hungry') || userMsgLower.includes('eat')) {
      imagePrompts.push("A delicious, vibrant feast of pizza, burgers, and colorful sushi on a golden table");
      imagePrompts.push("A cozy magical cafe with floating treats and giant sparkling cupcakes");
    }
    if (userMsgLower.includes('tired') || userMsgLower.includes('rest') || userMsgLower.includes('lazy')) {
      imagePrompts.push("A magical cozy bedroom with glowing clouds as pillows and a warm sunset view");
    }

    const generatedImages = await Promise.all(
      imagePrompts.slice(0, 2).map(p => generateJoyImage(p))
    );
    const validImages = generatedImages.filter((img): img is string => img !== null);

    const history = messages.map(m => ({ role: m.role, content: m.content }));
    const rawResponse = await sendMessage(userMsgText, history, ageGroup, userName);
    
    const { cleanText, uiBlock } = parseJoyUI(rawResponse);
    
    const assistantMsg: Message = {
      role: 'assistant',
      content: cleanText,
      images: validImages.length > 0 ? validImages : undefined,
      uiBlock,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, assistantMsg]);
    setLoading(false);

    if (uiBlock) {
      setCurrentUI(uiBlock);
      setBurstKey(prev => prev + 1);
      if (uiBlock.celebration.trigger) {
        triggerCelebration(uiBlock.celebration);
      }
    }
  };

  return (
    <div 
      className="min-h-screen flex flex-col transition-all duration-1000 p-4 md:p-6 lg:p-10 relative overflow-hidden"
      style={{ 
        background: currentUI ? generateGradient(currentUI.theme.background_gradient) : 'linear-gradient(135deg, #FF00CC 0%, #FFCC00 50%, #00FFFF 100%)',
      }}
    >
      <BackgroundSparkles />
      
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30">
        <div className="absolute top-10 left-10 text-8xl animate-pulse">✨</div>
        <div className="absolute bottom-20 right-10 text-8xl animate-bounce">🌈</div>
        {ageGroup === 'kid' && (
          <div className="grid grid-cols-4 gap-20 p-20 opacity-40">
            {['🧸', '🎈', '🍭', '🎀', '🪄', '🎁', '🎠', '🎨'].map((e, i) => (
              <span key={i} className="text-6xl animate-bounce" style={{ animationDelay: `${i * 250}ms` }}>{e}</span>
            ))}
          </div>
        )}
      </div>

      {currentUI && <EmojiBurst key={burstKey} emojis={currentUI.emoji_burst} />}

      <header className="max-w-4xl mx-auto w-full flex justify-between items-center mb-6 glass p-6 rounded-[3rem] shadow-2xl animate-in fade-in zoom-in duration-500 relative z-10 border-4 border-white">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center text-5xl shadow-xl border-4 border-pink-100 animate-bounce">
            🌈
          </div>
          <div>
            <h1 className="text-4xl font-black text-white drop-shadow-lg tracking-tighter">JoySpark</h1>
            <p className="text-xs font-black text-white bg-pink-500/50 px-3 py-1 rounded-full w-fit mt-1 uppercase tracking-widest">
              {isLoggedIn ? `${userName}'s Magic World` : 'Spark Your Magic! ✨'}
            </p>
          </div>
        </div>
        
        {currentUI && (
          <div className="hidden md:flex flex-col items-end gap-2 bg-white/40 p-3 rounded-3xl border-2 border-white">
            <div className="flex items-center gap-3">
               <span className="text-xs font-black text-pink-700 uppercase">Happiness Score</span>
               <span className="text-3xl font-black text-pink-600 drop-shadow-sm">{currentUI.glow_score.value}%</span>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-4xl mx-auto w-full flex-grow flex flex-col glass rounded-[4rem] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.4)] overflow-hidden mb-8 border-8 border-white relative z-10">
        <div ref={scrollRef} className="flex-grow overflow-y-auto p-8 md:p-12 space-y-12 scroll-smooth no-scrollbar">
          {!isLoggedIn ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
               <div className="w-full max-w-md p-12 bg-white rounded-[4rem] shadow-2xl border-8 border-pink-50 animate-in zoom-in duration-700">
                  <span className="text-8xl block mb-8 animate-bounce">🦄</span>
                  <h2 className="text-5xl font-black text-pink-600 mb-4">Hello!</h2>
                  <p className="text-xl font-bold text-gray-500 mb-10 italic">Ready to spark some joy?</p>
                  
                  <form onSubmit={handleLogin} className="space-y-6 text-left">
                    <input
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="Enter your name"
                      required
                      className="w-full p-6 rounded-[2rem] border-4 border-pink-100 focus:border-pink-400 focus:ring-4 focus:ring-pink-200 shadow-xl text-3xl font-black text-black bg-white placeholder-gray-400 transition-all outline-none"
                    />
                    <input
                      type="number"
                      value={userAge}
                      onChange={(e) => setUserAge(e.target.value)}
                      placeholder="Enter your age"
                      required
                      className="w-full p-6 rounded-[2rem] border-4 border-pink-100 focus:border-pink-400 focus:ring-4 focus:ring-pink-200 shadow-xl text-3xl font-black text-black bg-white placeholder-gray-400 transition-all outline-none"
                    />
                    <button type="submit" className="w-full p-6 bg-gradient-to-r from-pink-500 to-rose-400 text-white rounded-[2rem] font-black text-3xl shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-4 border-4 border-white/50">
                      <LogIn size={36} /> Let's Play!
                    </button>
                  </form>
               </div>
            </div>
          ) : (
            <>
              {messages.map((m, idx) => (
                <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-5 duration-500`}>
                  <div className={`max-w-[85%] md:max-w-[75%] flex gap-5 ${m.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div className={`flex-shrink-0 w-14 h-14 rounded-[1.5rem] flex items-center justify-center shadow-2xl ${m.role === 'user' ? 'bg-white text-pink-500' : 'bg-pink-500 text-white border-4 border-white'}`}>
                      {m.role === 'user' ? <User size={30} /> : <Bot size={30} />}
                    </div>
                    <div className={`relative p-8 md:p-10 rounded-[3.5rem] shadow-2xl text-2xl font-bold leading-relaxed transition-all ${
                      m.role === 'user' 
                        ? 'bg-white text-gray-800 rounded-tr-none' 
                        : 'bg-white/95 text-gray-800 rounded-tl-none border-4 border-pink-50'
                    }`}>
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      
                      {m.images && m.images.length > 0 && (
                        <div className="mt-8 grid grid-cols-1 gap-6">
                          {m.images.map((img, i) => (
                            <div key={i} className="relative group rounded-[3rem] overflow-hidden shadow-2xl border-8 border-white transform hover:rotate-2 transition-transform">
                              <img src={img} alt="Happiness" className="w-full h-auto" />
                              <div className="absolute top-4 right-4 bg-yellow-400 p-3 rounded-full shadow-lg animate-pulse">
                                <Sparkles size={24} className="text-white" />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {m.role === 'assistant' && m.uiBlock?.audio_hint.trigger && (
                        <div className="mt-8 p-6 bg-gradient-to-br from-pink-50 to-white rounded-[2.5rem] border-4 border-pink-100 flex flex-col gap-4">
                           <div className="flex items-center gap-4">
                              <div className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl transition-all ${isPlaying ? 'bg-pink-500 text-white animate-spin' : 'bg-white text-pink-500'}`}>
                                 <Music size={28} />
                              </div>
                              <div className="flex-grow">
                                 <p className="text-sm font-black text-pink-500 uppercase tracking-widest">Magic Singing Verse</p>
                                 <div className="text-xl font-black text-gray-800 italic bg-white/50 p-4 rounded-2xl mt-2 border-2 border-pink-50">
                                   {m.uiBlock.audio_hint.note.split('\n').map((line, i) => (
                                     <p key={i}>{line}</p>
                                   ))}
                                 </div>
                              </div>
                           </div>
                           <button 
                            onClick={() => playJoyAudio(m.uiBlock!.audio_hint.note)}
                            disabled={audioLoading}
                            className="w-full py-5 bg-pink-500 text-white rounded-[1.5rem] font-black text-2xl flex items-center justify-center gap-4 hover:bg-pink-600 transition-all shadow-[0_10px_30px_rgba(236,72,153,0.4)] active:scale-95 disabled:opacity-50"
                           >
                              {audioLoading ? <Loader2 className="animate-spin" size={32} /> : isPlaying ? <PauseCircle size={32} /> : <PlayCircle size={32} />}
                              {audioLoading ? "WRITING SONG..." : isPlaying ? "STOP THE MAGIC" : "SING FOR ME!"}
                           </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="bg-white/90 p-8 rounded-[3rem] shadow-2xl border-4 border-pink-50 flex gap-6 items-center">
                     <div className="flex gap-2">
                        <div className="w-4 h-4 bg-pink-400 rounded-full animate-bounce" style={{animationDelay: '0ms'}} />
                        <div className="w-4 h-4 bg-yellow-400 rounded-full animate-bounce" style={{animationDelay: '150ms'}} />
                        <div className="w-4 h-4 bg-purple-400 rounded-full animate-bounce" style={{animationDelay: '300ms'}} />
                     </div>
                     <span className="text-2xl font-black text-pink-500 italic drop-shadow-sm">Gathering Happiness... 🪄✨</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {isLoggedIn && (
          <div className="p-8 md:p-12 bg-white/90 border-t-8 border-white backdrop-blur-2xl">
            <div className="flex gap-5 relative">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder={`Tell me what you love, ${userName}!`}
                className="flex-grow p-8 pr-24 rounded-[3rem] border-4 border-pink-50 focus:border-pink-300 ring-0 shadow-2xl bg-white text-3xl font-black text-gray-700 transition-all placeholder-gray-200 outline-none"
              />
              <button
                onClick={() => handleSend()}
                disabled={loading || !input.trim()}
                className="absolute right-4 top-4 w-20 h-20 bg-gradient-to-tr from-pink-500 to-rose-400 text-white rounded-[2rem] flex items-center justify-center shadow-2xl hover:scale-110 active:scale-95 transition-all disabled:opacity-50"
              >
                <Send size={40} />
              </button>
            </div>
            <div className="mt-8 flex justify-center gap-6 overflow-x-auto py-2 no-scrollbar">
               {[
                 { t: '🍔 Hungry!', v: 'I dont want to cook, show me some delicious food!' },
                 { t: '🎅 Santa Time!', v: 'Santa Claus magic' },
                 { t: '🌈 Show Happiness', v: 'everything that is happy and colorful' },
                 { t: '🎁 Surprises!', v: 'magical gift boxes' }
               ].map(item => (
                 <button 
                  key={item.t} 
                  onClick={() => handleSend(item.v)}
                  className="px-8 py-4 bg-white rounded-full text-xl font-black text-pink-500 shadow-xl border-4 border-pink-50 whitespace-nowrap hover:scale-110 transition-transform active:bg-pink-50"
                 >
                   {item.t}
                 </button>
               ))}
            </div>
          </div>
        )}
      </main>

      {isPlaying && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 glass p-6 px-12 rounded-full border-8 border-white shadow-[0_0_80px_rgba(236,72,153,0.6)] flex items-center gap-8 animate-in slide-in-from-bottom-20 duration-500">
           <div className="flex items-end gap-2 h-14">
              {[1,2,3,4,5,6,7,8,9,10].map(i => (
                <div key={i} className="w-2.5 bg-pink-500 rounded-full animate-music-bar-long" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
           </div>
           <div className="text-center">
             <p className="text-sm font-black text-pink-400 uppercase tracking-widest mb-1">Singing for you! 🎤✨</p>
             <p className="text-3xl font-black text-pink-600 drop-shadow-sm line-clamp-1 max-w-md">{currentUI?.audio_hint.note} 🎶</p>
           </div>
           <button onClick={() => stopAudio()} className="text-pink-500 hover:scale-150 transition-transform active:scale-90">
             <PauseCircle size={60} />
           </button>
        </div>
      )}
      
      <style>{`
        @keyframes music-bar-long {
          0%, 100% { height: 25%; }
          50% { height: 100%; }
        }
        @keyframes sparkle-anim {
          0%, 100% { transform: scale(0.5); opacity: 0; }
          50% { transform: scale(1.2); opacity: 0.8; }
        }
        .animate-sparkle {
          animation: sparkle-anim 3s infinite ease-in-out;
        }
        .animate-music-bar-long { animation: music-bar-long 0.7s ease-in-out infinite; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .scale-up { animation: scaleUp 0.5s ease-out forwards; }
        @keyframes scaleUp { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      `}</style>
    </div>
  );
};

export default App;
