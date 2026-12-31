# Kite Sky

An original 3D rooftop kite-fighting game. Next.js, three.js, multiplayer over WebSockets.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000, online play included, no database needed
npm test         # simulation and two-instance multiplayer checks
npm run build
```

## Put it on Vercel

1. Import this repository in Vercel. The Next.js preset is enough.
2. Keep **Fluid compute** on (the default for new projects). WebSockets need it.
3. Add **Redis** (Storage → Marketplace → Upstash Redis, or any Redis) so that `REDIS_URL` or `KV_URL` is set.
4. Redeploy.

Voice chat needs a [LiveKit](https://livekit.io) project: set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`, on Vercel in the project
settings and locally in `.env` (never committed). Without them the game runs and shows no voice button. The free plan has 5,000 minutes a
month, counted for everybody who is in voice chat, also while silent. Tickets come from `src/server/voice.ts`.

Without Redis the site works, but two players can land on different server instances and not see each
other, and leaderboard scores are lost when an instance stops.

**Keep the server and Redis in the same place, near the players.** `vercel.json` runs the server in Mumbai
(`bom1`). With Redis on another continent every trip to it takes about a fifth of a second.

Redis use: one command a second for each terrace, a few for every join, and about 18 for every kite cut or caught. When a terrace's
players are spread over more than one server instance, each instance also posts all its news as one message, at most 15 times a
second. A simulated full house (50 people, 5 terraces, 2 instances) used 75 to 100 commands a second. Check your plan's limits.

When Redis stops answering (a fault, or a plan whose commands are used up), each instance flies its terraces from memory after a few seconds
and looks every five seconds whether Redis is back (`guarded` in `src/server/store.ts`). People stay in and can still join, but players on
different instances do not see each other, and points and coins earned in that time are lost. The log says when it starts and ends.

Computer neighbours fill a terrace: six for one person, one less for each person who joins, none from seven people on.

`MAX_ONLINE` (default 50) is how many people can play online together. Everybody after that is told the
game is full and gets in when a place is free. Raise it together with the Vercel and Redis plans. The
games against the computer run in the browser and have no limit.

`npm run dev` uses `server.ts`. Vercel does not: it runs `src/app/api/ws/route.ts`. Plain `next dev`
cannot upgrade WebSockets, so use `npm run dev`.

## Players and names

The server is asked as little as possible (`src/ui/state.ts`: the save is a Zustand store, server answers live in TanStack Query). Opening the game asks nothing. A solo round with points asks once, a round without points never. The shop asks once until an online round has earned coins. The leaderboard is renewed every 30 seconds only while it is open, and Vercel's cache answers most of it. Art and sounds are kept for a day before a phone asks again.

There is no login. Each browser or phone keeps a secret key, and coins, unlocked terraces and places on the leaderboard belong to that key. A name has one owner (`src/server/names.ts`): when it is taken, the player gets it with a number. A name nobody uses for 90 days is free again.

Three different players reporting a name take it away for a year (`Store.report`). “Delete my data” in Settings removes a player from the server (`Store.forget`) and from the browser. What is kept, and for how long, is written on `/privacy` (`src/app/privacy/page.tsx`): change both together.

## Store submissions

Read [the store release review and approval checklist](docs/STORE-RELEASE.md) before submitting Kite Sky to any store.

## Android app

`android/` is a small app that opens the live game full screen, so game changes reach players without a new APK. The solo modes also open without internet once a round has been played.

```
cd android && ANDROID_HOME=~/Library/Android/sdk ./gradlew assembleRelease bundleRelease
```

- The signing key is not in this repository. Its details are read from `~/Documents/kite-sky-release/signing.properties`, or from the file named in `KITE_SKY_SIGNING`.
- `public/.well-known/assetlinks.json` lists the keys the site trusts. Google Play signs with its own key: add that key's SHA-256 there too, or a browser bar shows in the store version.
- For every store update raise `versionCode` in `android/app/build.gradle`.
- With a new domain, change it in `android/app/src/main/res/values/values.xml`.

## Play

Your kite spins by itself. Tap **KHENCH** (Space, W, S or left click) when its nose points the way you
want; tap fast to race, hold for a steady pull. Hold **DHEEL** (D or right click) to let line out. The mouse
wheel moves the line a little. Cross another line and keep yours moving to cut it.

Modes: online terraces, Uttarayan Day (19 terraces), Free Flight, Pench Challenge links and a short tutorial.

Coins and leaderboards are kept by the server and need Redis. Photos on a designed kite stay on the player's own device;
other players see its colours, pattern, sticker and checked text.

## Layout

| Path | Holds |
|---|---|
| `src/game/sim.ts` | The whole game rules. No DOM. Runs in the browser and on the server |
| `src/game/data.ts` | Kites, manjha, terraces |
| `src/game/scene.ts` | three.js world |
| `src/game/wire.ts` | What the server sends 15 times a second, packed small |
| `src/game/env/` | The procedural town, its materials and light, seeded per terrace |
| `src/game/env/heaven.ts` | The computed sky: air, sun, moon, stars and clouds that change shape. Painted a small piece at a time |
| `src/game/env/backdrop.ts` | The still town, drawn once all the way round, with depth. This is what makes 120 fps possible |
| `src/game/kites.ts`, `thread.ts`, `people.ts` | Paper kites, manjha, neighbours |
| `src/game/memes.ts` | Every meme sound: which moment, how often, how loud a joke. Add a file and one line here |
| `src/game/director.ts`, `audio.ts` | Who speaks when, and the sound engine |
| `scripts/memes/` | The script of the voices, and the code that made voices, effects and music |
| `docs/audio-credits.md` | Source and license of every sound |
| `public/models/` | Compressed 3D models baked with video-go |
| `src/game/session.ts` | Solo and online play behind one interface |
| `src/server/` | Online terraces (`hub.ts`) and shared state (`store.ts`) |
| `src/ui/` | Menus and HUD |
| `public/art/` | All pictures, WebP |

## Environment art

Materials and models come from [video-go](https://github.com/kumar-047/video-go). Rebuild them with
`node scripts/bake-environment.mjs`; the recipe is in that file and `scripts/materials.vg`.
