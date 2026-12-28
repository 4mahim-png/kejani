// Minimal types for the parts of `ws` we use (remove if you install @types/ws).
declare module 'ws' {
  export class WebSocket { static OPEN: number; readyState: number; send(data: string): void; on(event: string, cb: (...args: any[]) => void): void }
  export class WebSocketServer { constructor(opts: object); on(event: string, cb: (...args: any[]) => void): void }
}
