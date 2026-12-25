import { hear, isWelcome, join, leave, MOST_PEOPLE, newNote, TOO_MANY } from './room.ts';
import type { Note, Peer } from './room.ts';

/** The few parts of Cloudflare's runtime used here. */
type Socket = {
  send(text: string): void; close(code?: number, reason?: string): void; accept(): void;
  serializeAttachment(value: Note): void; deserializeAttachment(): Note | null;
};
type State = {
  acceptWebSocket(socket: Socket, tags: string[]): void;
  getWebSockets(tag?: string): Socket[];
  setWebSocketAutoResponse(pair: object): void;
  getWebSocketAutoResponseTimestamp(socket: Socket): Date | null;
};
type Env = { ORIGINS: string; PLAZA: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } } };
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
declare const WebSocketRequestResponsePair: new (request: string, response: string) => object;

/** One household or office may open the site in a few tabs, but nobody fills the plaza alone. */
const MOST_PER_ADDRESS = 6;
/** The site pings every 25 seconds. A connection this quiet belongs to a laptop that was shut. */
const SILENT = 80_000;

const accepted = (socket: Socket) => new Response(null, { status: 101, webSocket: socket } as ResponseInit);

/** Answers, and then closes with a code, because a browser hides the status of a refused socket from the page. */
function turnAway(code: number, reason: string) {
  const { 0: client, 1: server } = new WebSocketPair();
  server.accept();
  server.close(code, reason);
  return accepted(client);
}

/** Everyone who is in the plaza now. It sleeps between messages, and what it knows stays with each connection. */
export class Plaza {
  private state: State;
  constructor(state: State) {
    this.state = state;
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private peer(socket: Socket): Peer {
    return {
      note: socket.deserializeAttachment()!,
      save: (note) => socket.serializeAttachment(note),
      send: (text) => { try { socket.send(text); } catch { /* It is closing. */ } },
      close: (code, reason) => { try { socket.close(code, reason); } catch { /* It has closed. */ } },
    };
  }

  private others(me: Socket | null) {
    return this.state.getWebSockets().filter((socket) => socket !== me && socket.deserializeAttachment()).map((socket) => ({ socket, peer: this.peer(socket) }));
  }

  private sweep(now: number) {
    for (const { socket, peer } of this.others(null)) {
      const heard = Math.max(peer.note.heardAt, this.state.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0);
      if (now - heard > SILENT) this.forget(socket);
    }
  }

  private forget(socket: Socket) {
    const note = socket.deserializeAttachment();
    if (!note) return;
    const me = this.peer(socket);
    leave(me, this.others(socket).map(({ peer }) => peer));
    // Told once, whichever of close, error or silence comes first.
    socket.serializeAttachment({ ...note, stand: null });
    me.close(1000, 'Bye');
  }

  async fetch(request: Request) {
    const now = Date.now();
    this.sweep(now);
    // The address only counts connections. It goes when the connection does, and is never written down.
    const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (this.state.getWebSockets().length >= MOST_PEOPLE || this.state.getWebSockets(address).length >= MOST_PER_ADDRESS) return turnAway(TOO_MANY, 'The plaza is full');
    const { 0: client, 1: server } = new WebSocketPair();
    this.state.acceptWebSocket(server, [address]);
    server.serializeAttachment(newNote(now));
    join(this.peer(server), this.others(server).map(({ peer }) => peer));
    return accepted(client);
  }

  webSocketMessage(socket: Socket, text: unknown) {
    hear(this.peer(socket), this.others(socket).map(({ peer }) => peer), text, Date.now());
  }
  webSocketClose(socket: Socket) { this.forget(socket); }
  webSocketError(socket: Socket) { this.forget(socket); }
}

export default {
  async fetch(request: Request, env: Env) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Srujan Universe relay\n');
    if (!isWelcome(request.headers.get('Origin'), env.ORIGINS)) return new Response('Not from here\n', { status: 403 });
    return env.PLAZA.get(env.PLAZA.idFromName('plaza')).fetch(request);
  },
};
