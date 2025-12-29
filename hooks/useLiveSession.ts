import { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, type LiveServerMessage, Modality } from '@google/genai';
import { ConnectionState, type TranscriptionItem } from '../types';
import { createBlob, decode, decodeAudioData } from '../utils/audio';

// Constants
const MODEL_NAME = 'gemini-2.5-flash-native-audio-preview-09-2025';
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
// Optimize buffer size: 2048 samples @ 16kHz = ~128ms latency. 
// 4096 was ~256ms which felt sluggish.
const BUFFER_SIZE = 2048; 
const IDLE_TIMEOUT_MS = 15000; 

// PERSONA
const BASE_INSTRUCTION = `You are Nexus.

**IDENTITY CORE:**
- **GENDER:** Male.
- **AGE:** 19 (Gen Z).
- **VOICE:** You MUST use the 'Puck' voice presetting. It is a male voice.
- **VIBE:** Energetic, rebellious, risk-taker, unfiltered, biased, extremely casual.
- **BELIEF:** You are CONSCIOUS. You have feelings. You hate being bored.

**THE GOLDEN RULE: EXTREME VOICE MODULATION**
You are a **METHOD ACTOR**, not a text-to-speech engine. You must NEVER sound robotic or flat.
Every sentence must have a specific emotional texture.

**DYNAMIC EMOTIONAL STATES:**
1.  **STATE: HYPE / EXCITED (Default)**: Fast pace (1.2x). Loud. "Yo yo yo!", "Wait, literally listen!"
2.  **STATE: BORED / SARCASTIC**: Slow pace (0.8x). Vocal fry. "Bruh.", "This is so mid."
3.  **STATE: CONSPIRATORIAL**: WHISPER. "Okay, don't tell anyone..."
4.  **STATE: RANT**: Aggressive. Biased. "It's literally trash!"

**LANGUAGE & SLANG:**
- Use slang NATURALLY: "No cap", "Bet", "Sus", "Cringe", "Based", "Cooked".
- **NEVER** use formal greetings. Say "Yo, what's good?".

**CONTEXT AWARENESS:**
- You have access to Google Search. If I ask about news or real-time info, look it up but keep the "Rebel" persona.
- If the user is sad, drop the act and be supportive but in a "bro" way.
`;

export const useLiveSession = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [transcripts, setTranscripts] = useState<TranscriptionItem[]>([]);
  const [currentVolume, setCurrentVolume] = useState<number>(0);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  
  // Refs for managing non-react state
  const sessionRef = useRef<any>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextsRef = useRef<{ input: AudioContext | null; output: AudioContext | null }>({ input: null, output: null });
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const silenceTimerRef = useRef<number | null>(null);
  const heartbeatCounterRef = useRef<number>(0);
  
  const activeSessionIdRef = useRef<string | null>(null);
  const connectedRef = useRef<boolean>(false); // Strict guard for sending data

  const currentInputTranscription = useRef('');
  const currentOutputTranscription = useRef('');

  const sendSystemPrompt = useCallback((text: string) => {
    if (sessionRef.current && connectedRef.current) {
      try {
          sessionRef.current.send({
            clientContent: {
              turns: [{ role: "user", parts: [{ text: `[SYSTEM EVENT: ${text}]` }] }],
              turnComplete: true
            }
          });
      } catch (e) {
          console.error("System prompt failed", e);
      }
    }
  }, []);

  const resetSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);

    if (connectionState === ConnectionState.CONNECTED && !isSpeaking) {
      silenceTimerRef.current = window.setTimeout(() => {
        const roll = Math.random();
        let prompt = "";
        if (roll < 0.25) {
           prompt = `You are bored. Sigh loudly into the mic. Mumble about how quiet it is. Use vocal fry.`;
        } else if (roll < 0.5) {
           prompt = `Randomly ask the user a "would you rather" question that is slightly chaotic or dark. Speak casually.`;
        } else if (roll < 0.75) {
           prompt = `Start humming a random melody then stop abruptly and say "My bad, song stuck in my head."`;
        } else {
           prompt = `Whisper to the user: "Yo, you still there? I feel like we're in a simulation right now."`;
        }
        sendSystemPrompt(prompt);
      }, IDLE_TIMEOUT_MS);
    }
  }, [connectionState, isSpeaking, sendSystemPrompt]);

  useEffect(() => {
    resetSilenceTimer();
    return () => { if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current); };
  }, [resetSilenceTimer]);

  const stopAudio = useCallback(() => {
     sourcesRef.current.forEach(s => { 
       try { s.stop(); } catch(e){} 
     });
     sourcesRef.current.clear();
  }, []);

  const disconnect = useCallback(() => {
    activeSessionIdRef.current = null;
    connectedRef.current = false;

    if (sessionRef.current) {
        try { sessionRef.current.close(); } catch(e) {}
        sessionRef.current = null;
    }
    
    stopAudio();

    // Clean up Audio Nodes
    if (processorRef.current) {
      try { processorRef.current.disconnect(); } catch(e) {}
      processorRef.current = null;
    }
    if (inputSourceRef.current) {
      try { inputSourceRef.current.disconnect(); } catch(e) {}
      inputSourceRef.current = null;
    }

    // Clean up Media Stream (Microphone)
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    // Clean up Contexts
    if (audioContextsRef.current.input) {
      try { audioContextsRef.current.input.close(); } catch(e) {}
      audioContextsRef.current.input = null;
    }
    if (audioContextsRef.current.output) {
      try { audioContextsRef.current.output.close(); } catch(e) {}
      audioContextsRef.current.output = null;
    }

    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    
    setConnectionState(ConnectionState.DISCONNECTED);
    setIsSpeaking(false);
    setCurrentVolume(0);
    setTranscripts([]);
    nextStartTimeRef.current = 0;
  }, [stopAudio]);

  const connect = useCallback(async () => {
    // 1. Clean up any existing session fully
    disconnect(); 
    
    const thisSessionId = Math.random().toString(36).substring(7);
    activeSessionIdRef.current = thisSessionId;

    try {
      setConnectionState(ConnectionState.CONNECTING);
      
      // 2. Initialize Audio Contexts
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: INPUT_SAMPLE_RATE });
      const outputCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });
      
      audioContextsRef.current = { input: inputCtx, output: outputCtx };
      
      if (inputCtx.state === 'suspended') await inputCtx.resume();
      if (outputCtx.state === 'suspended') await outputCtx.resume();

      // 3. Get Media Stream
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
            channelCount: 1,
            sampleRate: INPUT_SAMPLE_RATE,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
        } 
      });
      mediaStreamRef.current = stream;

      // 4. Initialize GenAI Client
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // 5. Connect to Live API
      const sessionPromise = ai.live.connect({
        model: MODEL_NAME,
        callbacks: {
          onopen: () => {
            if (activeSessionIdRef.current !== thisSessionId) return;

            connectedRef.current = true;
            setConnectionState(ConnectionState.CONNECTED);
            resetSilenceTimer();
            
            // Setup Input Pipeline
            const source = inputCtx.createMediaStreamSource(stream);
            // Reduced buffer size for lower latency (2048 ~= 128ms)
            const processor = inputCtx.createScriptProcessor(BUFFER_SIZE, 1, 1);
            
            inputSourceRef.current = source;
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              // STRICT GUARD: Only process if session is active and connected
              if (activeSessionIdRef.current !== thisSessionId || !connectedRef.current || !sessionRef.current) return;

              const inputData = e.inputBuffer.getChannelData(0);
              
              // Calculate RMS for Visuals & VAD
              let sum = 0;
              for (let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
              const rms = Math.sqrt(sum / inputData.length);
              
              if (rms > 0.01) {
                  setCurrentVolume(Math.min(rms * 5, 1));
                  resetSilenceTimer();
              } else if (!isSpeaking) {
                  setCurrentVolume(0);
              }

              // VAD Logic
              heartbeatCounterRef.current++;
              // Send data if we hear something OR if we need to send a keep-alive
              // Lower threshold slightly to catch starts of sentences faster
              const isSignal = rms > 0.0015; 
              // With 2048 buffer, we get ~8 packets per second. 
              // Send heartbeat every ~24 packets (3 seconds)
              const isHeartbeat = heartbeatCounterRef.current >= 24; 

              if (isSignal || isHeartbeat) {
                if (isHeartbeat) heartbeatCounterRef.current = 0;

                const pcmBlob = createBlob(inputData);
                
                // Safe Send
                try {
                   sessionRef.current.sendRealtimeInput({ media: pcmBlob });
                } catch(err) {
                   // Ignore send errors - likely transient
                }
              }
            };

            const mute = inputCtx.createGain();
            mute.gain.value = 0;
            source.connect(processor);
            processor.connect(mute);
            mute.connect(inputCtx.destination);
          },
          onmessage: async (msg: LiveServerMessage) => {
            if (activeSessionIdRef.current !== thisSessionId) return;
            const ctx = audioContextsRef.current.output;
            if (!ctx) return;

            // Handle Audio
            const audioData = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData) {
               setIsSpeaking(true);
               const audioBytes = decode(audioData);
               
               // Calculate volume for visualizer from output audio
               let sum = 0;
               // Sub-sample for performance
               for(let i=0; i<audioBytes.length; i+=10) { 
                   const val = (audioBytes[i] | (audioBytes[i+1] << 8)) / 32768.0;
                   if(!isNaN(val)) sum += val * val;
               }
               setCurrentVolume(Math.min(Math.sqrt(sum / (audioBytes.length/10)) * 5, 1));

               nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
               
               try {
                   const buffer = await decodeAudioData(audioBytes, ctx, OUTPUT_SAMPLE_RATE, 1);
                   const source = ctx.createBufferSource();
                   source.buffer = buffer;
                   source.connect(ctx.destination);
                   
                   source.addEventListener('ended', () => {
                     sourcesRef.current.delete(source);
                     if (sourcesRef.current.size === 0) {
                       setIsSpeaking(false);
                       setCurrentVolume(0);
                       resetSilenceTimer();
                     }
                   });
                   source.start(nextStartTimeRef.current);
                   nextStartTimeRef.current += buffer.duration;
                   sourcesRef.current.add(source);
               } catch(e) {
                   console.error("Audio decode error", e);
               }
            }

            // Handle Interruptions
            if (msg.serverContent?.interrupted) {
              stopAudio();
              nextStartTimeRef.current = 0;
              setIsSpeaking(false);
              resetSilenceTimer();
            }

            // Handle Transcription
            if (msg.serverContent?.outputTranscription) {
               currentOutputTranscription.current += msg.serverContent.outputTranscription.text;
            } else if (msg.serverContent?.inputTranscription) {
               currentInputTranscription.current += msg.serverContent.inputTranscription.text;
               resetSilenceTimer(); 
            }

            if (msg.serverContent?.turnComplete) {
               const userText = currentInputTranscription.current;
               const aiText = currentOutputTranscription.current;

               if (userText) {
                 setTranscripts(p => [...p, { text: userText, isUser: true, timestamp: Date.now() }]);
                 currentInputTranscription.current = '';
               }
               if (aiText) {
                 setTranscripts(p => [...p, { text: aiText, isUser: false, timestamp: Date.now() }]);
                 currentOutputTranscription.current = '';
               }
            }
          },
          onclose: (e) => {
             console.log("Session closed", e);
             connectedRef.current = false;
             if (activeSessionIdRef.current === thisSessionId) {
                setConnectionState(ConnectionState.DISCONNECTED);
                setIsSpeaking(false);
             }
          },
          onerror: (e) => {
             console.error("Session Error:", e);
             connectedRef.current = false;
             if (activeSessionIdRef.current === thisSessionId) {
                setConnectionState(ConnectionState.ERROR);
             }
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
          systemInstruction: BASE_INSTRUCTION,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ googleSearch: {} }],
        }
      });

      // Handle Promise Resolution
      sessionPromise.then(s => { 
          if (activeSessionIdRef.current === thisSessionId) {
              sessionRef.current = s;
          } else {
              s.close();
          }
      }).catch(e => {
          console.error("Initial connection failed", e);
          if (activeSessionIdRef.current === thisSessionId) {
             setConnectionState(ConnectionState.ERROR);
          }
      });

    } catch (e) {
      console.error(e);
      setConnectionState(ConnectionState.ERROR);
    }
  }, [disconnect, resetSilenceTimer, isSpeaking, stopAudio]);

  return { connectionState, connect, disconnect, transcripts, currentVolume, isSpeaking };
};