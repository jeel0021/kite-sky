# Audio credits

Every sound file in the game, where it comes from and why we may use it. Checked on 30 December 2026.

No clip from a film, a show, a song or another creator is used. Lines that echo a well-known joke are new performances in new voices.

## Music

| File | What | Source | License |
|---|---|---|---|
| `audio/day.m4a` | Cheeky wedding-band tune, 118 beats a minute | Composed and synthesised for this game: `scripts/memes/music.py` | Our own |
| `audio/night.m4a` | Garba round in six | Composed and synthesised for this game: `scripts/memes/music.py` | Our own |

## Effects (`audio/fx/`)

Made by `scripts/memes/effects.py`. The Freesound pages were opened one by one, and each shows only [Creative Commons 0](https://creativecommons.org/publicdomain/zero/1.0/): free for any use, no credit required. We name the authors anyway. Thank you!

| File | Event | Source | License |
|---|---|---|---|
| `dhol-1` | I cut a kite | [Dhol outside.wav](https://freesound.org/people/makbulchowdhury/sounds/172446/) by makbulchowdhury, cut from the recording, with a low drum made in code | CC0 1.0 |
| `dhol-2` | I cut a kite | [DHOLAK (BASS SKIN)](https://freesound.org/people/curesforbrokenhearts/sounds/536872/) by curesforbrokenhearts, with drums made in code | CC0 1.0 |
| `roll` | Two or more cuts in a row | Made in code: rising dhol roll and brass | Our own |
| `trombone` | My kite is cut | [wah wah sad trombone.wav](https://freesound.org/people/kirbydx/sounds/175409/) by kirbydx, made shorter and faster | CC0 1.0 |
| `shehnai` | My kite is cut | Made in code: a falling shehnai phrase | Our own |
| `cash` | I loot a kite | [cash register chching](https://freesound.org/people/disman/sounds/728224/) by disman, with two plucked notes made in code | CC0 1.0 |
| `seeti` | Somebody takes a kite I cut or lost | Made in code: a whistle | Our own |
| `heart` | Out of a pench with a badly worn line | Made in code: a heartbeat that stops, then a breath | Our own |
| `whoosh` | The wind jumps up | Made in code: a rush of wind | Our own |
| `crickets` | No wind, or nobody touches the line | [cricket chirping (slow)](https://freesound.org/people/_sinny_/sounds/822935/) by _sinny_, cut, two chirps | CC0 1.0 |
| `cooker` | idle, street | [Pressure cooker whistle .m4a](https://freesound.org/people/Jibanshil/sounds/536520/) by Jibanshil, one whistle | CC0 1.0 |
| `clink` | Now and then, from a neighbour's roof | [Glass Clink1.m4a](https://freesound.org/people/RoyalRose/sounds/560298/) by RoyalRose, a tea glass | CC0 1.0 |
| `horn` | Now and then, from a neighbour's roof | [BEEP BEEP.mp3](https://freesound.org/people/Anzbot/sounds/563346/) by Anzbot, a scooter horn | CC0 1.0 |
| `rickshaw` | Now and then, from a neighbour's roof | [Rickshaw traffic noise in Varanasi](https://freesound.org/people/ali.g/sounds/815104/) by ali.g, a horn passing by, Varanasi | CC0 1.0 |
| `fanfare` | A new terrace is unlocked | Made in code: a short brass band | Our own |
| `baraat` | A place in today's top three | [Voice_Crowd_Small_Expression_Applause_Cheer_Stereo](https://freesound.org/people/Nox_Sound/sounds/752709/) by Nox_Sound, our own wedding band, with a small crowd from the recording | CC0 1.0 |
| `legend` | the rare version of a line | Made in code: three horn blasts | Our own |
| `na, ge` | a long pench | Made in code: tabla strokes; the game plays them faster as the line tightens | Our own |

The wind, the reel, the flutter of paper, the rasp of a pench and the distant crowd are made live by `src/game/audio.ts`.

## Voices (`audio/memes/`)

- **Source:** new recordings made for this game with [Indic Parler-TTS](https://huggingface.co/ai4bharat/indic-parler-tts) by AI4Bharat and Hugging Face, by `scripts/memes/voices.py`.
- **License of the tool:** [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0), which allows use in a public and commercial game.
- **Voices:** the model's own published speakers (Rohit, Aman, Divya, Rani, Yash and Neha), moved in pitch. No real person is imitated or cloned.
- **Words:** written for this game: `scripts/memes/lines.tsv`. To replace a line with your own recording, save it under the same file name.

| File | Event | Line |
|---|---|---|
| `cut-1-hi` | I cut a kite | जलवा है हमारा! / Jalwa hai hamara! |
| `cut-1-gu` | I cut a kite | જલવો છે આપણો! |
| `cut-2-hi` | I cut a kite | काई पो छे! / Kai po che! |
| `cut-2-gu` | I cut a kite | કાઈ પો છે! |
| `cut-3-hi` | I cut a kite | लपेट! लपेट! / Lapet! Lapet! |
| `cut-3-gu` | I cut a kite | લપેટ! લપેટ! |
| `cut-4-hi` | I cut a kite | डोर नहीं, तलवार है ये! |
| `cut-4-en` | I cut a kite | Yeh dor nahi, talwar hai! |
| `cut-4-gu` | I cut a kite | આ દોરી નહીં, તલવાર છે! |
| `cut-5-hi` | I cut a kite | गई भैंस, गई पतंग! |
| `cut-5-en` | I cut a kite | Bhains gayi, patang gayi! |
| `cut-5-gu` | I cut a kite | ગઈ ભેંસ, ગઈ પતંગ! |
| `cut-6-hi` | I cut a kite (rare) | छत पे रहना है तो पूछ के उड़ाना! |
| `cut-6-en` | I cut a kite (rare) | Is chhat pe permission leke udaana! |
| `cut-6-gu` | I cut a kite (rare) | આ ધાબે પૂછીને જ ચગાવવાની! |
| `streak-1-hi` | Two or more cuts in a row | अरे भाई, भाई, भाई! / Arre bhai, bhai, bhai! |
| `streak-1-gu` | Two or more cuts in a row | અરે ભાઈ, ભાઈ, ભાઈ! |
| `streak-2-hi` | Two or more cuts in a row | आज पूरा आसमान खाली होगा! |
| `streak-2-en` | Two or more cuts in a row | Aaj poora sky khaali hoga! |
| `streak-2-gu` | Two or more cuts in a row | આજે આખું આકાશ ખાલી! |
| `streak-3-hi` | Two or more cuts in a row | रुको मत! काटते जाओ! / Ruko mat! Kaat-te jao! |
| `streak-3-gu` | Two or more cuts in a row | અટકશો નહીં! કાપતા જાઓ! |
| `streak-4-hi` | Two or more cuts in a row | भैया, आप मशीन हो क्या? / Bhaiya, aap machine ho kya? |
| `streak-4-gu` | Two or more cuts in a row | ભાઈ, તમે મશીન છો કે શું? |
| `lost-1-hi` | My kite is cut | अरे यार! / Arre yaar! |
| `lost-1-gu` | My kite is cut | અરે યાર! |
| `lost-2-hi` | My kite is cut | खतम! टाटा! बाय बाय! / Khatam! Tata! Bye bye! |
| `lost-2-gu` | My kite is cut | ખતમ! ટાટા! બાય બાય! |
| `lost-3-hi` | My kite is cut | और लो सस्ता मांझा! / Aur lo sasta manjha! |
| `lost-3-gu` | My kite is cut | લો, લઈ આવો સસ્તો માંજો! |
| `lost-4-hi` | My kite is cut | पतंग गई, इज़्ज़त भी गई! / Patang gayi, izzat bhi gayi! |
| `lost-4-gu` | My kite is cut | પતંગ ગઈ, આબરૂ પણ ગઈ! |
| `lost-5-hi` | My kite is cut | कोई नहीं, हवा खराब थी! |
| `lost-5-en` | My kite is cut | Koi nahi, network slow tha! |
| `lost-5-gu` | My kite is cut | કંઈ નહીં, પવન ખરાબ હતો! |
| `lost-6-hi` | My kite is cut (rare) | एक मिनट का मौन, पतंग के लिए! |
| `lost-6-en` | My kite is cut (rare) | Patang ke liye, ek minute ka maun! |
| `lost-6-gu` | My kite is cut (rare) | પતંગ માટે, એક મિનિટનું મૌન! |
| `loot-1-hi` | I loot a kite | मुफ़्त का माल! / Muft ka maal! |
| `loot-1-gu` | I loot a kite | મફતનો માલ! |
| `loot-2-hi` | I loot a kite | मिल गई! मेरी है, मेरी! / Mil gayi! Meri hai, meri! |
| `loot-2-gu` | I loot a kite | મળી ગઈ! મારી છે, મારી! |
| `loot-3-hi` | I loot a kite | इसे कहते हैं बचत! |
| `loot-3-en` | I loot a kite | Isko bolte hain saving! |
| `loot-3-gu` | I loot a kite | આને કહેવાય બચત! |
| `loot-4-hi` | I loot a kite | एक के साथ एक फ्री! |
| `loot-4-en` | I loot a kite | Buy one, get one free! |
| `loot-4-gu` | I loot a kite | એક સાથે એક ફ્રી! |
| `loot-5-hi` | I loot a kite (rare) | बेटा, एक मेरे लिए भी लूट ला! / Beta, ek mere liye bhi loot la! |
| `loot-5-gu` | I loot a kite (rare) | બેટા, એક મારા માટે પણ લૂંટી લાવ! |
| `stolen-1-hi` | Somebody takes a kite I cut or lost | चोर! चोर! / Chor! Chor! |
| `stolen-1-gu` | Somebody takes a kite I cut or lost | ચોર! ચોર! |
| `stolen-2-hi` | Somebody takes a kite I cut or lost | ओए! वो मेरी थी! / Oye! Woh meri thi! |
| `stolen-2-gu` | Somebody takes a kite I cut or lost | ઓય! એ મારી હતી! |
| `stolen-3-hi` | Somebody takes a kite I cut or lost | मेहनत मेरी, माल तेरा? / Mehnat meri, maal tera? |
| `stolen-3-gu` | Somebody takes a kite I cut or lost | મહેનત મારી, માલ તારો? |
| `escape-1-hi` | Out of a pench with a badly worn line | बच गया रे बाबा! / Bach gaya re baba! |
| `escape-1-gu` | Out of a pench with a badly worn line | બચી ગયો રે બાપા! |
| `escape-2-hi` | Out of a pench with a badly worn line | जान में जान आई! / Jaan mein jaan aayi! |
| `escape-2-gu` | Out of a pench with a badly worn line | જીવમાં જીવ આવ્યો! |
| `escape-3-hi` | Out of a pench with a badly worn line | बाल बाल बचे! / Baal baal bache! |
| `escape-3-gu` | Out of a pench with a badly worn line | માંડ માંડ બચ્યા! |
| `escape-4-hi` | Out of a pench with a badly worn line | डर गए थे ना? / Darr gaye the na? |
| `escape-4-gu` | Out of a pench with a badly worn line | બી ગયા હતા ને? |
| `gust-1-hi` | The wind jumps up | हवा आ गई! / Hawa aa gayi! |
| `gust-1-gu` | The wind jumps up | પવન આવ્યો! |
| `gust-2-hi` | The wind jumps up | टोपी संभालो! / Topi sambhalo! |
| `gust-2-gu` | The wind jumps up | ટોપી સાચવો! |
| `gust-3-hi` | The wind jumps up | अरे, मेरे पापड़ उड़ गए! / Arre, mere papad ud gaye! |
| `gust-3-gu` | The wind jumps up | અરે, મારા પાપડ ઊડી ગયા! |
| `idle-1-hi` | No wind, or nobody touches the line | सो गया क्या? / So gaya kya? |
| `idle-1-gu` | No wind, or nobody touches the line | સૂઈ ગયો કે શું? |
| `idle-2-hi` | No wind, or nobody touches the line | पंखा चला दूं क्या? / Pankha chala doon kya? |
| `idle-2-gu` | No wind, or nobody touches the line | પંખો ચાલુ કરું? |
| `idle-3-hi` | No wind, or nobody touches the line | पतंग है या पोस्टर? / Patang hai ya poster? |
| `idle-3-gu` | No wind, or nobody touches the line | પતંગ છે કે પોસ્ટર? |
| `idle-4-hi` | No wind, or nobody touches the line | हवा भी छुट्टी पर है! |
| `idle-4-en` | No wind, or nobody touches the line | Hawa bhi leave pe hai! |
| `idle-4-gu` | No wind, or nobody touches the line | પવન પણ રજા પર છે! |
| `unlock-1-hi` | A new terrace is unlocked | अपना टाइम शुरू! / Apna time shuru! |
| `unlock-1-gu` | A new terrace is unlocked | આપણો ટાઈમ શરૂ! |
| `unlock-2-hi` | A new terrace is unlocked | नई छत, नया जलवा! |
| `unlock-2-en` | A new terrace is unlocked | Nayi chhat, naya swag! |
| `unlock-2-gu` | A new terrace is unlocked | નવું ધાબું, નવો જલવો! |
| `unlock-3-hi` | A new terrace is unlocked | सामान बांधो, छत बदलो! / Saamaan baandho, chhat badlo! |
| `unlock-3-gu` | A new terrace is unlocked | સામાન બાંધો, ધાબું બદલો! |
| `top3-1-hi` | A place in today's top three | बैंड बुलाओ! हम टॉप तीन में हैं! |
| `top3-1-en` | A place in today's top three | Band bulao! Top three mein aa gaye! |
| `top3-1-gu` | A place in today's top three | બેન્ડ બોલાવો! ટોપ ત્રણમાં આવી ગયા! |
| `top3-2-hi` | A place in today's top three | पूरे मोहल्ले में जलेबी बांटो! / Poore mohalle mein jalebi baanto! |
| `top3-2-gu` | A place in today's top three | આખી પોળમાં જલેબી વહેંચો! |
| `top3-3-hi` | A place in today's top three | नाम याद रखना! / Naam yaad rakhna! |
| `top3-3-gu` | A place in today's top three | નામ યાદ રાખજો! |
| `street-1-hi` | Now and then, from a neighbour's roof | बेटा, नीचे आ जा! / Beta, neeche aa ja! |
| `street-1-gu` | Now and then, from a neighbour's roof | બેટા, નીચે આવી જા! |
| `street-2-hi` | Now and then, from a neighbour's roof | चाय! गरम चाय! / Chai! Garam chai! |
| `street-2-gu` | Now and then, from a neighbour's roof | ચા! ગરમ ચા! |
| `street-3-hi` | Now and then, from a neighbour's roof | अरे, छत पे चप्पल पहन के मत आना! |
| `street-3-en` | Now and then, from a neighbour's roof | Arre, chappal utaar ke aana! |
| `street-3-gu` | Now and then, from a neighbour's roof | અરે, ચંપલ બહાર કાઢીને આવજો! |
| `street-4-hi` | Now and then, from a neighbour's roof | तिल के लड्डू तैयार हैं! |
| `street-4-en` | Now and then, from a neighbour's roof | Til ke laddoo ready hain! |
| `street-4-gu` | Now and then, from a neighbour's roof | ઊંધિયું તૈયાર છે! |
| `street-5-hi` | Now and then, from a neighbour's roof | पापा, पकड़ो! पकड़ो! / Papa, pakdo! Pakdo! |
| `street-5-gu` | Now and then, from a neighbour's roof | પપ્પા, પકડો! પકડો! |
| `taunt-1-hi` | Soundboard button | आ जा मैदान में! / Aa ja maidaan mein! |
| `taunt-1-gu` | Soundboard button | આવી જા મેદાનમાં! |
| `taunt-2-hi` | Soundboard button | डर गया क्या? / Darr gaya kya? |
| `taunt-2-gu` | Soundboard button | બી ગયો કે શું? |
| `taunt-3-hi` | Soundboard button | बेटा, पहले ढील देना सीखो! / Beta, pehle dheel dena seekho! |
| `taunt-3-gu` | Soundboard button | બેટા, પહેલાં ઢીલ આપતાં શીખ! |
| `taunt-4-hi` | Soundboard button | वाह! क्या बात है! / Waah! Kya baat hai! |
| `taunt-4-gu` | Soundboard button | વાહ! શું વાત છે! |
| `taunt-5-hi` | Soundboard button | सॉरी भाई, गलती से कट गई! / Sorry bhai, galti se kat gayi! |
| `taunt-5-gu` | Soundboard button | સોરી ભાઈ, ભૂલથી કપાઈ ગઈ! |
| `taunt-6-hi` | Soundboard button | चलो, पहले चाय पी लो! / Chalo, pehle chai pee lo! |
| `taunt-6-gu` | Soundboard button | ચાલો, પહેલાં ચા પી લો! |

## Looked at and not used

- **Mixkit:** its effects license allows games, but not sharing the files with source files, and this repository is public.
- **Pixabay:** its license page could not be read automatically, so nothing was taken from it.
- **Apple's built-in voices:** not licensed for publishing.
- **Meta MMS Gujarati voice:** non-commercial license.
