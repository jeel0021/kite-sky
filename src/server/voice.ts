// Voice chat runs through LiveKit. The game server only hands out tickets: for one player, one terrace, microphone only.
import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';

export type Ticket = { url: string; token: string; room: string };
export interface Voice {
  /** Without keys there is no voice chat, and the game does not show the button. */
  ready(): boolean;
  ticket(key: string, id: string): Promise<Ticket>;
  /** Put somebody out of the voice room. Their old ticket is worth nothing afterwards. */
  remove(key: string, id: string): Promise<void>;
}

/** Read when needed: Next.js loads the .env file after this module. */
const keys = () => ({ url: process.env.LIVEKIT_URL ?? '', key: process.env.LIVEKIT_API_KEY ?? '', secret: process.env.LIVEKIT_API_SECRET ?? '' });
/** Previews and the live game may share one LiveKit project, but never a room. */
const roomOf = (key: string) => `${process.env.VERCEL_ENV ?? 'local'}-${key}`;

export const livekit: Voice = {
  ready: () => Object.values(keys()).every(Boolean),
  async ticket(key, id) {
    const { url, key: apiKey, secret } = keys(), room = roomOf(key);
    // LiveKit writes identities in its logs, so it gets the short-lived number of this visit and never a player name.
    const t = new AccessToken(apiKey, secret, { identity: id, ttl: '10m' });
    t.addGrant({ roomJoin: true, room, canSubscribe: true, canPublish: true, canPublishSources: [TrackSource.MICROPHONE], canPublishData: false, canUpdateOwnMetadata: false });
    return { url, token: await t.toJwt(), room };
  },
  async remove(key, id) {
    const { url, key: apiKey, secret } = keys();
    await new RoomServiceClient(url.replace(/^ws/, 'http'), apiKey, secret).removeParticipant(roomOf(key), id);
  },
};
