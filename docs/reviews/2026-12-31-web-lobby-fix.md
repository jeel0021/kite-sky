# Release review: lobby fix and kite flight (web update)

**Decision: BLOCKED.** No check failed. The items marked UNKNOWN need a real device, the preview deployment or the consoles.
**Owner authorization: PENDING.** The branch is pushed for a preview only; production is unchanged.

| | |
|---|---|
| Release | Web and server update. The Android package does not change |
| Commit | `2ebbfbd` on `fix/lobby-crash-and-kite-flight`, with `main` at `ff01e48` merged in |
| Origin | https://kite-sky-lime.vercel.app, which the Android app `com.multicodegenius.kitesky` also opens (source: version 1.2, code 3) |
| Deployed revision now | UNKNOWN: needs the Vercel dashboard |
| Action | Merge to `main` and deploy to production. Whether a push to `main` deploys by itself is UNKNOWN; assume it does |
| Reach | Everybody at once, web and Android, all countries. There is no staged rollout in this repository |
| Checked | 31 December 2026 |

## What changes for players

- The loading screen no longer closes over a running game when somebody joins with a new kite.
- Kites have weight and hang from a bridle. A full turn takes about 1.8 s, 3.1 s on dheel.
- A kite low over the roofs climbs back in 3 to 7 s (was 12 to 27), pulls move it further, and the view follows it a little later.
- The line has real slack: loose on dheel, taken in by a pull. Lines hook on only when they are close in the air (from `main`).
- A worn line now shows on the line. The paper no longer looks torn when only the line has worn.
- About one kite in three after the first is crooked: it goes round to one side and wobbles. A good one can also go crooked in the air: 16% of two-minute flights, 42% after three cuts (simulated).
- "Fix kite" brings a crooked kite down, repairs it and sends it up again. Checked in the browser offline, and through the online server by script.
- The kinna can break after long, very hard pulling, with a warning first. The kite is lost and nobody gets points for the break.
- A caught kite runs down the line to the hand that caught it.
- When Redis does not answer, terraces go on from memory. Points and coins earned meanwhile are lost.
- Voice chat on online terraces, carried by LiveKit: off by default, hold to talk, after a notice. **New: microphone permission, a voice SDK (`livekit-client`), and audio leaving the device.** No payment or picture is added. Nineteen game texts are new, in English, Hindi and Gujarati; the Hindi and Gujarati were not checked by a native speaker.

## Checks

| Check | Status | Evidence | Gap and how to close it |
|---|---|---|---|
| Identity and rights | PASS for this change; UNKNOWN overall | No file under `public/` changed. Sources are listed in `public/art/CREDITS.md` and `docs/audio-credits.md` | Developer identity and the name were not verified. Owner confirms in Play Console |
| Privacy and identifiers | UNKNOWN | New network fields are flight numbers only (`src/game/wire.ts`: turn, u, v, slack, quirk, strain). Outage memory is dropped on recovery (`guarded` in `src/server/store.ts`, tested) | Vercel log and Redis backup retention not seen. If an instance stays in an outage, a name can stay in memory longer than the minute stated on /privacy |
| Player data | PASS in code | Names, scores and coins still use Redis only when it answers. "Delete my data" fails visibly during an outage and does not pretend to succeed | Deployed revision not compared |
| Public disclosures | UNKNOWN: the Data safety form must now declare voice audio. /privacy describes voice in this commit | /privacy answers 200 and describes deletion and contact. No analytics or ad SDK in `package.json` or `android/app/build.gradle` | Compare the Data safety form with /privacy in Play Console |
| Social features | UNKNOWN: live voice between strangers is new. Hide stops a voice, three reports end voice for a year, nobody monitors it live. Check the user-generated content policy and content rating | Rules must be accepted before online play (`src/ui/App.tsx:177`). Hide and report in play (`src/ui/Game.tsx:320`). Kite text is switched off after reports. Unchanged here | Google asks for reporting of content and users: confirm that reporting a name is accepted as covering kite text. Who answers reports is not documented |
| Age | UNKNOWN | The voice notice asks players under 18 to ask a parent; there is no age check | Target audience and content rating are only visible in Play Console |
| Monetization | PASS | Coins are earned only; no checkout in the code | — |
| Reliability | UNKNOWN | Production build in desktop Chrome: ten players online for 38 s, no return to the loading screen, worst frame 17.7 ms. Viewed at desktop and phone-landscape size | Real Android phone and iPhone, portrait, interruption and resume, Android app: all untested |
| Online play | PASS locally; UNKNOWN in production | Voice: two browsers with fake microphones through the real LiveKit project; sound arrives only while the button is held, and none from a hidden player. Two-instance tests pass with memory and Redis, including 24 people joining at once, full terraces, reconnect and takeover. Redis killed and restarted in the middle of a game | Preview deployment with several real phones. Check Redis command use against the plan |
| Store listing | UNKNOWN | — | Compare with Play Console |
| Android target | PASS in source | `targetSdk 36`; Google requires 36 for updates since 31 August 2026 | The build in the store was not inspected |
| App link | PASS for the file; UNKNOWN for the key | Live assetlinks.json answers 200, no redirect, same as the repository | It lists one certificate. Check that it is the Play app-signing key |

## Tests on this commit

`tsc`, simulation, memes, online (memory), online (Redis), outage, a real Redis stopped and restarted, and `next build`: all pass. The browser check was made at 1400x806 (online and offline) and 844x390 (offline only).

## Deploying

- Rooms use new keys (`v6-`), so during the deployment players on the old and new servers do not meet. Rounds under way on the old server end when it stops.
- Browsers with the old game can still read the new server's messages. They keep the loading screen bug until the page is reloaded, and may show a broken kinna as a caught kite.
- Way back: redeploy `ff01e48`. No stored data changes format, so nothing has to be converted.

## Policies read

[Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/18977446?hl=en) (effective 9 December 2026; read in part, the rest summarised or not read),
[Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) (read in part),
[Functionality](https://support.google.com/googleplay/android-developer/answer/9898783?hl=en),
[Target API](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en),
[Families](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en),
[User-generated content](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en),
[Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en).
The pages read do not say whether a web update inside an app needs resubmission, or whether a secret key without login is an account.
SDK requirements, the TWA guides, other stores and Apple were not reviewed: nothing is submitted to them here.

## To unblock

0. Voice: LiveKit keys in Vercel, LiveKit's data terms and retention, the Data safety form, content rating and child-safety rules, and a test on real phones and in the Android app (microphone permission).
1. Push the branch and open its Vercel preview.
2. On a real Android phone and an iPhone: join one terrace with three or more people using different kites, play five minutes, lock and unlock the phone, lose and regain the connection, turn to portrait.
3. In Play Console: Data safety, target audience, content rating, listing, app-signing certificate, notices.
4. In Vercel and Redis: deployed revision, automatic deployment, log retention, command limit.
5. Owner approves the exact commit for production.
