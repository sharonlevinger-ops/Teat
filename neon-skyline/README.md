# Pinball – פיינבול אנכי לאייפון (מנוע + שולחנות)

שולחן **Neon Skyline** (עיר סייבר-ניאון בלילה) על מנוע פיינבול מודולרי (JavaScript נקי, בלי שלב בנייה ובלי תלויות).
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
| `tables/neon-skyline.js` | **שולחן Neon Skyline**: שלושה באמפרים, מסלולי N-E-O, מטרות HACK, Data Vault עם נעילות, רמפות Skyway ו-Hyperloop, מכונית מעופפת, שלטי ניאון וגלגל City Grid. נכסים ב-`tables/neon-skyline/` |
| `tables/index.js` | רישום שולחנות + קטלוג לבורר השולחנות (`?table=<id>`) |

## חוקי Neon Skyline
- **Skill Shot**: בשיגור מופיע סמן טורקיז על המסלול שהכדור ינחת בו; מזיזים את האור הוורוד אליו עם הפליפרים לפני הנחיתה = 500,000. מחוץ ל-Skill Shot הפליפרים מסובבים את המסלולים הדולקים.
- **N-E-O**: שלושת המסלולים העליונים = +1X למכפיל (עד 5X).
- **HACK / Data Vault**: מטרה שנפלה מוצגת כשקע כהה, והקיר שמאחוריהן מחזיר כדור לכיוון הפליפרים. 4 המטרות הצהובות מדליקות נעילה בכיס Data Vault (גם רמפת Hyperloop או 2 פגיעות בכיס). 3 נעילות = **BLACKOUT MULTIBALL** (3 כדורים, ג׳קפוט בכיס). HACK במולטיבול = Super Jackpot.
- **NEON COMBO (סולם)**: Skyway ↔ Hyperloop, כל אחת תוך 9 שניות מהקודמת (טבעת ורודה מראה את הזמן). כל מדרגה שווה יותר, מ-x5 = NEON RUSH (+1,000,000).
- **Reactor Spin**: כל רמפה (Skyway / Hyperloop) מדליקה את מרכז הגלגל (SPIN). כדור שעובר עליו מסובב את הגלגל לפרס: 250K, 500K, 1M, נעילה, Kickback + Reboot, מכפיל, אזור בעיר או Barrier.
- **Hover Car / CHASE**: הכדור עובר מתחת למכונית (היא לא חוסמת אותו). 3 מעברים מתחילים מרדף: המכונית עוברת דרך 3 יריות בסדר אקראי, 10 שניות לכל אחת, וכל פגיעה מוסיפה לקופה. 3/3 = CAR CAUGHT (קופה ×2), Data Vault = CASH OUT, איחור = הקופה אבודה. כל מעבר 15,000, ובבונוס סוף הכדור 5,000 למעבר.
- **Overdrive / Takeover**: אם האזור השמיני נדלק בזמן מולטיבול, Overdrive מתחיל אחרי שהמולטיבול נגמר. Takeover שלא הספיק להתחיל מתחיל בכדור הבא.
- **TILT**: אין נקודות וגם אין התקדמות (שלטים, אזורים, מכונית, נעילות) עד הכדור הבא.
- **NEON BARRIER**: 6 שלטים או CAR CAUGHT מדליקים עמוד ניאון בין הפליפרים שמציל כדור אחד שנופל באמצע.
- **Neon Signs**: 6 השלטים בצדדים = +1X ומדליק Kickback ו-Reboot.
- **City Grid**: 8 אזורים על הגלגל במרכז; כולם = **MEGACITY OVERDRIVE** (4 כדורים).
- **SKYLINE TAKEOVER** (שלב הסיום): Blackout וגם Overdrive באותו משחק = 45 שניות שבהן כל היריות דולקות, כל יריה שווה מיליון יותר מהקודמת.
- **סוף המשחק**: כרטיס "כל כך קרוב…" מראה את שתי המטרות שהיית הכי קרוב אליהן.
- קומבו מיוחדים: CHAIN REACTION, VAULT RUSH, NIGHT RIDE.

## שמירה מקומית
`pb-hi-<table>` שיא, `pb-top-<table>` חמשת השיאים, `pb-cam` מצלמה, `pb-sound` / `pb-music` / `pb-haptics` העדפות, `pb-table` השולחן האחרון.
`pb-tune-<table>` כוונון תחושה, `pb-missions-<table>` משימות, `pb-seen-<table>` הסברים שהוצגו, `pb-hist-<table>` היסטוריית ציונים (50), `pb-save-<table>` משחק שמור, `pb-editor-<table>` טיוטת עורך, `pb-install-x` הסתרת רמז ההתקנה.
`pb-mlevel-<table>` רמת משימות, `pb-daily-<table>` אתגר היום, `pb-streak` רצף ימים, `pb-creator` מצב יוצר, `pb-name` שם לאתגרים, `pb-custom-list` + `pb-custom-<id>` שולחנות מהעורך.

## הרצה מקומית
```bash
cd neon-skyline && python3 -m http.server 8765
# http://localhost:8765/?table=neon-skyline
```

## שולחן חדש
צרו `tables/<id>.js` שמייצא `{ id, name, brand, theme, width, height, view, bounds, physics, plunger, assets, build(b), rules, art, hud, help, rulesSheet }`, ייבאו אותו ב-`tables/index.js` וסמנו `available: true` ב-`CATALOG`.

## גרסה שנפתחת בתוך Claude (קובץ אחד)
`python3 tools/build_single.py OUT.html` בונה קובץ HTML אחד עם כל הקוד, ה-CSS והתמונות (צריך `npx esbuild`). את הקובץ מפרסמים כ-artifact של קובץ יחיד, והוא נפתח בלחיצה בתוך Claude. בגרסה הזו מוסתרים עורך השולחנות, "שולחן חדש", אתגר חבר וקליפ, כי ה-viewer של Claude לא מאפשר דף נוסף, פרמטרים בכתובת, שיתוף והורדות.

## בדיקות
`NODE_PATH=$(npm root -g) node tests/neon.cjs [games=6]` — מריץ את המשחק ב-Playwright (צריך שרת מקומי על פורט 8765) ובודק: עוצמות שיגור, מפת יריות לכל פליפר, ומשחקי בוט עם זיהוי כדור תקוע.
