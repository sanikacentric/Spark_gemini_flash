
import React, { useState, useEffect, useRef } from 'react';
import { AgeGroup, Message } from './types';
import { sendMessage } from './services/geminiService';
import { parseJoyUI } from './utils';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { Send, Loader2, Mic, X, Waves, ExternalLink, Youtube, Search, Link as LinkIcon, ChevronLeft } from 'lucide-react';

interface CompanionModeProps {
  onBack: () => void;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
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

function createBlob(data: Float32Array): any {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

const CompanionAvatar: React.FC<{ isSpeaking: boolean; isThinking: boolean; isListening: boolean }> = ({ isSpeaking, isThinking, isListening }) => {
  return (
    <div className="relative w-64 h-64 md:w-80 md:h-80 mx-auto group">
      <div className={`absolute inset-0 rounded-full blur-3xl transition-all duration-1000 ${isSpeaking ? 'bg-indigo-400 scale-150 opacity-40' : isThinking ? 'bg-purple-400 scale-125 opacity-30 animate-pulse' : isListening ? 'bg-cyan-300 scale-110 opacity-30' : 'bg-indigo-200 scale-100 opacity-20'}`} />
      <div className={`absolute inset-0 bg-white/80 rounded-full shadow-2xl transition-all duration-700 backdrop-blur-md ${isSpeaking ? 'scale-105' : 'scale-100'}`}>
        <div className="absolute inset-4 bg-gradient-to-tr from-indigo-50 to-white rounded-full border-2 border-indigo-100 flex flex-col items-center justify-center">
          <div className={`text-9xl transition-all duration-500 ${isSpeaking ? 'scale-110' : 'scale-100'}`}>
             {isThinking ? '🧠' : isListening ? '👂' : '🫶'}
          </div>
          <div className="mt-8 flex items-center justify-center gap-1.5 h-6">
            {isSpeaking ? (
              [1, 2, 3, 4, 5].map(i => <div key={i} className="w-1.5 bg-indigo-400 rounded-full animate-music-bar" style={{ animationDelay: `${i * 100}ms` }} />)
            ) : isListening ? (
              <Waves className="text-cyan-400 animate-pulse" size={24} />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

const CompanionMode: React.FC<CompanionModeProps> = ({ onBack }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState(0);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState('');
  const [userAge, setUserAge] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('unknown');
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const liveSessionRef = useRef<any>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const audioSourcesRef = useRef(new Set<AudioBufferSourceNode>());

  const loadingMessages = [
    "Analyzing your context...",
    "Consulting the web for accuracy...",
    "Finding research and tutorials...",
    "Preparing your resolution...",
    "Almost ready..."
  ];

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading]);

  useEffect(() => {
    let interval: any;
    if (loading) {
      interval = setInterval(() => setLoadingStage(prev => (prev + 1) % loadingMessages.length), 2500);
    }
    return () => clearInterval(interval);
  }, [loading]);

  const stopLiveSession = async () => {
    if (liveSessionRef.current) {
      try { const s = await liveSessionRef.current; s.close(); } catch(e){}
      liveSessionRef.current = null;
    }
    if (micStreamRef.current) { micStreamRef.current.getTracks().forEach(t => t.stop()); micStreamRef.current = null; }
    audioSourcesRef.current.forEach(s => { try{s.stop();}catch(e){} });
    audioSourcesRef.current.clear();
    if (inputAudioContextRef.current) { await inputAudioContextRef.current.close(); inputAudioContextRef.current = null; }
    if (outputAudioContextRef.current) { await outputAudioContextRef.current.close(); outputAudioContextRef.current = null; }
    setIsLiveActive(false);
    setIsAiSpeaking(false);
    setIsThinking(false);
    nextStartTimeRef.current = 0;
  };

  const startLiveSession = async () => {
    if (isLiveActive) return;
    try {
      setLoading(true);
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            setIsLiveActive(true);
            setLoading(false);
            const source = inputAudioContextRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
            scriptProcessor.onaudioprocess = (e) => {
              const data = e.inputBuffer.getChannelData(0);
              sessionPromise.then(s => s && s.sendRealtimeInput({ media: createBlob(data) }));
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (m: LiveServerMessage) => {
            if (m.serverContent?.modelTurn) {
              setIsAiSpeaking(true); setIsThinking(false);
              const audio = m.serverContent.modelTurn.parts?.[0]?.inlineData?.data;
              if (audio) {
                const ctx = outputAudioContextRef.current;
                if (!ctx) return;
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
                const buf = await decodeAudioData(decode(audio), ctx, 24000, 1);
                const s = ctx.createBufferSource();
                s.buffer = buf; s.connect(ctx.destination);
                s.onended = () => { audioSourcesRef.current.delete(s); if(audioSourcesRef.current.size === 0) setIsAiSpeaking(false); };
                s.start(nextStartTimeRef.current);
                nextStartTimeRef.current += buf.duration;
                audioSourcesRef.current.add(s);
              }
            } else if (!isAiSpeaking && m.serverContent?.inputTranscription) {
              setIsThinking(true);
            }
          },
          onclose: () => stopLiveSession(),
          onerror: () => stopLiveSession(),
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
          systemInstruction: `You are JoySpark Companion. User: ${userName}. You find real solutions and resources.`,
        }
      });
      liveSessionRef.current = sessionPromise;
    } catch (e) { setLoading(false); }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !userAge.trim()) return;
    const group = (age => { const n = parseInt(age); if (isNaN(n)) return 'unknown'; return n <= 17 ? 'teen' : n <= 24 ? 'college' : 'adult'; })(userAge);
    setAgeGroup(group);
    setIsLoggedIn(true);
    setLoading(true);
    const result = await sendMessage(`Greeting. My name is ${userName}.`, [], group, userName, 'companion');
    const { cleanText } = parseJoyUI(result.text);
    setMessages([{ role: 'assistant', content: cleanText, sources: result.sources, timestamp: Date.now() }]);
    setLoading(false);
  };

  const handleSend = async (custom?: string) => {
    const text = (custom || input).trim();
    if (!text || loading) return;
    setMessages(prev => [...prev, { role: 'user', content: text, timestamp: Date.now() }]);
    setInput('');
    setLoading(true);
    const result = await sendMessage(text, messages.map(m => ({ role: m.role, content: m.content })), ageGroup, userName, 'companion');
    const { cleanText } = parseJoyUI(result.text);
    setMessages(prev => [...prev, { role: 'assistant', content: cleanText, sources: result.sources, timestamp: Date.now() }]);
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col p-4 md:p-10 bg-gradient-to-br from-[#f8faff] to-[#edf2ff] font-sans">
      <header className="max-w-4xl mx-auto w-full flex justify-between items-center mb-6 glass p-6 rounded-[3rem] border-2 border-white shadow-xl">
        <div className="flex items-center gap-5 text-indigo-800">
          <button onClick={() => { stopLiveSession(); onBack(); }} className="p-3 bg-indigo-50 rounded-full hover:bg-indigo-100 transition-colors">
            <ChevronLeft size={32} />
          </button>
          <span className="text-5xl">🫶</span>
          <div>
            <h1 className="text-4xl font-black italic">Companion Sanctuary</h1>
            <p className="text-xs font-bold uppercase tracking-widest opacity-60">Empathetic Support App</p>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto w-full flex-grow flex flex-col glass rounded-[4rem] shadow-2xl overflow-hidden border-4 border-white/50 relative">
        {isLoggedIn && (
          <div className="p-8 flex flex-col items-center border-b border-indigo-50 bg-white/40">
            <CompanionAvatar isSpeaking={isAiSpeaking} isThinking={isThinking} isListening={isLiveActive && !isAiSpeaking && !isThinking} />
            <div className="mt-8 text-center">
              <h2 className="text-3xl font-black text-indigo-900 tracking-tight">
                {isAiSpeaking ? "Resolving your query..." : isThinking ? "Formulating a path..." : isLiveActive ? "Listening deeply..." : `Welcome, ${userName}`}
              </h2>
              <div className="mt-6">
                {!isLiveActive ? (
                  <button onClick={startLiveSession} className="px-10 py-5 bg-indigo-600 text-white rounded-full font-black text-xl shadow-xl hover:bg-indigo-700 transition-all flex items-center gap-3">
                    <Mic size={24} /> Start Voice Session
                  </button>
                ) : (
                  <button onClick={stopLiveSession} className="px-8 py-4 bg-red-500 text-white rounded-full font-black text-xl shadow-lg hover:bg-red-600 transition-all flex items-center gap-3">
                    <X size={24} /> End Connection
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div ref={scrollRef} className="flex-grow overflow-y-auto p-8 space-y-8 no-scrollbar">
          {!isLoggedIn ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
               <div className="w-full max-w-md p-10 bg-white rounded-[3rem] shadow-xl border border-indigo-50">
                <span className="text-7xl block mb-6">🧘</span>
                <h2 className="text-4xl font-black text-indigo-700 mb-4 tracking-tighter">Enter Sanctuary</h2>
                <form onSubmit={handleLogin} className="space-y-6">
                  <input type="text" value={userName} onChange={e => setUserName(e.target.value)} placeholder="Full Name" required className="w-full p-6 rounded-2xl border-2 border-indigo-50 text-2xl font-bold outline-none focus:border-indigo-200 transition-colors" />
                  <input type="number" value={userAge} onChange={e => setUserAge(e.target.value)} placeholder="Age" required className="w-full p-6 rounded-2xl border-2 border-indigo-50 text-2xl font-bold outline-none focus:border-indigo-200 transition-colors" />
                  <button type="submit" className="w-full p-6 bg-indigo-600 text-white rounded-2xl font-black text-2xl shadow-lg hover:bg-indigo-700 transition-all">Connect Now</button>
                </form>
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-3 duration-300`}>
                <div className={`max-w-[90%] p-8 rounded-[2rem] shadow-sm text-xl leading-relaxed ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-white text-gray-800 rounded-tl-none border border-indigo-50'}`}>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-8 pt-6 border-t border-indigo-50 grid grid-cols-1 md:grid-cols-2 gap-3">
                      {m.sources.map((s, idx) => (
                        <a key={idx} href={s.uri} target="_blank" rel="noopener noreferrer" className="flex items-start gap-4 p-4 bg-indigo-50/30 hover:bg-indigo-50 rounded-xl transition-all group">
                          <div className={`p-2 rounded-lg bg-white shadow-sm ${s.uri.includes('youtube') ? 'text-red-500' : 'text-indigo-600'}`}>
                            {s.uri.includes('youtube') ? <Youtube size={20}/> : <ExternalLink size={20}/>}
                          </div>
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-indigo-900 line-clamp-1 group-hover:underline">{s.title}</span>
                            <span className="text-[10px] uppercase font-black text-indigo-400 mt-1">{new URL(s.uri).hostname}</span>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {loading && !isLiveActive && (
            <div className="flex justify-start">
              <div className="bg-white p-8 rounded-3xl shadow-md border border-indigo-50 flex flex-col gap-3 w-full max-w-sm">
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <Loader2 className="animate-spin text-indigo-600" size={28} />
                    <Search className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-indigo-200" size={12} />
                  </div>
                  <span className="text-lg font-bold text-indigo-600 italic">{loadingMessages[loadingStage]}</span>
                </div>
                <div className="w-full h-1 bg-indigo-50 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-400 transition-all duration-1000" style={{ width: `${((loadingStage+1)/loadingMessages.length)*100}%` }} />
                </div>
              </div>
            </div>
          )}
        </div>

        {isLoggedIn && !isLiveActive && (
          <div className="p-8 bg-white border-t border-indigo-50">
            <div className="flex gap-4 relative">
              <input type="text" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()} placeholder="Ask for a recipe, book, or study..." className="flex-grow p-6 pr-20 rounded-2xl border-2 border-indigo-50 text-xl font-medium outline-none focus:border-indigo-200 shadow-sm" />
              <button onClick={() => handleSend()} disabled={loading} className="absolute right-3 top-3 w-14 h-14 bg-indigo-600 text-white rounded-xl flex items-center justify-center shadow-lg hover:bg-indigo-700 transition-all">
                <Send size={24} />
              </button>
            </div>
            <div className="mt-4 flex gap-3 overflow-x-auto no-scrollbar">
              {["Healthy Recipe 🥗", "Book Recs 📚", "Research 📄", "Tutorials 🎥"].map(s => (
                <button key={s} onClick={() => handleSend(s)} className="flex-shrink-0 px-4 py-2 bg-indigo-50/50 rounded-full text-sm font-bold text-indigo-600 hover:bg-indigo-50 transition-colors">{s}</button>
              ))}
            </div>
          </div>
        )}
      </main>

      <style>{`
        .glass { background: rgba(255, 255, 255, 0.4); backdrop-filter: blur(16px); }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        @keyframes music-bar { 0%, 100% { height: 20%; } 50% { height: 100%; } }
        .animate-music-bar { animation: music-bar 0.6s infinite ease-in-out; }
      `}</style>
    </div>
  );
};

export default CompanionMode;
