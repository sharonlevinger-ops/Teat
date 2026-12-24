# Treasure Island – פינבול פיראטים אנכי לאייפון

שולחן **Treasure Island** על המנוע של Neon Skyline (JavaScript נקי, בלי שלב בנייה ובלי תלויות).
הגרפיקה היא תמונת הרפרנס עצמה (`tools/art/reference.png`), מיושרת למלבן 720×1220, וכל ההתנגשויות ממוקמות בקואורדינטות שלה.

## חוקים
- **Loot**: סירים, מטרות, מעברים והרמפה השמאלית ממלאים קופה (תקרה 1,000,000). רמפת הגולגולת הימנית מפקידה: x1, מ-250K ‏x2, מ-500K ‏x3. אובדן הכדור האחרון = הקופה טובעת.
- **אוצר קבור**: בסוף משחק חצי מהקופה שטבעה (20K עד 500K) נשמר מתחת לאחד מ-8 אורות המפה (`pb-buried-treasure-island`), ומשולם במשחק הבא כשמדליקים אותו.
- **Skull War**: רמפות לסירוגין תוך 9 שניות. x5 = Skull Fury.
- **Broadside Multiball**: 3 נעילות בגולגולת השמאלית. ג׳קפוט שם, ו-5 מטרות הספינה = Super Jackpot.
- **מפת האוצר**: 8 משימות = 2,000,000, ופותחת את אי המטמון.
- **אי המטמון**: 45 שניות, X אחד בכל פעם, 4 חפירות ואוצר גדול. המפרט: `docs/spec-treasure-island-mode.md`, המספרים: `T.hunt`.
- **תותחים**: Kickback בשני ה-outlanes. 6 המטבעות בצדדים טוענים אותם ונותנים +1X.
- **Skill Shot**: הכדור יוצא מהמערה באחת משלוש יציאות. מזיזים אליה את האור האדום עם הפליפרים.

כל המספרים נמצאים באובייקט `T` בראש `tables/treasure-island.js` (‏NS = ערך מ-Neon Skyline).

## מה השתנה במנוע לעומת Neon Skyline
- `game.js`: ‏hook חדש `rules.ballOver(g, last)` לפני הבונוס.
- `renderer.js`: ‏`ramp.tunnel` ו-`hole.hidden` – הכדור נעלם מאחורי התפאורה.
- `audio.js`: מוזיקת רקע חדשה (שאנטי מקורי ב-6/8).

## גרסה 1.1.0
- הסירים, הספינות והמטרות עלו למעלה (`tools/art/raise_ship.py`), והשטח מעל הפליפרים פתוח יותר.
- בעיטה חלשה יותר: סירים 1000 (היה 1250), קלעים 420 (היה 720). זריקה מסיר שמכוונת בדיוק בין הפליפרים מוסטת לפליפר הקרוב (`potSteer`).

## גרסה 1.1.1
- החור השחור שמתחת לפליפרים הוסר מהציור (`remove_hole` ב-`make_art.py`). כדור שעובר בין הפליפרים עדיין אבוד.

## גרסה 1.1.2
- המעבר הימני: כניסה רחבה יותר ועזרת כיוון משלו. במנוע, כדור נמשך רק לכניסה שהוא מכוון אליה הכי טוב.
- הכדור שיוצא מהמעבר בצד שמאל יורד אל הפליפר השמאלי ולא לרווח (`exitDir`).
- המפריד השמאלי זז 6 יחידות החוצה, והמסלולים החיצוניים מאוזנים.
- איזון אחרי פתיחת המעבר: סירים 1100, קלעים 600.
- הטקסט DEPOSIT ירד מתחת לנורות המפה.

## גרסה 1.2.0
- אי המטמון. במנוע: `hud.idle(g)` מציג שעון במקום הניקוד, וצלילים `dig`, `tick`, `huntEnd`.

## כלים ובדיקות
- `NODE_PATH=$(npm root -g) node tests/hunt.cjs` – כל חוקי אי המטמון.
- `NODE_PATH=$(npm root -g) node tests/shots.cjs` – רוחב כל ירייה: מאות יריות מכל פליפר.
- `python3 tools/art/make_art.py` – בונה את המשטח, הפליפרים, מסגרת ה-HUD והאייקונים מהתמונה.
- `python3 tools/make_voice.py <voice.onnx>` – הקריינות. הקול: Piper `en_GB-northern_english_male-medium`, מבוסס על OpenSLR 83 (CC BY-SA 4.0).
- `python3 tools/build_single.py OUT.html` – קובץ HTML אחד, לפרסום ב-Claude.
- `NODE_PATH=$(npm root -g) node tests/flow.cjs` – זרימת משחק מלאה בדפדפן.
- `NODE_PATH=$(npm root -g) node tests/island.cjs 16` – מפת יריות ומשחקי בוט. `PATCH='{"len":99}'` מנסה ערכים בלי לערוך את השולחן.

## שמירה מקומית
`pb-hi-<table>` שיא, `pb-top-<table>` חמשת השיאים, `pb-cam` מצלמה, `pb-sound` / `pb-music` / `pb-haptics` העדפות, `pb-table` השולחן האחרון.
`pb-tune-<table>` כוונון תחושה, `pb-missions-<table>` משימות, `pb-seen-<table>` הסברים שהוצגו, `pb-hist-<table>` היסטוריית ציונים (50), `pb-save-<table>` משחק שמור, `pb-editor-<table>` טיוטת עורך, `pb-install-x` הסתרת רמז ההתקנה.
`pb-mlevel-<table>` רמת משימות, `pb-daily-<table>` אתגר היום, `pb-streak` רצף ימים, `pb-creator` מצב יוצר, `pb-name` שם לאתגרים, `pb-custom-list` + `pb-custom-<id>` שולחנות מהעורך.

## הרצה מקומית
```bash
cd treasure-island && python3 -m http.server 8765
```
