# ADR-0002: שולחנות כנתונים (makeTable / useTable)

## Status
Accepted

## Date
2026-12-01 (המבנה נוצר כשנוספו השולחנות קרח, דרקון ותת-ימי, ותועד עכשיו)

## Context

### Problem Statement
המשחק התחיל עם שולחן אחד, "היער והטירה", שכל הגאומטריה שלו הייתה בקובץ `layout.js` אחד. הפיזיקה, הגרפיקה וחוקי המשחק קראו ישירות ממנו. כשנוספו שלושה שולחנות מתמונות שהמשתמשת שלחה, היה צריך להחליט איך להריץ ארבעה שולחנות על אותו מנוע, בלי לשכפל את המנוע ובלי לשנות כל מקום שקורא ל-`L.walls`, `L.flippers` וכן הלאה.

### Constraints
- קוד קיים גדול (`physics.js`, `world.js`, `game.js`, `ui.js`) שקורא ל-`import * as L from './layout.js'` ומשתמש ב-`L.*` ישירות, בעשרות מקומות.
- אין build step: ES modules ישירות בדפדפן, עם importmap ל-Three.js.
- לכל שולחן תמונה, טקסטים, צבעים, מוזיקה ושיאים משלו. החוקים משותפים: נעילות, שער, עוזרים, קרב אחרון.
- רוב הזמן מפתח אחד, ורוב השינויים הם כיול של קואורדינטות.

### Requirements
- הוספת שולחן חדש = קובץ נתונים אחד ותמונה, בלי לגעת במנוע.
- אותם חוקים ואותו ממשק לכל שולחן, עם שמות שמתאימים לנושא שלו.
- שיאים, היסטוריה ואתגר שבועי נפרדים לכל שולחן.
- בדיקות שרצות על כל השולחנות באותו קוד.

## Decision

**1. שולחן = פונקציה שמחזירה אובייקט נתונים**
- הקבצים הם `js/tables/<id>.js`.
- הקרח, הדרקון והתת-ימי משתמשים ב-`makeTable(spec)` מ-`js/tables/common.js`. הפונקציה בונה מתוך `spec` את:
  - הקירות והגופים המוצקים.
  - החלק התחתון: פליפרים, סלינגים, מסלולים פנימיים וחיצוניים, משפך הניקוז.
  - ההצלות בצד, עם `trig`, `top` ו-`inlane` מחושבים.
  - המטרות, הרמפות והנורות.
- `ART`: תמונה, צבעים ודגלים כמו `rails3d`, `iceSlide`, `poolLamps` ו-`shieldPads`, וגם `scoreScale` ו-`bumperValue`.
- `TEXT`: שמות לפי הנושא. `PRACTICE`: נקודות הזנה למצב אימון. `FX`: נקודות לאפקטים.
- היער (`forest.js`) נשאר בנוי ידנית, כי הוא מותאם בדיוק לציור המקורי, אבל הוא מחזיר אובייקט באותו מבנה.

**2. `layout.js` הוא נקודת חיבור עם live bindings**
- כל השמות מוגדרים כ-`export let`. `useTable(id)` בונה את השולחן ומציב את כל השדות. כל מי שעשה `import * as L` רואה מיד את השולחן הפעיל.
- אחרי הבנייה `useTable` משלים ערכי ברירת מחדל, ומוסיף את מסילות ההצלה (`kickL`, `kickR`, ראו ADR-0003).
- `TABLES` היא רשימת השולחנות למסך הבחירה.

**3. החלפת שולחן = טעינה מחדש של הדף**
- `Store.saveTableId(id)` ואז `location.reload()`.
- בעליית הדף (`boot`) קוראים ל-`L.useTable(Store.loadTableId())` לפני שבונים את `Physics`, את `World` ואת `Game`.

**4. מה עוד משתנה לפי שולחן**
- **שמירה:** מפתחות `localStorage` עם סיומת `@id`, למשל `fcp_best_v1:id@ocean`. ליער אין סיומת, לצורך תאימות לאחור.
- **סאונד:** `Sound.setTheme(L.ID)`, עם אקורדים, קצב וכלים לפי שולחן.
- **טקסטים:** האתגר היומי וחוקי המשחק נבנים מ-`L.TEXT` (getters).

### Architecture Diagram
```
js/tables/forest.js ─┐ (ידני)
js/tables/ice.js    ─┤
js/tables/dragon.js ─┼─ makeTable(spec) ──► { walls, flippers, kickbacks, ramps, holes,
js/tables/ocean.js  ─┘   (common.js)          ART, TEXT, PRACTICE, FX, inOutlane, ... }
                                                   │
                       boot: L.useTable(Store.loadTableId())
                                                   ▼
                     js/layout.js  (export let …  ◄── live bindings + kick rails)
                       ▲        ▲          ▲           ▲          ▲
                  physics.js  world.js   game.js     ui.js     store.js (TEXT לאתגרים)

pickTable(id) ─► Store.saveTableId(id) ─► location.reload()
```

### Key Interfaces
- `makeTable(spec) → Table`. ב-`spec`:
  - `id`, `field`, `plunger`, `walls`, `solids`, `posts`, `gates`.
  - `lower`: `flipper`, `funnelL/R`, `slingL/R`, `guideL/R`, `outlaneY`, `drainY`.
  - `bumpers`, `drops`, `shields`, `standups`, `castleGate`, `holes`, `rollovers`, `kickbacks`, `pool`, `ramps`, `lamps`, `art`, `text`, `practice`, `fx`, `trapZone`, `current`.
- `L.useTable(id) → id`, `L.TABLES`.
- השדות שהמנוע קורא מ-`L`:
  - `walls`, `flippers` (עם `baseLen`), `kickbacks` (עם `trig`, `top`, `inlane`), `ramps`.
  - `inOutlane(b)`, `OUTLANE_Y`, `PLUNGER`, `DRAIN_Y`, `ART`, `TEXT`, `LAMPS`.

## Alternatives Considered

### Alternative 1: אובייקט Table שמועבר לכל רכיב
- **Description**: `new Physics(table)`, `new World(table)`, `new Game(table)`, וכל רכיב שומר אצלו את השולחן, במקום מודול גלובלי.
- **Pros**: בלי מצב גלובלי. אפשר שני שולחנות בו-זמנית. בדיקות מבודדות יותר.
- **Cons**: מחייב לשנות מאות שימושים ב-`L.*` בכל הקבצים. סיכון גבוה לשבור כיול שכבר עובד.
- **Rejection Reason**: עלות גבוהה בלי יתרון למשתמשת. אין צורך בשני שולחנות במקביל.

### Alternative 2: החלפת שולחן בלי טעינה מחדש
- **Description**: לפרק את סצנת Three.js, הטקסטורות והגאומטריות, ולבנות מחדש בתוך אותו דף.
- **Pros**: מעבר מהיר יותר, והמוזיקה ממשיכה.
- **Cons**: צריך לשחרר כל משאב ידנית. דליפות זיכרון ב-GPU באייפון. מצב שנשאר ב-Game, ב-UI וב-Sound.
- **Rejection Reason**: טעינה מחדש פשוטה ואמינה, ומאפסת את כל המצב בוודאות.

### Alternative 3: עותק נפרד של המשחק לכל שולחן
- **Description**: ארבעה דפים או ארבע אפליקציות.
- **Pros**: בידוד מלא.
- **Cons**: כל תיקון צריך להיעשות ארבע פעמים, ושיאים ופרופילים לא משותפים.
- **Rejection Reason**: סותר את הדרישה "אותו מנוע, אותם חוקים".

## Consequences

### Positive
- **שולחן חדש:** שלושה שולחנות נוספו כקבצי נתונים בלבד, בלי שינוי במנוע.
- **תכונה אחת לכל השולחנות:** כשמוסיפים תכונה למנוע, כל השולחנות מקבלים אותה. כך קרה עם ניעור, הצלה כמסילה, ג׳קפוט מתגבר ונורות אגם.
- **בדיקות:** הבדיקות רצות על כל השולחנות בלולאה, למשל `for (const id of ['forest','ice','dragon','ocean'])`.

### Negative
- **מצב גלובלי:** `useTable` חייב לרוץ לפני בניית `Physics` ו-`World`. בבדיקות צריך לזכור לקרוא לו בתחילת כל בדיקה.
- **החלפת שולחן איטית יותר:** טעינה מחדש, ובאליפות ארבעת הלוחות גם המשך אוטומטי אחרי הטעינה.
- **היער הוא חריג:** הוא לא עובר דרך `makeTable`, ולכן כל שדה חדש צריך להוסיף לו ידנית (`OUTLANE_Y`, `kickbacks.inlane`, `baseLen`). בעבר נמצא בו בלוק שהועתק בטעות לתוך שתי פונקציות.

### Risks
- **שדה חדש חסר בשולחן אחד:** **הקלה:** `useTable` משלים ערכי ברירת מחדל (`??=`), ויש בדיקות שרצות על כל ארבעת השולחנות.
- **קואורדינטות שגויות** (כדור תקוע, מטרה שאי אפשר להגיע אליה): **הקלה:** בדיקות דימוי ארוכות לכל שולחן, וסימולציית משחק שסופרת פגיעות לכל מטרה. כך נמצאו המגינים בדרקון בתעלה סגורה.

## Performance Implications
- **CPU**: אין השפעה בזמן משחק. בניית השולחן חד-פעמית בעליית הדף.
- **Memory**: נבנה רק השולחן הפעיל.
- **Load Time**: מעבר בין שולחנות = טעינה מלאה של הדף. נטענת רק התמונה של השולחן הפעיל, ומסך הבחירה משתמש בתמונות קטנות (גרסה 5.4.1).
- **Network**: כל שולחן מוריד את התמונה שלו (0.6–1 מגה) בפעם הראשונה, ואחר כך היא נשמרת ב-service worker.

## Migration Plan
בוצע:
1. ה-`layout.js` הישן עבר ל-`tables/forest.js` כפונקציה.
2. `layout.js` הפך ל-`export let` עם `useTable`.
3. `common.js` עם `makeTable`, ושלושת השולחנות החדשים נבנו בו.
4. מפתחות השמירה קיבלו סיומת לכל שולחן, והיער נשאר עם המפתחות המקוריים.

**אפשרי בעתיד:** להעביר גם את היער ל-`makeTable`, כדי לבטל את החריג.

## Validation Criteria
- כל ארבעת השולחנות עוברים את בדיקות `tables.test.mjs` (דימוי ארוך, אין כדור תקוע) ואת `outlane.test.mjs` (הצלה בכל צד).
- הוספת שולחן חמישי לא דורשת שינוי ב-`physics.js`, ב-`world.js` או ב-`game.js`.

## Related Decisions
- ADR-0001: הפיזיקה בקצב קבוע עובדת על כל שולחן באותה צורה.
- ADR-0003: מסילות ההצלה נבנות אוטומטית ב-`useTable` מתוך נתוני השולחן.
