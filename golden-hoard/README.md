# Golden Hoard Pinball 🐉
שולחן פינבול לדפדפן (Canvas 2D, מודולי ES, בלי ספריות ובלי שלב בנייה). המנוע מבוסס על Treasure Island 1.5.0.

**הרצה:** `python3 -m http.server` בתיקייה, ופתיחת `http://localhost:8000`.
**קובץ יחיד:** `python3 tools/build_single.py out.html`

| מה | איפה |
|---|---|
| חוקים, גאומטריה, מספרים (`T`) | `tables/golden-hoard.js` |
| אפיון | `docs/spec-golden-hoard.md` |
| עיבוד התמונה לשולחן | `tools/art/make_art.py` |
| קריינות (Piper) | `tools/make_voice.py` |
| אפקטים של הרגעים הגדולים | `tables/golden-hoard-feel.js` |
| אפקטים של פליפרים, קערות וסלינגשוט | `engine/config.js` (`FEEL`) |

**צירוף ל-Pinball Arcade:** `python3 -I tools/add_to_arcade.py arcade.html game.html out.html 1.5.0`

**בדיקות:** `NODE_PATH=$(npm root -g) node tests/<שם>.cjs` – ‏`shots`, `rules`, `feel`, `jam`, `hud`, `goals`, `bot`, `loop`, `qa`, `ui`.

**קרדיטים:** תמונת השולחן מבעל הפרויקט. קול: Piper ‏en_GB-northern_english_male-medium, מאומן על OpenSLR 83 ‏(CC BY-SA 4.0). גופן בציור: Cinzel ‏(OFL). מוזיקה וצלילים נוצרים בקוד.
