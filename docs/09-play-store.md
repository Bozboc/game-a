# 09 — Publishing on Google Play

Everything needed to publish Mall Mogul, and the answers to the Play Console forms. Rules change, so
the Console always has the last word; the sources are linked at the bottom.

## 1. Identity of the app

| | |
|---|---|
| **Package name (application ID)** | `com.bozboc.mallmogul` — **permanent**: after the first upload it can never change |
| App name (store title) | Mall Mogul: Idle Mall Tycoon (28 of 30 characters) |
| Version | `versionName 1.0.0`, `versionCode 1` (in `android/app/build.gradle`) |
| Min / target / compile SDK | 24 (Android 7) / 36 / 36 |
| Permissions | none (the manifest has no `uses-permission`; the game is fully offline) |
| Native code | none, so it is 64-bit compatible |
| Format uploaded | Android App Bundle (`release/MallMogul.aab`), signed with the upload key |

The package name lives in `capacitor.config.ts` → `appId`, `android/app/build.gradle` → `applicationId` and
`namespace`, `res/values/strings.xml`, and the folder/`package` of `MainActivity.java`. To change it **before** the
first upload, change all three and rebuild; ask Claude to do it in one go.

## 2. The signing key — back it up

The upload key was created on this PC and lives **outside the repository**:

```
C:\Users\<you>\.mallmogul\mallmogul-upload.jks      the key
C:\Users\<you>\.mallmogul\keystore.properties       its passwords (read by Gradle)
```

- **Copy that whole folder somewhere safe now** (a USB stick, a password manager's file vault). Without it you
  cannot build updates; Google can reset a lost *upload* key, but only through a support request.
- Never commit it. The repo contains no passwords.
- Fingerprint (Play Console shows the same under *App signing → Upload key certificate*):
  - SHA-256 `5F:DA:EF:66:CF:4A:E4:29:43:CA:ED:45:0F:DC:58:BC:3F:D9:C6:0F:60:3C:16:9F:F4:EB:E9:73:33:35:8A:90`
  - SHA-1 `7A:20:35:35:7D:97:C0:53:41:81:E9:01:AD:19:87:2C:0C:00:63:1E`
- Valid until 2056. Use **Play App Signing** (the default): Google keeps the real signing key; this one is only the
  *upload* key.

## 3. Building a release

```powershell
npm run android:release     # → release/MallMogul.aab (upload this) and release/MallMogul-release.apk (test on a phone)
```

For **every new upload** raise `versionCode` by 1 in `android/app/build.gradle` (and change `versionName` for players),
then run the command again.

## 4. What Play requires, and where we stand

| Requirement | Status |
|---|---|
| Target API level: new apps and updates must target Android 16 (API 36) from 31 Aug 2026 | ✅ targets 36 |
| Upload an Android App Bundle, signed | ✅ `MallMogul.aab` |
| Privacy policy URL (required for every app) | ✅ `public/privacy.html`, published with the website at `https://mallmogul.risvan.me/privacy.html` (the subdomain is a CNAME `mallmogul` → the value Vercel shows, set at GoDaddy; deploy the site first) |
| Data safety form | ✅ answers below: no data collected or shared |
| Content rating questionnaire (IARC) | ✅ answers below |
| Ads / purchases | ✅ none; say "No ads" and no in-app purchases |
| Permissions | ✅ none |
| Store graphics | ✅ `store/play/` (icon, feature graphic, 8 phone screenshots) |
| Personal developer accounts created after 13 Nov 2023: a **closed test with at least 12 testers, opted in for 14 continuous days**, before you may apply for production | ⚠️ you must do this (section 7) |

## 5. Store listing text (copy and paste)

**Title** (≤30): `Mall Mogul: Idle Mall Tycoon`

**Short description** (≤80): `Build your own shopping mall. Lease units, open shops and grow your empire.` (75)

**Full description** (≤4000):

```
Build the mall of your dreams, one shop at a time!

Mall Mogul is a relaxed idle management game. You own a three-floor shopping mall with a bustling ground floor, a fashion and fitness level, and a food court with a cinema on top. Every empty unit is a choice:

LEASE IT OUT
A random tenant moves in, pays you an advance deposit and rent every month. Rent depends on the location, so units near the entrance cost the most. Agreements run from 2 to 24 months, and you can end one early (for a fee) or watch a tenant leave.

OR RUN IT YOURSELF
Build your own shop and keep the profits. Choose the menu and prices, hire and train staff, buy upgrades, and watch tables, shelves and machines appear inside your shop as it grows.

22 KINDS OF SHOPS
Cafés, restaurants with different cuisines, ice cream, bakery, clothing, footwear, jewellery, cosmetics, books, pharmacy, optician, mobile accessories, sportswear, salon and spa, home décor, toys, electronics, supermarket, gym, game arcade, cinema and a hotel. Every shop looks different inside.

REAL-FEELING ECONOMY
- Customers rate your shops: price, quality, value and service all matter, and a great rating brings more visitors.
- Ingredient and supply prices move every week. Watch the market, and fix any product that sells at a loss.
- Raise prices too far and shoppers walk away.

NEED MONEY? VISIT THE BANK
Borrow in-game cash for 6, 12 or 24 months to build and upgrade faster. Pay on time to improve your credit, and the bank will lend you more.

PLAYS OFFLINE
No account, no ads, no in-app purchases and no internet needed. Your mall is saved on your phone.

Open your first shop today and become a Mall Mogul!
```

**Release notes (1.0.0)**: `First release. Build, lease and run your own shopping mall.`

**Category:** Games → Simulation. **Tags:** Simulation, Management/Tycoon, Casual, Offline. **Contact email:** yours (shown publicly).

## 6. Console form answers

**App content → Data safety:** "Does your app collect or share any of the required user data types?" → **No**.
The game has no network access, no analytics, no ads and no accounts, so there is nothing to declare, and no data
deletion request needed. (Everything is stored on the device.)

**Privacy policy:** `https://mallmogul.risvan.me/privacy.html`

**Ads:** the app contains no ads. **App access:** all functionality is available without login.

**Target audience and content:** choose **13 and over** (the simplest: choosing "under 13" would add the Families
policy review). The game has no chat, no user content and nothing that links out.

**Content rating (IARC questionnaire)**, category *Game*: violence – no; blood – no; sexual content/nudity – no;
language – no; controlled substances – no (the pharmacy shop sells over-the-counter items like vitamins and pain relief, as
ordinary shop items); gambling – no (no betting, no casino, no real or simulated gambling; the arcade has claw machines
and tokens only as shop products); user-generated content – no; users can interact – no; shares location – no; digital
purchases – no. Expected rating: **everyone / PEGI 3** (the questionnaire decides).

**Financial features declaration:** the game contains a fictional in-game "bank" with virtual loans. It is only a game
mechanic using virtual cash, with no real money, no real lending and no personal finance. Answer that the app has
**no financial features**. If a reviewer asks, that is the explanation. Keep the store text saying "in-game cash".

**Other declarations:** government app – no; health app – no; news app – no; COVID – no; advertising ID – the app does
not use it (answer "No").

## 7. Getting from here to a live app (checklist)

1. **Developer account** — register at <https://play.google.com/console> (one-time fee, identity check). *Only you can do this.*
   Personal accounts need the 12-tester closed test below; an organisation account (needs a D-U-N-S number) does not.
2. **Deploy the website** so `…/privacy.html` is live (`npx vercel deploy --prod` — ask Claude to do it).
3. **Create the app** in the Console: name, default language, *Game*, *Free*, accept the declarations.
4. **Set up the store listing**: paste the text from section 5; upload `store/play/icon-512.png`,
   `store/play/feature-graphic-1024x500.png` and the 8 files in `store/play/screenshots/` (phone screenshots, in order).
5. **App content**: fill in section 6.
6. **Closed testing** (Testing → Closed testing): create a track, upload `release/MallMogul.aab`, add at least **12 testers**
   (their Google account emails) and send them the opt-in link; they must stay opted in for **14 days in a row**.
   Install the app yourself first from the Console's test link — `release/MallMogul-release.apk` is the same build for a
   quick check on your phone.
7. After 14 days: *Dashboard → Apply for production access*, answer the questions (what you tested, feedback you used),
   then create the production release (the same or a newer `.aab`) and submit it for review (usually a few days).
8. After launch: raise `versionCode`, build, upload to Production → release notes → review.

## 8. Assets in `store/play/`

| File | Size | Used for |
|---|---|---|
| `icon-512.png` | 512×512 PNG | Store icon |
| `feature-graphic-1024x500.png` | 1024×500 PNG | Feature graphic (banner at the top of the listing) |
| `screenshots/01…08-*.jpg` | 1080×1920 (9:16) JPEG | Phone screenshots: overview, shop menu, build-or-lease, upgrades, food court, bank, lease, supply |

Regenerate the icon and banner with `python tools/gen_play_assets.py`. Screenshots are taken from the running game
(dev server at 480×853, 2× pixel ratio, from a mall seeded with shops, scaled up to 1080×1920 because Play wants at least 1080 px to promote them).

## Sources

- Target API level: <https://support.google.com/googleplay/android-developer/answer/11926878> and <https://developer.android.com/google/play/requirements/target-sdk>
- Closed-testing rule for new personal accounts: <https://support.google.com/googleplay/android-developer/answer/14151465>
- Store listing graphics: <https://support.google.com/googleplay/android-developer/answer/9866151>
- Icon design specs: <https://developer.android.com/google-play/resources/icon-design-specifications>
