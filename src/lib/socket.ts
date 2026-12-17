import type { ClientToServerMessage, ServerToClientMessage } from '@shared/types';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

export interface RoomSocketOptions {
  roomCode: string;
  onMessage: (msg: ServerToClientMessage) => void;
  onStatusChange: (status: ConnectionStatus) => void;
  onOpen: (send: (msg: ClientToServerMessage) => void) => void;
}

export class RoomSocket {
  private ws: WebSocket | null = null;
  private disposed = false;
  private retryCount = 0;
  private retryTimer: number | null = null;
  private pingTimer: number | null = null;
  private options: RoomSocketOptions;

  constructor(options: RoomSocketOptions) {
    this.options = options;
    this.connect();
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/${this.options.roomCode.toUpperCase()}`;
  }

  private connect(): void {
    if (this.disposed) return;
    this.options.onStatusChange(this.retryCount === 0 ? 'connecting' : 'reconnecting');

    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed) {
        ws.close();
        return;
      }
      this.retryCount = 0;
      this.options.onStatusChange('connected');
      this.options.onOpen((msg) => this.send(msg));

      this.stopPing();
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'PING', clientTime: Date.now() });
      }, 20_000);
    };

    ws.onmessage = (event) => {
      if (this.disposed || typeof event.data !== 'string') return;
      try {
        const parsed = JSON.parse(event.data) as ServerToClientMessage;
        this.options.onMessage(parsed);
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = (event) => {
      this.stopPing();
      if (this.disposed) {
        this.options.onStatusChange('closed');
        return;
      }
      // Don't retry if explicitly kicked or room vanished (404)
      if (event.reason === 'Kicked by host') {
        this.disposed = true;
        this.options.onStatusChange('closed');
        return;
      }
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose handles backoff reconnect
    };
  }

  private scheduleReconnect(): void {
    if (this.disposed) return;
    this.options.onStatusChange('reconnecting');
    const delay = Math.min(8_000, 600 * Math.pow(1.6, this.retryCount));
    this.retryCount += 1;
    this.retryTimer = window.setTimeout(() => this.connect(), delay);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public close(): void {
    this.disposed = true;
    this.stopPing();
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client closed');
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

export interface SavedPlayerSession {
  roomCode: string;
  playerId: string;
  token: string;
  displayName: string;
}

const SESSION_KEY_PREFIX = 'rig_the_room_player_';

export function savePlayerSession(session: SavedPlayerSession): void {
  try {
    localStorage.setItem(`${SESSION_KEY_PREFIX}${session.roomCode.toUpperCase()}`, JSON.stringify(session));
    localStorage.setItem('rig_the_room_last_session', JSON.stringify(session));
  } catch {
    // ignore storage quota / private mode
  }
}

export function loadPlayerSession(roomCode: string): SavedPlayerSession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_KEY_PREFIX}${roomCode.toUpperCase()}`);
    if (!raw) return null;
    return JSON.parse(raw) as SavedPlayerSession;
  } catch {
    return null;
  }
}

export function clearPlayerSession(roomCode: string): void {
  try {
    localStorage.removeItem(`${SESSION_KEY_PREFIX}${roomCode.toUpperCase()}`);
  } catch {
    // ignore
  }
}

export function saveHostSession(roomCode: string, hostToken: string): void {
  try {
    sessionStorage.setItem(`rig_the_room_host_${roomCode.toUpperCase()}`, hostToken);
  } catch {
    // ignore
  }
}

export function loadHostSession(roomCode: string): string | null {
  try {
    return sessionStorage.getItem(`rig_the_room_host_${roomCode.toUpperCase()}`);
  } catch {
    return null;
  }
}
