# Pinball – פיינבול אנכי לאייפון (מנוע + שולחנות)

שולחנות **Time Garden** (ברירת המחדל) ו-**Skull Apocalypse** על מנוע פיינבול מודולרי (JavaScript נקי, בלי שלב בנייה ובלי תלויות).
בכל שולחן הגרפיקה של המשטח ומסגרת ה-HUD היא תמונת הרפרנס עצמה, וכל ההתנגשויות ממוקמות בקואורדינטות הפיקסלים שלה.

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
| `tables/time-garden.js` | **שולחן Time Garden**: גן קוסמי, עץ החיים, שעון כיס, כוכבי לכת, מופעי ירח, כנפי פרפר ושתי מסילות תיל מצטלבות. נכסים ב-`tables/time-garden/` |
| `tables/apocalypse-wasteland.js` | **השולחן**: גיאומטריה, חוקים, רמזים (חצים), מופעי אורות ואיור. המנוע לא יודע עליו כלום |
| `tables/index.js` | רישום שולחנות + קטלוג לבורר השולחנות (`?table=<id>`) |

## חוקי Time Garden
- **Time Lock / Cosmic Multiball** – 3 פגיעות בשעון הכיס מדליקות נעילה; כדור למכסה השעון = LOCK. שלישי = 3 כדורים. במולטיבול: השעון = Time Jackpot ‏(1.5M+, כל מסילה +250K).
- **Starlight Combo** – Helix (שמאל) ↔ Bridge (ימין) ברצף תוך 5 שנ׳. כל מסילה מחזירה את הכדור ל-inlane הנגדי.
- **Full Moon** – 6 מופעי ירח (רול-אוברים) = ‏+1X ומדליק **Eclipse Jackpot** בגביש של העץ.
- **Garden Guardians** – 4 פסלים = ‏+1X ומדליק מחדש Kickback + Angel Save.
- **Multiplier** – עד 5X (גם כל 6 מסילות). מוצג בעיגולי המערבולת שבין הפליפרים, מתאפס בכל כדור.
- **Kickback** (outlane שמאלי, דולק בתחילת כל כדור) / **Angel Save** (outlane ימני). נורית + כתובית בצד מראות מתי פעילים; אחרת הכדור נבלע מתחת ל-apron.
- **LAUNCH** – כפתור בפינה הימנית התחתונה, מופיע כשכדור ממתין; החזקה טוענת (מילוי), שחרור משגר.

## חוקי Skull Apocalypse
- **Survival Mode** – ככל שהכדור שורד, המכפיל עולה: ‎1X → 2X (20 שנ׳) → 3X (45) → 5X (80). מתאפס בכל כדור, והבונוס בסוף הכדור מוכפל בו.
- **WARNING Drop Targets** – הפלת 3 המשולשים פותחת את פה הגולגולת. כניסה = **Skull Lock**; שלישי = **Doomsday Multiball**.
- **Biohazard Targets** – 3 מטרות קרינה = **Nuclear Jackpot** ומכין **Nuclear Meltdown Multiball** (3 כדורים) בירייה לגולגולת. במולטיבול: הגולגולת = Skull Jackpot.
- **Scavenger Combo** – Highway ↔ Industrial ברצף (תוך 5 שנ׳).
- **Gears** – גלגלי השיניים מסתובבים מפגיעה וצוברים ניקוד.
- **4 בניינים הרוסים** – מדליקים מחדש את ה-Kickback של הפסל בשמאל.
- **Nudge/Tilt** – החלקה מהירה למעלה. מד הסכנה ב-HUD; מעל 100 = TILT.

## שמירה מקומית
`pb-hi-<table>` שיא, `pb-top-<table>` חמשת השיאים, `pb-cam` מצלמה, `pb-sound` / `pb-music` / `pb-haptics` העדפות, `pb-table` השולחן האחרון.
`pb-tune-<table>` כוונון תחושה, `pb-missions-<table>` משימות, `pb-seen-<table>` הסברים שהוצגו, `pb-hist-<table>` היסטוריית ציונים (50), `pb-save-<table>` משחק שמור, `pb-editor-<table>` טיוטת עורך, `pb-install-x` הסתרת רמז ההתקנה.

## הרצה מקומית
```bash
cd pinball && python3 -m http.server 8765
# http://localhost:8765/?table=time-garden
```

## שולחן חדש
צרו `tables/<id>.js` שמייצא `{ id, name, brand, theme, width, height, view, bounds, physics, plunger, assets, build(b), rules, art, hud, help, rulesSheet }`, ייבאו אותו ב-`tables/index.js` וסמנו `available: true` ב-`CATALOG`.

## v1.1.0 – כלים
- **גרסה**: `engine/version.js` (מוצגת בהגדרות, `<meta name="app-version">`, ושם המטמון ב-`sw.js`). העמוד מסומן `translate="no"` כדי שהתרגום של Chrome לא יקפוץ.
- **סמן בעיה**: Pause → 🐞 → הקישה על השולחן → JSON עם הנקודה, מצב הכדור, ההגדרות ו-5 השניות האחרונות (`engine/recorder.js`, ‏30Hz).
- **כוונון תחושה**: `engine/tuning.js` – מכפילים לכבידה, כוח פליפר, קפיציות, קיקים, עזרת מסילות, מהירות מסילות, Nudge.
- **הסברים**: `explainFor(el)` בשולחן; מוצג פעם אחת לכל אלמנט.
- **אימון / משימות / היסטוריה / שמירה**: `engine/progress.js`; `practice` ו-`missions` מוגדרים בקובץ השולחן.
- **Replay** של הנפילה במסך הבונוס.
- **עורך**: `editor.html` – ציור קירות/באמפרים/סלינגים/חורים/מסילות על התמונה, בדיקה עם כדור אמיתי וייצוא קוד `build(b)`.
- **Offline**: `sw.js` (network-first).
