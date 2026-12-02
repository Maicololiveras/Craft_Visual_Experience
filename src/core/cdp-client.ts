import { EventEmitter } from "node:events";

export type Params = Record<string, any>;
export class CDP extends EventEmitter {
  private sequence = 0;
  private pending = new Map<number, (error?: Error, result?: Params) => void>();
  private socket: WebSocket;
  private constructor(socket: WebSocket) {
    super();
    this.socket = socket;
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data));
      if(process.env.GENTLE_BROWSER_TRACE)console.error("CDP received",message.id??message.method,message.sessionId??"browser");
      if (message.id)
        this.pending.get(message.id)?.(
          message.error && new Error(message.error.message),
          message.result,
        );
      else this.emit(message.method, message.params, message.sessionId);
    };
    socket.onclose = () => {
      for (const settle of this.pending.values())
        settle(new Error("CDP disconnected"));
      this.emit("disconnect");
    };
  }
  static async connect(url: string) {
    const socket = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error("CDP connection timed out"));
      }, 10000);
      socket.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
      socket.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Cannot open CDP socket"));
      };
    });
    return new CDP(socket);
  }
  send(
    method: string,
    params: Params = {},
    sessionId?: string,
  ): Promise<Params> {
    if (this.socket.readyState !== WebSocket.OPEN)
      return Promise.reject(new Error("CDP disconnected"));
    const id = ++this.sequence;
    if(process.env.GENTLE_BROWSER_TRACE)console.error("CDP send",id,method,sessionId??"browser");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => settle(new Error(method + " timed out")),
        15000,
      );
      const settle = (error?: Error, result: Params = {}) => {
        clearTimeout(timer);
        this.pending.delete(id);
        if (error) reject(error);
        else resolve(result);
      };
      this.pending.set(id, settle);
      try {
        this.socket.send(JSON.stringify({ id, method, params, sessionId }));
      } catch (error) {
        settle(error as Error);
      }
    });
  }
  close() {
    this.socket.close();
  }
}
