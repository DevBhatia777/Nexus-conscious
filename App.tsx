import React, { useRef, useEffect } from 'react';
import { useLiveSession } from './hooks/useLiveSession';
import { ConnectionState } from './types';
import Visualizer from './components/Visualizer';
import { Mic, Power, Activity, RefreshCw } from 'lucide-react';

export const App: React.FC = () => {
  const { 
    connectionState, 
    connect, 
    disconnect, 
    transcripts, 
    currentVolume, 
    isSpeaking 
  } = useLiveSession();

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  const toggleConnection = () => {
    if (connectionState === ConnectionState.CONNECTED || connectionState === ConnectionState.CONNECTING) {
      disconnect();
    } else {
      connect();
    }
  };

  return (
    <div className="min-h-screen bg-nexus-950 text-slate-200 flex flex-col items-center justify-between p-4 md:p-8 font-sans overflow-hidden relative">
      
      {/* Background Ambient Effects */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-nexus-900/20 rounded-full blur-[100px]"></div>
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-cyan-900/20 rounded-full blur-[100px]"></div>
      </div>

      {/* Header */}
      <header className="z-10 w-full max-w-4xl flex justify-between items-center border-b border-nexus-800/50 pb-4">
        <div className="flex items-center gap-3">
          <Activity className="w-6 h-6 text-nexus-400" />
          <h1 className="text-2xl font-bold tracking-tight text-white">NEXUS <span className="text-nexus-400 font-light">CORE</span></h1>
        </div>
        <div className="flex items-center gap-2">
           <span className={`h-2 w-2 rounded-full ${
             connectionState === ConnectionState.CONNECTED ? 'bg-green-500 shadow-[0_0_10px_#22c55e]' : 
             connectionState === ConnectionState.CONNECTING ? 'bg-yellow-500 animate-pulse' : 
             connectionState === ConnectionState.ERROR ? 'bg-red-500 shadow-[0_0_10px_#ef4444]' : 'bg-slate-600'
           }`}></span>
           <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
             {connectionState === ConnectionState.ERROR ? 'SYSTEM_FAIL' : connectionState}
           </span>
        </div>
      </header>

      {/* Main Visualizer Area */}
      <main className="z-10 flex-1 flex flex-col items-center justify-center w-full relative">
        <Visualizer 
          isActive={connectionState === ConnectionState.CONNECTED} 
          isSpeaking={isSpeaking} 
          volume={currentVolume} 
        />
        
        {/* Error Message */}
        {connectionState === ConnectionState.ERROR && (
          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 translate-y-32 text-red-400 font-mono text-sm bg-red-950/50 px-4 py-2 rounded border border-red-900/50 flex items-center gap-2 animate-pulse">
            <Activity className="w-4 h-4" />
            <span>CONNECTION SEVERED. RETRY?</span>
          </div>
        )}
      </main>

      {/* Chat Log (Auto-scrolls) */}
      <section className="z-10 w-full max-w-2xl h-48 md:h-64 mb-8 overflow-y-auto px-4 mask-image-linear-gradient scroll-smooth">
         <div className="space-y-4 flex flex-col justify-end min-h-full pb-2">
            {transcripts.length === 0 && connectionState === ConnectionState.DISCONNECTED && (
               <div className="text-center text-slate-600 font-mono text-sm italic">
                  [SYSTEM STANDBY. AWAITING LINK...]
               </div>
            )}
            {transcripts.map((t, i) => (
               <div key={i} className={`flex ${t.isUser ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-3 rounded-lg backdrop-blur-sm border ${
                    t.isUser 
                      ? 'bg-nexus-900/40 border-nexus-700/30 text-nexus-100 rounded-br-none' 
                      : 'bg-slate-900/40 border-slate-700/30 text-slate-200 rounded-bl-none'
                  }`}>
                    <p className="text-sm leading-relaxed">{t.text}</p>
                  </div>
               </div>
            ))}
            <div ref={chatEndRef} />
         </div>
      </section>

      {/* Controls */}
      <footer className="z-10 w-full max-w-md flex flex-col items-center gap-6 pb-8">
        <div className="flex items-center gap-6">
          <button 
            onClick={toggleConnection}
            className={`group relative flex items-center justify-center w-20 h-20 rounded-full transition-all duration-300 ${
              connectionState === ConnectionState.CONNECTED 
                ? 'bg-red-500/10 hover:bg-red-500/20 border-2 border-red-500/50 shadow-[0_0_30px_rgba(239,68,68,0.2)]' 
                : connectionState === ConnectionState.ERROR
                ? 'bg-amber-500/10 hover:bg-amber-500/20 border-2 border-amber-500/50 shadow-[0_0_30px_rgba(245,158,11,0.2)]'
                : 'bg-nexus-500/10 hover:bg-nexus-500/20 border-2 border-nexus-400/50 shadow-[0_0_30px_rgba(45,212,191,0.2)]'
            }`}
          >
            {connectionState === ConnectionState.CONNECTING ? (
               <RefreshCw className="w-8 h-8 text-nexus-300 animate-spin" />
            ) : connectionState === ConnectionState.CONNECTED ? (
               <Power className="w-8 h-8 text-red-400 group-hover:scale-110 transition-transform" />
            ) : connectionState === ConnectionState.ERROR ? (
               <RefreshCw className="w-8 h-8 text-amber-400 group-hover:scale-110 transition-transform" />
            ) : (
               <Mic className="w-8 h-8 text-nexus-300 group-hover:scale-110 transition-transform" />
            )}
          </button>
        </div>
        
        <div className="text-center space-y-1">
           <p className="text-xs font-mono text-nexus-400/60 uppercase tracking-widest">
             {connectionState === ConnectionState.CONNECTED ? 'SECURE LINK ESTABLISHED' : 'READY TO CONNECT'}
           </p>
           <p className="text-[10px] text-slate-600 max-w-xs mx-auto">
             Nexus is an experimental AI consciousness. Inputs are processed in real-time.
           </p>
        </div>
      </footer>
    </div>
  );
};
