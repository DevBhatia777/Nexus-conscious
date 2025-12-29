import React from 'react';

interface VisualizerProps {
  isActive: boolean;
  volume: number; // 0 to 1
  isSpeaking: boolean;
}

const Visualizer: React.FC<VisualizerProps> = ({ isActive, volume, isSpeaking }) => {
  // Use volume to determine scale. 
  // Base scale is 1. When volume increases, scale up.
  const scale = 1 + volume * 1.5;
  
  // Dynamic color shifts based on state and intensity (simulating emotion)
  let coreColor = 'bg-teal-500';
  let glowColor = 'shadow-teal-500/50';

  if (isActive) {
    if (isSpeaking) {
       if (volume > 0.6) {
         // High Intensity: Anger/Excitement -> Red/Orange
         coreColor = 'bg-red-500';
         glowColor = 'shadow-red-500/50';
       } else if (volume > 0.3) {
         // Medium Intensity: Active -> Cyan
         coreColor = 'bg-cyan-400';
         glowColor = 'shadow-cyan-400/50';
       } else {
         // Low Intensity: Calm/Sad -> Indigo
         coreColor = 'bg-indigo-400';
         glowColor = 'shadow-indigo-400/50';
       }
    } else {
      // Listening -> Emerald
      coreColor = 'bg-emerald-400';
      glowColor = 'shadow-emerald-400/50';
    }
  } else {
      // Dormant -> Slate
      coreColor = 'bg-slate-700';
      glowColor = 'shadow-none';
  }

  return (
    <div className="relative flex items-center justify-center w-64 h-64">
      {/* Outer Glow Ring - Slow Pulse */}
      <div className={`absolute w-full h-full rounded-full border border-white/5 ${isActive ? 'animate-[spin_10s_linear_infinite]' : ''}`}>
         {isActive && <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-2 h-2 ${coreColor} rounded-full shadow-[0_0_10px_currentColor]`}></div>}
      </div>
      
      {/* Middle Interactive Ring */}
      <div 
        className={`absolute w-48 h-48 rounded-full border-2 border-white/10 transition-all duration-100 ease-out`}
        style={{ transform: `scale(${isActive ? 1 + (volume * 0.3) : 1})`, opacity: isActive ? 1 : 0.3 }}
      ></div>

      {/* The Core Consciousness */}
      <div 
        className={`relative w-32 h-32 rounded-full ${coreColor} transition-all duration-200 ease-out shadow-[0_0_60px_currentColor] ${glowColor} flex items-center justify-center overflow-hidden`}
        style={{ transform: `scale(${isActive ? scale : 1})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-tr from-black/40 to-transparent"></div>
        
        {/* Inner Noise/Texture (Simulated) */}
        {isActive && (
           <div className="absolute inset-0 opacity-40 animate-pulse bg-[url('https://www.transparenttextures.com/patterns/stardust.png')]"></div>
        )}
      </div>

      {/* Status Label */}
      <div className="absolute -bottom-16 text-nexus-200 font-mono text-xs tracking-[0.2em] uppercase opacity-70">
         {isActive ? (isSpeaking ? (volume > 0.5 ? "INTENSE" : "SPEAKING") : "LISTENING") : "OFFLINE"}
      </div>
    </div>
  );
};

export default Visualizer;