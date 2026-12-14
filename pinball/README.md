# Skull Apocalypse – פיינבול אנכי לאייפון

שולחן **Post-Apocalyptic Wasteland / Skull Apocalypse** על מנוע פיינבול מודולרי (JavaScript נקי, בלי שלב בנייה ובלי תלויות).
הגרפיקה של המשטח ומסגרת ה-HUD היא תמונת הרפרנס עצמה, וכל ההתנגשויות ממוקמות בקואורדינטות הפיקסלים שלה.

## מבנה
| קובץ | תפקיד |
|---|---|
| `engine/physics.js` | מנוע פיזיקה כללי: כדור, קירות, עיגולים, פליפרים מסתובבים, חיישנים, תת-צעדים (720Hz), התנגשות כדור-כדור, חיכוך Coulomb, Aim Control ותפיסה רכה בפליפר |
| `engine/builder.js` | הופך הגדרות גיאומטריה של שולחן לאובייקטים פיזיקליים (bumper, sling, drop, target, spinner, ramp, hole, rollover) ורושם צורות סגורות לשומר ה-QA |
| `engine/game.js` | לוגיקת משחק כללית: קפיץ, ניקוז, Ball Save, Nudge/Tilt, רמפות, חורים, מולטיבול (כולל כדורים ממתינים), בונוס × מכפיל, טקסטים צפים, Hit-Stop, Lightshow, רטט, שיאים |
| `engine/renderer.js` | ציור Canvas + 3 מצלמות: 2D (שולחן מלא), ‏3D (פרספקטיבה), DYN (פאן וזום דינמיים), שובל כדור, טקסטים צפים, רעידה חלקה |
| `engine/artkit.js` | כלי ציור משותפים לשולחנות: זוהר מוכן מראש (מהיר ב-Safari), חצים, נוריות צד |
| `engine/input.js` | מגע (חצי שמאל/ימין), החלקה למעלה = Nudge, מקלדת, ניעור טלפון (אופציונלי) |
| `engine/haptics.js` | רטט: `navigator.vibrate`, ובאייפון (iOS 18+) רטט מערכת דרך מתג נסתר |
| `engine/dmd.js` | לוח תוצאות LED בסגנון Dot-Matrix (מסכה מוכנה מראש, כמה drawImage לעדכון) |
| `engine/audio.js` | אפקטים קוליים, צליל גלגול ומסילה, ומוזיקת רקע מסונתזת (WebAudio, בלי קבצים) עם השתקה נפרדת |
| `tables/apocalypse-wasteland.js` | **השולחן**: גיאומטריה, חוקים, רמזים (חצים), מופעי אורות ואיור. המנוע לא יודע עליו כלום |
| `tables/index.js` | רישום שולחנות + קטלוג לבורר השולחנות (`?table=<id>`) |

## חוקי השולחן
- **Survival Mode** – ככל שהכדור שורד, המכפיל עולה: ‎1X → 2X (20 שנ׳) → 3X (45) → 5X (80). מתאפס בכל כדור, והבונוס בסוף הכדור מוכפל בו.
- **WARNING Drop Targets** – הפלת 3 המשולשים פותחת את פה הגולגולת. כניסה = **Skull Lock**; שלישי = **Doomsday Multiball**.
- **Biohazard Targets** – 3 מטרות קרינה = **Nuclear Jackpot** ומכין **Nuclear Meltdown Multiball** (3 כדורים) בירייה לגולגולת. במולטיבול: הגולגולת = Skull Jackpot.
- **Scavenger Combo** – Highway ↔ Industrial ברצף (תוך 5 שנ׳).
- **Gears** – גלגלי השיניים מסתובבים מפגיעה וצוברים ניקוד.
- **4 בניינים הרוסים** – מדליקים מחדש את ה-Kickback של הפסל בשמאל.
- **Nudge/Tilt** – החלקה מהירה למעלה. מד הסכנה ב-HUD; מעל 100 = TILT.

## שמירה מקומית
`pb-hi-<table>` שיא, `pb-top-<table>` חמשת השיאים, `pb-cam` מצלמה, `pb-sound` / `pb-music` / `pb-haptics` העדפות, `pb-table` השולחן האחרון.

## הרצה מקומית
```bash
cd pinball && python3 -m http.server 8765
```

## שולחן חדש
צרו `tables/<id>.js` שמייצא `{ id, width, height, bounds, physics, plunger, build(b), rules, art, hud, rulesSheet }`, ייבאו אותו ב-`tables/index.js` וסמנו `available: true` ב-`CATALOG`.
