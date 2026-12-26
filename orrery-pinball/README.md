# Orrery Pinball – ליל הליקוי

פינבול תלת־ממדי לאייפון (Three.js, פיזיקה ייעודית). כל הגרפיקה והצלילים נוצרים בקוד.

- `src/config.js` – כל המספרים שאפשר לכוון (כבידה, פליפרים, ניקוד, זמנים)
- `src/physics.js`, `src/table.js`, `src/game.js` – פיזיקה, גאומטריית השולחן, חוקים (בלי DOM)
- `src/art.js`, `src/art2.js`, `src/render.js`, `src/audio.js`, `src/main.js` – ציור, תצוגה, סאונד, ממשק

```
node build.cjs                              # קובץ יחיד: dist/index.html
node tools/test.cjs                         # בדיקות חוקים
node tools/ui.cjs                           # בדיקת מגע ותפריטים בדפדפן
node tools/sim.cjs shots                    # לאן מגיעה כל זריקה מכל פליפר
node tools/sim.cjs play 1 20 .8             # 20 משחקים אוטומטיים ברמת שחקן 0.8
```

הוספת `#debug` לכתובת חושפת את `window.__pb`.
