# Pinball Arcade

שלושת שולחנות הפינבול בקובץ HTML אחד, עם מסך בחירה: **Dragon Castle**, **Time Garden** ו-**Neon Grid**.

- כל משחק רץ בתוך iframe משלו, **בלי שינוי בקוד שלו**.
  - Time Garden נבנה מ-`pinball/` (`tools/build_single.py`).
  - Dragon Castle ו-Neon Grid נמצאים כמו שהם ב-`games/`.
- מבחוץ מוזרק רק shim קטן שעושה שלושה דברים:
  - מגיש את התמונות והצלילים מתוך הקובץ.
  - נותן קידומת נפרדת ל-localStorage של Dragon (`arcade.dc:`) ושל Neon (`arcade.ng:`), כי שניהם משתמשים באותם מפתחות.
  - מעביר את `window.claude` (שמירת קליפ).
- כפתור "◂ משחקים" בראש המסך מחזיר לבחירה. לוחצים עליו פעם אחת ואז פעם שנייה תוך 3 שניות, כדי שנגיעה בטעות לא תסיים משחק.

בנייה:

```
python3 arcade/tools/build_arcade.py "Pinball Arcade v1.0.0.html"
```

## v1.0.0
- מסך בחירה: קרוסלה עם החלקה, חיצים ונקודות. בכל כרטיס מוצג השיא של השולחן, כפי שהמשחק עצמו שמר אותו.
- הבחירה האחרונה נשמרת (`arcade.last`).
