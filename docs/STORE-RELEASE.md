# Kite Sky store release review

**Default status — NOT ASSESSED. No submission authorized.** This is a project procedure. It records the owner's decision and the evidence behind it. Only a store can decide whether to accept a release.

## Stop before submission

1. Before a first release, update, resubmission, test-track submission, promotion or rollout, identify the store, countries, track, app ID, build number, source revision, deployed website revision, origin and backend configuration. Record whether approval will trigger automatic publication.
2. Read the current official policies linked below and the actual console notices for this account. Check additional regional and program rules. Record the URL, section and date for each applicable rule. Store rules can change. Treat technical guidance separately from store policy.
3. Create a fresh report using the template below for each store and candidate. Mark every applicable check PASS, FAIL or UNKNOWN. Use N/A only with a reason. Give a specific file and line, test result, release artifact or console observation for every PASS. An untested feature, missing evidence or inaccessible policy is UNKNOWN. Never infer compliance from an earlier approval, a README, a small package or the absence of ads.
4. If any applicable item is FAIL or UNKNOWN, **stop**. Tell the owner what is missing, what to fix and how to verify it. Do not submit. Correcting a form by guessing is prohibited.
5. When all applicable checks pass, present the report and explicitly state the scope of the compliance finding. Ask the owner to approve the exact store, build, web revision, track, countries and action. Wait for an explicit reply. Preparing assets, saving a draft or approving another store does not authorize submission. Obtain separate approval for a later manual rollout. Never accept legal terms on the owner's behalf without express authorization.
6. Recheck for changes immediately before the approved action. A changed build, deployed game, data flow, store form, target audience, distribution scope or policy requires renewed review of affected items and fresh approval. After submission, report the actual console status and reference. Never report publication based on submission alone.

Review material web or server updates even when the Android package stays unchanged. Do not use web deployment to bypass review. Follow the destination's requirements for resubmitting changed functionality.

## Evidence to collect for every store

| Check | Evidence needed |
| --- | --- |
| Identity and rights | Verify developer identity, domain control, signing continuity and rights to the name, art, audio, fonts, code and third-party content. Check public/art/CREDITS.md and docs/audio-credits.md against actual licenses. |
| Privacy and identifiers | Trace the release client, browser storage, network traffic, SDKs, WebSocket messages, server logs, hosting, Redis and backups. For each data type record off-device transmission, purpose, recipient, retention, deletion, security, required/optional status and applicable sharing exceptions. Never include raw player keys or secrets in evidence. |
| Kite Sky player data | Check src/server/names.ts, src/server/store.ts and src/server/hub.ts against the deployed server. Determine what identifies a returning player and how names, leaderboard scores, coins and unlocks are linked. Name reuse after 90 days does not establish deletion of other data. Check whether automatic profiles count as accounts under each store's rules. |
| Public disclosures | Verify a working public privacy URL and in-game access, support contact and deletion pathway where required. Match the live policy, store disclosures and observed behavior. Check advertising, analytics, crash logging, tracking consent and permissions even when first-party code has no ads. |
| Social features and age | Inventory user-visible names, scores, shared challenges, chat and reactions. Determine which constitute user-generated content. Check applicable terms, filtering, reporting, blocking, moderation response, support and child safety requirements. Verify target audience separately from content rating. |
| Monetization | Determine whether coins are earned, sold, transferable, redeemable or randomized. Inspect web checkout, links, rewards, paid digital items and ads. Apply the store's billing, regional exceptions, age and contest rules as relevant. |
| Reliability | On an authorized test device exercise first launch, tutorial, controls, orientation, interruption and resume, slow or lost connection, reconnect, updates and cache recovery. Verify supported devices, safe failure and review access. Record exact build, device, OS and results. Do not run live tests without authorization. |
| Online play | Verify WebSocket routing, cross-instance play, persistence and graceful server-full behavior. Check actual MAX_ONLINE and per-terrace limits. The README describes a default of 50 concurrent online users. Confirm current limits before making claims. Avoid production load tests without approval. |
| Store listing | Match title, description, screenshots, languages, modes, device support and age answers to the actual release. Test a cold offline launch separately from cached solo play after an online round. Explain which features require internet. Distinguish download size from web assets and installed storage. Provide reproducible reviewer instructions. |

## Google Play — Android PWA / Trusted Web Activity

- [Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/18977446?hl=en) — check user data, permissions, user-generated content, payments, intellectual property, deceptive behavior and applicable developer verification requirements.
- [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) and [SDK requirements](https://support.google.com/googleplay/android-developer/answer/13323374?hl=en) — compare all relevant distributed versions with the declaration. Assess the controlled web game and its backend as well as native dependencies. No login does not prove no collection.
- [Functionality and user experience](https://support.google.com/googleplay/android-developer/answer/9898783?hl=en), [target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) and [Families policies](https://support.google.com/googleplay/android-developer/answer/9893335?hl=en) — check current deadlines, content rating, age targeting, app access and any account-specific testing or production access conditions.
- [Chrome TWA setup](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start) and [Google Play PWA guide](https://developers.google.com/codelabs/pwa-in-play) — verify the signed release AAB, increasing version code, package com.multicodegenius.kitesky and launch origin against the actual manifest and android/app/src/main/res/values/values.xml. Verify the live HTTPS /.well-known/assetlinks.json for each trusted origin returns valid JSON without redirects and includes the Play app-signing certificate SHA-256. The upload certificate alone may differ. Check browser fallback and fullscreen behavior on a Play-installed build before production. If first-time signing setup needs a draft upload or test release, explain that dependency and request scoped permission separately. Never access the keystore or signing.properties for this comparison.

## Apple App Store — separate iOS candidate

- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) — review sections 1.2 and 1.3 for social and child safety, 2.1 and 2.3 for completeness and metadata, 2.5 for software requirements, 3.1 for purchases, 4.2 for minimum functionality, 4.7 if hosted software rules apply, and 5.1 and 5.2 for privacy and rights.
- [App privacy details](https://developer.apple.com/app-store/app-privacy-details/) and [submission requirements](https://developer.apple.com/news/upcoming-requirements/) — check current SDK, signing, privacy manifests, required-reason APIs, tracking permission where applicable, age rating, review notes and device testing. Assess whether the iOS experience provides adequate value beyond a repackaged website. An Android TWA bundle cannot establish iOS readiness.

## Other destinations

Start with [Microsoft Store policies](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies) or [Samsung Galaxy Store self-check](https://developer.samsung.com/galaxy-store/self-check-list-galaxy.html) where applicable. For every destination, including Indus, Amazon, Huawei, OPPO, vivo and Xiaomi, find the current official distribution agreement, review rules and technical requirements for the exact region and device. Add those links and checks to the report before deciding. Verify web-wrapper eligibility, package type, signing certificate, browser availability, service dependencies, billing, disclosures and review process independently. Never transfer a PASS between stores.

## Report to show the owner before requesting approval

Copy this section into the release notes for the review or provide it in chat. Keep secrets and private user data out.

- Store, account, package, version/build, artifact identifier, commit, web deployment and origin —
- Track, countries, proposed action, automatic publishing and rollout scope —
- Date checked, store policy URLs and relevant sections —
- For each checklist row and store-specific requirement — status | evidence | gaps | remedy and retest
- Tests performed, device and browser versions, outstanding warnings and untested areas —
- Decision — BLOCKED / READY FOR OWNER REVIEW
- Owner authorization — PENDING until explicit approval of this exact action
- After action — submission reference, time and actual status

When ready, ask “I checked the named release against the listed policies and found no unresolved applicable checks. Do you authorize submitting this exact build and web revision to the specified store, track and countries, with the publication behavior described above?”
