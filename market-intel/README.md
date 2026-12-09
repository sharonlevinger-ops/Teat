# מודיעין שוק וקריפטו (Market & Crypto Intel PWA)

אפליקציית PWA לאייפון, בעברית: מעקב אחרי קריפטו, ספייס-X (SPCX) ותחומי סייבר וקוואנטום. כוללת מחירים חיים, גרפים (קו או נרות, עם רצפה ותקרה), השוואה מול מדד, ניתוח טכני פשוט, 3 תרחישים, חדשות וסיכומי יוטיוב, תדריך בוקר, התראות מקומיות והשוואה מהירה.

## הרצה מקומית
```bash
cd market-intel
npm install
cp .env.example .env.local   # אופציונלי: מפתחות צד-שרת
npm run dev                  # http://localhost:3000
```
- **מצב הדגמה בלי אינטרנט:** `MARKET_DATA_MOCK=1 npm run dev`. כל הנתונים במצב הזה סינתטיים ומסומנים כך במסך.
- בדיקות: `npm test` (אינדיקטורים, תרחישים, לוח זמנים, שעות מסחר) · `npm run typecheck` · `npm run build`

## מפתחות (כולם אופציונליים וכולם צד-שרת בלבד)
| משתנה | מה הוא מוסיף |
|---|---|
| `ANTHROPIC_API_KEY` | סיכומים בעברית מלאה לחדשות, ליוטיוב ולתדריך הבוקר. בלי המפתח מוצג סיכום בסיסי מבוסס כללים |
| `FINNHUB_API_KEY` | נתוני יסוד למניות: מכפילים, רווחיות, שווי שוק, דוח קרוב, יעד אנליסטים |
| `COINGECKO_DEMO_API_KEY` | מכסת בקשות גבוהה יותר ב-CoinGecko |
| `CRON_SECRET` | מגן על נתיב הרענון ועל `/api/cron/tick` (המשימות המתוזמנות של ההתראות) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | התראות פוש לטלפון (תדריך בוקר, התראות מחיר, דוחות, יומן, סקירה שבועית) |
| `LLM_DAILY_CAP` | תקרה יומית לקריאות ל-Claude (ברירת מחדל 250) |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | אחסון Upstash Redis לגיבוי ולהתראות פוש (ב-Vercel נוצרים אוטומטית מ-Storage ← Upstash) |

המפתחות לעולם לא מגיעים לדפדפן. כל קריאה ל-AI או לספק פרטי עוברת דרך `/api/*`.

## מקורות נתונים ועדכון
- **קריפטו חי:** WebSocket ציבורי של בייננס, עדכון כל שנייה עם הבהוב עדין. אם החיבור נופל, המחירים ממשיכים להגיע מ-CoinGecko כל 20 שניות. XDC לא נסחר בבייננס, ולכן הוא תמיד מגיע מ-CoinGecko.
- **מניות וקרנות:** Nasdaq (גיבוי: Yahoo Finance). עדכון כל 15 שניות כשהשוק פתוח, כל 30 שניות במסחר המוקדם והמאוחר, וכל 5 דקות כשהשוק סגור (אז מוצג מחיר הסגירה).
- **היסטוריה:** 6 חודשים ושנה בנרות יומיים, 3 ו-5 שנים בנרות שבועיים. ל-SPCX יש נתונים רק מההנפקה (יוני 2026).
- **חדשות, יוטיוב, ניתוח ותרחישים:** מתעדכנים פעמיים ביום, ב-08:00 וב-17:00 שעון ישראל, דרך Vercel Cron (`vercel.json`) והמטמון בשרת. כפתור "רענן נתונים עכשיו" מרענן ידנית.
- **בריאות מקורות:** הסרגל בראש המסך מראה לכל מקור אם הוא חי, שמור, גיבוי או לא מעודכן.

## חדש בגרסה 1.3.0
- **מעבר ל-Vercel:** אחסון ב-Upstash Redis במקום Netlify Blobs, ומשימות מתוזמנות דרך GitHub Actions במקום Netlify Scheduled Functions. הקוד עדיין עובד גם ב-Netlify.

## חדש בגרסה 1.2.0
- **AI רק לפי בקשה:** סיכום החדשות, תמצית סרטוני היוטיוב ותדריך הבוקר נבנים בלי AI כברירת מחדל. Claude נקרא רק בלחיצה על "סכם עם AI" (בדף הנכס ובתדריך), דרך `/api/ai-summary` ו-`/api/morning-pulse?ai=1`.

## חדש בגרסה 1.1.0
- **התיק שלי** (`/portfolio`): החזקות אמיתיות, שווי ורווח בשקלים ובדולרים (שער ECB), חלוקה, אזהרות ריכוזיות ואומדן מס 25%.
- **לוח דוחות** (`/earnings`): הדוח הבא לכל מניה (Nasdaq/Zacks), שעה, צפי רווח ותוצאת הדוח הקודם.
- **מאז הביקור האחרון**: כרטיס במסך הראשי עם תנועות חדות, שבירת רצפה/תקרה, התראות, דוחות קרובים ותזכורות יומן.
- **התראה בלחיצה מהגרף**: רצפה, תקרה וממוצע 200 יום.
- **יומן החלטות** בדף כל נכס, עם תזכורת לבדיקה חוזרת.
- **סקירה שבועית** (`/review`) מול ביטקוין ו-S&P 500, ופוש בשישי ב-17:00.
- **גיבוי** ל-Netlify Blobs עם קוד שחזור, ו**התראות פוש** דרך Netlify Scheduled Functions (`netlify/functions/cron-*.mts`).
- **תקרה יומית** לקריאות ל-Claude.

## העלאה לאוויר (נדרש שרת Next.js, לא אתר סטטי)
**Vercel (מומלץ):**
1. ב-Vercel: Add New ← Project ← בוחרים את הריפו `Teat` ← **Root Directory: `market-intel`** ← Deploy.
2. Storage ← Create ← **Upstash (Redis)** ← Connect לפרויקט. זה יוצר את `KV_REST_API_URL` ו-`KV_REST_API_TOKEN`.
3. Settings ← Environment Variables: `ANTHROPIC_API_KEY`, `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (כתובת האתר ב-Vercel). אחר כך Redeploy.
4. ב-GitHub: Settings ← Secrets and variables ← Actions ← New repository secret: `MARKET_INTEL_URL` (כתובת האתר) ו-`CRON_SECRET` (אותו ערך כמו ב-Vercel). הקובץ `.github/workflows/market-intel-cron.yml` מפעיל את בדיקת ההתראות כל 5 דקות ואת משימות הבוקר והסקירה השבועית כל שעה. GitHub מריץ משימות מתוזמנות רק מהענף הראשי, ולפעמים באיחור של כמה דקות.
5. הרענון של 08:00 ו-17:00 מוגדר ב-`market-intel/vercel.json` (Vercel Cron).

**Netlify:** Base directory `market-intel`, פקודת build `npm run build` (התוסף של Next.js מזוהה אוטומטית).

## התקנה באייפון
1. פותחים את הכתובת (https) ב-**Safari**.
2. כפתור השיתוף ← **"הוספה למסך הבית"**.
3. פותחים מהאייקון "מודיעין שוק". האפליקציה נפתחת במסך מלא, בכהה וב-RTL.
4. בכניסה הראשונה להתראות, מאשרים את בקשת ההרשאה. באייפון, התראות מערכת עובדות רק אחרי התקנה במסך הבית (iOS 16.4 ומעלה). בכל מקרה ההתראות מוצגות גם בתוך האפליקציה.

## מבנה
```
src/types/assetIntel.ts        AssetIntelPayload, SourceHealthStatus וכל הטיפוסים
src/lib/marketData.ts          Binance / CoinGecko / Yahoo / Fear&Greed / Finnhub (שרת)
src/lib/news.ts                Google News RSS + YouTube RSS (6 ערוצים)
src/lib/summarize.ts           סיכומים בעברית דרך Claude (שרת) + גיבוי מבוסס כללים
src/lib/indicators.ts          SMA / RSI / MACD / תנודתיות / רצפה ותקרה (טהור, עם בדיקות)
src/lib/analysis.ts            ניתוח בעברית, ציון מומנטום, תוכנית מעקב, 3 תרחישים
src/lib/buildIntel.ts          הרכבת AssetIntelPayload לקריפטו, מניה ותחום
src/lib/thresholdAlerts.ts     התראות מקומיות (localStorage)
src/hooks/useLiveMarket.tsx    WebSocket + polling + בריאות מקורות + הפעלת התראות
src/app/api/*                  quotes, crypto, intel, summary, news, youtube, morning-pulse, refresh, health, search, reference-caps
src/components/                SourceHealthBar, MorningPulseView, QuickCompareModal, PriceChart, ...
```

> המידע באפליקציה נועד למעקב ולמידה. הניתוח, הציון והתרחישים הם הערכה אוטומטית לפי מחירי העבר, ולא המלצת השקעה.
