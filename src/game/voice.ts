// Talking with the people on our terrace. We listen as soon as we join; the microphone is opened at the first press of the
// button and sends only while the button is held. The LiveKit library is loaded when somebody turns voice on, not before.
import type { LocalAudioTrack, Room } from 'livekit-client';

export type VoiceState = 'off' | 'joining' | 'on';
export type VoiceTicket = { url: string; token: string; room: string };

export function createVoice(tell: { state(s: VoiceState): void; /** ids of the people talking now */ talkers(ids: string[]): void; /** our own microphone sends */ live(on: boolean): void; trouble(what: 'denied' | 'lost'): void }) {
  let room: Room | undefined, name = '', pass = 0, heard = new Set<string>();
  let mic: LocalAudioTrack | undefined, want = false, busy = false;

  /** Only people we see on this terrace and have not hidden: nobody else's voice is even sent to us. */
  const sort = () => {
    for (const p of room?.remoteParticipants.values() ?? []) for (const pub of p.trackPublications.values()) if (pub.isDesired !== heard.has(p.identity)) pub.setSubscribed(heard.has(p.identity));
    // Whoever holds the button is talking. Going by loudness, the name would blink between two words.
    tell.talkers([...(room?.remoteParticipants.values() ?? [])].filter((p) => heard.has(p.identity) && [...p.trackPublications.values()].some((pub) => !pub.isMuted)).map((p) => p.identity));
  };
  function leave() {
    pass++; want = false;
    const old = room; room = undefined; name = '';
    mic?.stop(); mic = undefined;
    void old?.disconnect().catch(() => {});
    tell.live(false); tell.talkers([]); tell.state('off');
  }
  async function join(t: VoiceTicket) {
    if (room && name === t.room) return; // the game line was renewed; the voice line is still good
    leave();
    const mine = ++pass;
    tell.state('joining');
    try {
      const { Room, RoomEvent } = await import('livekit-client');
      if (mine !== pass) return;
      const r = new Room({ stopLocalTrackOnUnpublish: true });
      room = r; name = t.room;
      r.on(RoomEvent.TrackPublished, sort).on(RoomEvent.TrackUnpublished, sort).on(RoomEvent.TrackMuted, sort).on(RoomEvent.TrackUnmuted, sort).on(RoomEvent.ParticipantConnected, sort).on(RoomEvent.ParticipantDisconnected, sort)
        .on(RoomEvent.TrackSubscribed, (track) => { track.attach(); })
        .on(RoomEvent.TrackUnsubscribed, (track) => { for (const el of track.detach()) el.remove(); })
        .on(RoomEvent.Disconnected, () => { if (room === r) { leave(); tell.trouble('lost'); } });
      await r.connect(t.url, t.token, { autoSubscribe: false });
      if (mine !== pass) return void r.disconnect();
      void r.startAudio().catch(() => {});
      sort();
      tell.state('on');
    } catch (e) {
      console.error(e);
      if (mine === pass) { leave(); tell.trouble('lost'); }
    }
  }
  /** Bring the microphone to where the finger is, one step at a time: the button can be let go while the browser is still asking. */
  async function follow() {
    if (busy) return;
    busy = true;
    const mine = pass;
    try {
      while (room && mine === pass && (mic ? mic.isMuted === want : want)) {
        if (!mic) {
          const { createLocalAudioTrack, Track } = await import('livekit-client');
          const track = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true, autoGainControl: true });
          if (mine !== pass) { track.stop(); break; }
          mic = track;
          if (!want) await track.mute();
          await room.localParticipant.publishTrack(track, { source: Track.Source.Microphone });
        } else if (want) await mic.unmute(); else await mic.mute();
      }
      if (mine === pass) tell.live(!!mic && !mic.isMuted);
    } catch (e) {
      console.error(e);
      if (mine === pass) { want = false; mic?.stop(); mic = undefined; tell.live(false); tell.trouble('denied'); }
    } finally {
      busy = false;
      if (mine !== pass && want) void follow();
    }
  }
  return {
    join, leave,
    talk(on: boolean) { if (want === on || (on && !room)) return; want = on; if (!on) tell.live(false); void follow(); },
    hear(ids: string[]) { if (ids.length === heard.size && ids.every((id) => heard.has(id))) return; heard = new Set(ids); sort(); },
  };
}
