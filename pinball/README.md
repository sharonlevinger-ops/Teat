# Skull Apocalypse – פיינבול אנכי לאייפון

שולחן **Post-Apocalyptic Wasteland / Skull Apocalypse** על מנוע פיינבול מודולרי (JavaScript נקי, בלי שלב בנייה ובלי תלויות).

## מבנה
| קובץ | תפקיד |
|---|---|
| `engine/physics.js` | מנוע פיזיקה כללי: כדור, קירות, עיגולים, פליפרים מסתובבים, חיישנים, תת-צעדים (720Hz), התנגשות כדור-כדור |
| `engine/builder.js` | הופך הגדרות גיאומטריה של שולחן לאובייקטים פיזיקליים (bumper, sling, drop, target, spinner, ramp, hole, rollover) |
| `engine/game.js` | לוגיקת משחק כללית: קפיץ, ניקוז, Ball Save, Nudge/Tilt, רמפות, חורים, מולטיבול, בונוס, הודעות |
| `engine/renderer.js` | ציור Canvas + 3 מצלמות: 2D, ‏3D (פרספקטיבה), ZOOM (מעקב כדור) |
| `engine/input.js` | מגע (חצי שמאל/ימין), החלקה למעלה = Nudge, מקלדת, ניעור טלפון (אופציונלי) |
| `engine/dmd.js` | לוח תוצאות LED בסגנון Dot-Matrix |
| `engine/audio.js` | אפקטים קוליים מסונתזים (WebAudio, בלי קבצים) |
| `tables/apocalypse-wasteland.js` | **השולחן**: גיאומטריה, חוקים ואיור – המנוע לא יודע עליו כלום |
| `tables/index.js` | רישום שולחנות (`?table=<id>`) |

## חוקי השולחן
- **Survival Mode** – ככל שהכדור שורד, המכפיל עולה: ‎1X → 2X (20 שנ׳) → 3X (45) → 5X (80). מתאפס בכל כדור.
- **WARNING Drop Targets** – הפלת 3 המשולשים פותחת את פה הגולגולת. כניסה = **Skull Lock**; שלישי = **Doomsday Multiball**.
- **Biohazard Targets** – 3 מטרות קרינה = **Nuclear Jackpot** ומכין **Nuclear Meltdown Multiball** (3 כדורים) בירייה לגולגולת. במולטיבול: הגולגולת = Skull Jackpot.
- **Scavenger Combo** – Highway ↔ Industrial ברצף (תוך 5 שנ׳).
- **Gears** – גלגלי השיניים מסתובבים מפגיעה וצוברים ניקוד.
- **4 בניינים הרוסים** – מדליקים מחדש את ה-Kickback של הפסל בשמאל.
- **Nudge/Tilt** – החלקה מהירה למעלה. מד הסכנה ב-HUD; מעל 100 = TILT.

## הרצה מקומית
```bash
cd pinball && python3 -m http.server 8765
```

## שולחן חדש
צרו `tables/<id>.js` שמייצא `{ id, width, height, physics, plunger, build(b), rules, art, hud }` ורשמו אותו ב-`tables/index.js`.
