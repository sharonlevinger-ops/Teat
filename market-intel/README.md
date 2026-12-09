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
| `CRON_SECRET` | מגן על נתיב הרענון המתוזמן |

המפתחות לעולם לא מגיעים לדפדפן. כל קריאה ל-AI או לספק פרטי עוברת דרך `/api/*`.

## מקורות נתונים ועדכון
- **קריפטו חי:** WebSocket ציבורי של בייננס, עדכון כל שנייה עם הבהוב עדין. אם החיבור נופל, המחירים ממשיכים להגיע מ-CoinGecko כל 20 שניות. XDC לא נסחר בבייננס, ולכן הוא תמיד מגיע מ-CoinGecko.
- **מניות וקרנות:** Yahoo Finance. עדכון כל 15 שניות כשהשוק פתוח, כל 30 שניות במסחר המוקדם והמאוחר, וכל 5 דקות כשהשוק סגור (אז מוצג מחיר הסגירה).
- **היסטוריה:** 6 חודשים ושנה בנרות יומיים, 3 ו-5 שנים בנרות שבועיים. ל-SPCX יש נתונים רק מההנפקה (יוני 2026).
- **חדשות, יוטיוב, ניתוח ותרחישים:** מתעדכנים פעמיים ביום, ב-08:00 וב-17:00 שעון ישראל, דרך Vercel Cron (`vercel.json`) והמטמון בשרת. כפתור "רענן נתונים עכשיו" מרענן ידנית.
- **בריאות מקורות:** הסרגל בראש המסך מראה לכל מקור אם הוא חי, שמור, גיבוי או לא מעודכן.

## העלאה לאוויר (נדרש שרת Next.js, לא אתר סטטי)
**Vercel (מומלץ):** New Project ← בוחרים את הריפו ← **Root Directory: `market-intel`** ← Deploy. מוסיפים את המפתחות ב-Settings ← Environment Variables. הרענון המתוזמן מוגדר ב-`market-intel/vercel.json`.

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
