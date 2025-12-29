export const ConnectionState = {
  DISCONNECTED: 'DISCONNECTED',
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  ERROR: 'ERROR',
} as const;

export type ConnectionState = typeof ConnectionState[keyof typeof ConnectionState];

export interface TranscriptionItem {
  text: string;
  isUser: boolean;
  timestamp: number;
}

export interface AudioVisualizerProps {
  isPlaying: boolean;
  volume: number;
}