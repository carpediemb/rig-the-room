import { GameRoomDO } from './GameRoomDO';

export { GameRoomDO };

export interface Env {
  GAME_ROOMS: DurableObjectNamespace;
  ASSETS: Fetcher;
}

const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';

function generateRoomCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

function normalizeRoomCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (cleaned.length !== 4) return null;
  return cleaned;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health endpoint
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, service: 'rig-the-room' });
    }

    // Create a new game room
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      for (let attempt = 0; attempt < 12; attempt++) {
        const roomCode = generateRoomCode();
        const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(roomCode));
        const res = await stub.fetch('https://room.internal/internal/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode }),
        });

        if (res.status === 200) {
          const data = await res.json();
          return Response.json(data, { status: 201 });
        }
      }
      return Response.json({ error: 'Unable to allocate room code. Please retry.' }, { status: 503 });
    }

    // Check room status before joining
    const statusMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z]{4})$/);
    if (statusMatch && request.method === 'GET') {
      const code = normalizeRoomCode(statusMatch[1]);
      if (!code) {
        return Response.json({ exists: false }, { status: 400 });
      }
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(code));
      return stub.fetch('https://room.internal/internal/status', { method: 'GET' });
    }

    // WebSocket upgrade routed directly to the room's Durable Object
    const wsMatch = url.pathname.match(/^\/ws\/([A-Za-z]{4})$/);
    if (wsMatch) {
      const code = normalizeRoomCode(wsMatch[1]);
      if (!code) {
        return new Response('Invalid room code', { status: 400 });
      }
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(code));
      return stub.fetch(request);
    }

    // Serve SPA static assets
    return env.ASSETS.fetch(request);
  },
};
