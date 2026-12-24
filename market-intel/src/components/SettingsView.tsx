"use client";

import { useEffect, useState } from "react";
import { Bell, Bot, Cloud, Copy, Info, RefreshCw, Settings } from "lucide-react";
import type { PushPrefs } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { relativeTimeHe } from "@/lib/format";
import { nextSlotLabelHe } from "@/lib/schedule";
import { DEFAULT_PREFS, DEFAULT_PUSH_STATE, PREF_LABEL_HE, disablePush, enablePush, pushSupport, sendTestPush, updatePushPrefs, type PushClientState } from "@/lib/pushClient";
import { STORAGE_KEYS, useStoredState, writeStore } from "@/lib/storage";
import {
  DEFAULT_SYNC_STATE,
  backupNow,
  deleteServerData,
  ensureToken,
  resolveConflictKeepLocal,
  resolveConflictUseServer,
  restoreFrom,
  restoreUndoAvailable,
  setBackupEnabled,
  undoLastRestore,
  type SyncState,
} from "@/lib/sync";
import { APP_VERSION } from "@/lib/version";
import { CalendarSubscribe } from "./CalendarSubscribe";
import { GlossarySection } from "./GlossarySection";
import { MyAlertsSection } from "./MyAlertsSection";
import { Card, SectionTitle } from "./ui";

export function SettingsView() {
  return (
    <main className="pt-4">
      <h1 className="mb-3 flex items-center gap-2 text-2xl font-bold">
        <Settings className="size-6 text-accent" /> הגדרות
      </h1>
      <div className="space-y-3">
        <PushSection />
        <MyAlertsSection />
        <section aria-label="דוחות כספיים ביומן">
          <h2 className="mb-1.5 text-sm font-semibold">דוחות כספיים ביומן של האייפון</h2>
          <CalendarSubscribe />
        </section>
        <GlossarySection />
        <BackupSection />
        <UsageSection />
        <DataSection />
        <Card>
          <SectionTitle icon={<Info className="size-4 text-accent" />}>על האפליקציה</SectionTitle>
          <p className="text-sm">
            גרסה <bdi className="num">{APP_VERSION}</bdi>
          </p>
          <p className="mt-1 text-xs text-muted">המידע באפליקציה הוא לצורכי מעקב ולמידה בלבד, ולא המלצת השקעה.</p>
        </Card>
      </div>
    </main>
  );
}

/** Manual refresh (moved here from the home screen: data refreshes on its own at 08:00 and 17:00). */
function DataSection() {
  const { refreshNow } = useLiveMarket();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const refresh = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { message_he?: string };
      refreshNow();
      // Drop the stored watchlist scores so the home screen loads fresh ones.
      writeStore(STORAGE_KEYS.summaries, { slot_id: "", items: {} });
      setMsg(res.status === 429 ? (body.message_he ?? "רוענן ממש עכשיו.") : res.ok ? "הנתונים רועננו." : "הרענון נכשל. נסו שוב בעוד רגע.");
    } catch {
      setMsg("הרענון נכשל. בדקו את החיבור לאינטרנט.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <SectionTitle icon={<RefreshCw className="size-4 text-accent" />}>נתונים</SectionTitle>
      <p className="text-sm leading-relaxed text-muted">
        חדשות, ניתוחים ותרחישים מתעדכנים לבד ב-08:00 וב-17:00 (העדכון הבא: {nextSlotLabelHe()}). המחירים מתעדכנים כל הזמן. צריך לרענן ידנית רק אם משהו נראה לא עדכני.
      </p>
      <button
        onClick={() => void refresh()}
        disabled={busy}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-card-2 text-sm disabled:opacity-60"
      >
        <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} /> רענן נתונים עכשיו
      </button>
      {msg ? <p className="mt-2 text-xs text-muted" role="status">{msg}</p> : null}
    </Card>
  );
}

function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className={`flex min-h-11 items-center justify-between gap-3 text-sm ${disabled ? "opacity-50" : ""}`}>
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[#5b8cff]" />
    </label>
  );
}

function PushSection() {
  const [state] = useStoredState<PushClientState>(STORAGE_KEYS.pushPrefs, DEFAULT_PUSH_STATE);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [support, setSupport] = useState<ReturnType<typeof pushSupport>>("ok");
  useEffect(() => setSupport(pushSupport()), []);

  const run = async (fn: () => Promise<{ message_he: string } | void>) => {
    setBusy(true);
    setMsg(null);
    const r = await fn();
    if (r) setMsg(r.message_he);
    setBusy(false);
  };

  // Settings saved by older versions lack newer switches: show them with their default.
  const prefs: PushPrefs = { ...DEFAULT_PREFS, ...state.prefs };
  const setPref = (k: keyof PushPrefs, v: boolean) => void updatePushPrefs({ ...prefs, [k]: v });

  return (
    <Card>
      <SectionTitle icon={<Bell className="size-4 text-accent" />}>התראות לטלפון</SectionTitle>
      <p className="mb-2 text-xs leading-relaxed text-muted">האפליקציה תשלח התראה גם כשהיא סגורה: תדריך בוקר, חציית מחיר, דוח מחר, תזכורת מהיומן, סקירה שבועית, תחום שזז חזק ופריצת תקרה או רצפה.</p>
      {support === "needs_install" ? (
        <p className="mb-2 rounded-xl bg-amber-400/10 p-2.5 text-xs leading-relaxed text-amber-200">
          באייפון, התראות עובדות רק מהאפליקציה שבמסך הבית: בספארי לוחצים על כפתור השיתוף ← &quot;הוספה למסך הבית&quot;, ואז פותחים משם ומפעילים כאן.
        </p>
      ) : null}
      {state.subscribed ? (
        <>
          {(Object.keys(PREF_LABEL_HE) as Array<keyof PushPrefs>).map((k) => (
            <Toggle key={k} label={PREF_LABEL_HE[k]} checked={prefs[k]} onChange={(v) => setPref(k, v)} />
          ))}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button disabled={busy} onClick={() => void run(sendTestPush)} className="min-h-11 rounded-xl border border-line text-sm">
              שליחת התראת בדיקה
            </button>
            <button disabled={busy} onClick={() => void run(async () => disablePush())} className="min-h-11 rounded-xl border border-rose-400/40 text-sm text-rose-300">
              כיבוי התראות
            </button>
          </div>
        </>
      ) : (
        <>
        {state.lost ? (
          <p role="alert" className="mb-2 rounded-xl bg-rose-500/10 p-2.5 text-xs leading-relaxed text-rose-200">
            הטלפון ביטל את הרישום להתראות, אז כרגע שום התראה לא נשלחת. לוחצים &quot;הפעלת התראות&quot; כדי לחדש.
          </p>
        ) : null}
        <button
          disabled={busy || support === "unsupported"}
          onClick={() => void run(() => enablePush())}
          className="min-h-11 w-full rounded-xl bg-accent-strong text-sm font-medium text-white disabled:opacity-50"
        >
          הפעלת התראות
        </button>
        </>
      )}
      {msg ? <p className="mt-2 text-xs text-muted">{msg}</p> : null}
      <p className="mt-2 text-xs text-muted">כדי שהשרת יוכל לבדוק את ההתראות שלך, הפעלת ההתראות מפעילה גם גיבוי (למטה).</p>
    </Card>
  );
}

function BackupSection() {
  const [sync] = useStoredState<SyncState>(STORAGE_KEYS.sync, DEFAULT_SYNC_STATE);
  const [showCode, setShowCode] = useState(false);
  const [restoreCode, setRestoreCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [undoAt, setUndoAt] = useState<string | null>(null);
  useEffect(() => setUndoAt(restoreUndoAvailable()), [msg]);

  const run = async (fn: () => Promise<{ message_he: string }>) => {
    setBusy(true);
    setMsg((await fn()).message_he);
    setBusy(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ensureToken());
      setMsg("הקוד הועתק. שמרו אותו במקום בטוח (למשל במנהל סיסמאות).");
    } catch {
      setShowCode(true);
    }
  };

  return (
    <Card>
      <SectionTitle icon={<Cloud className="size-4 text-accent" />} hint={sync.last_backup_at ? `גובה ${relativeTimeHe(sync.last_backup_at)}` : undefined}>
        גיבוי
      </SectionTitle>
      <p className="mb-2 text-xs leading-relaxed text-muted">
        הרשימה, התיק, ההתראות, היומן וההערות נשמרים בטלפון. הגיבוי שומר עותק בשרת של האפליקציה, כדי שלא יאבדו אם מחליפים טלפון או מוחקים את נתוני הדפדפן.
      </p>
      <Toggle label="גיבוי אוטומטי בכל שינוי" checked={sync.enabled} onChange={(v) => setBackupEnabled(v)} />
      {sync.conflict_at ? (
        <div role="alert" className="mt-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm">
          <p className="font-medium text-amber-200">נמצא גיבוי חדש יותר ממכשיר אחר</p>
          <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
            מכשיר אחר עם אותו קוד גיבוי שמר נתונים {relativeTimeHe(sync.conflict_at)}. הגיבוי האוטומטי הושהה כדי שאף מכשיר לא ימחק את השינויים של השני. בוחרים איזה עותק לשמור:
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm("הנתונים במכשיר הזה יוחלפו בנתונים מהמכשיר השני. אפשר לבטל את זה בשבוע הקרוב. להמשיך?")) void run(resolveConflictUseServer);
              }}
              className="min-h-11 rounded-xl border border-line text-sm"
            >
              לקחת מהמכשיר השני
            </button>
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm("הגיבוי בשרת יוחלף בנתונים מהמכשיר הזה, והשינויים מהמכשיר השני יימחקו מהגיבוי. להמשיך?")) void run(resolveConflictKeepLocal);
              }}
              className="min-h-11 rounded-xl border border-line text-sm"
            >
              לשמור את המכשיר הזה
            </button>
          </div>
        </div>
      ) : null}
      {sync.enabled ? (
        <>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              disabled={busy}
              onClick={() => void run(() => backupNow())}
              className="min-h-11 rounded-xl border border-line text-sm"
            >
              לגבות עכשיו
            </button>
            <button onClick={() => void copy()} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm">
              <Copy className="size-4" /> העתקת קוד שחזור
            </button>
          </div>
          {showCode ? (
            <p className="mt-2 break-all rounded-lg bg-card-2 p-2 font-mono text-xs" dir="ltr">
              {sync.token}
            </p>
          ) : (
            <button onClick={() => setShowCode(true)} className="mt-2 min-h-11 text-xs text-accent">
              הצגת קוד השחזור
            </button>
          )}
          <p className="mt-1 text-xs text-muted">מי שיש לו את הקוד יכול לראות את הגיבוי, לכן לא משתפים אותו.</p>
        </>
      ) : null}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-accent">שחזור מגיבוי (טלפון חדש)</summary>
        <div className="mt-2 flex gap-2">
          <input
            value={restoreCode}
            onChange={(e) => setRestoreCode(e.target.value)}
            placeholder="מדביקים כאן את קוד השחזור"
            dir="ltr"
            className="min-h-11 flex-1 rounded-xl border border-line bg-card-2 px-2 font-mono text-xs"
          />
          <button
            disabled={busy || !restoreCode.trim()}
            onClick={async () => {
              if (!window.confirm("השחזור יחליף את הנתונים שבטלפון בנתונים מהגיבוי. להמשיך?")) return;
              await run(() => restoreFrom(restoreCode));
            }}
            className="min-h-11 rounded-xl bg-accent-strong px-3 text-sm text-white disabled:opacity-50"
          >
            שחזור
          </button>
        </div>
      </details>
      {undoAt ? (
        <button
          disabled={busy}
          onClick={() => {
            if (window.confirm("להחזיר את הנתונים במכשיר למצב שלפני השחזור האחרון?")) setMsg(undoLastRestore().message_he);
          }}
          className="mt-3 block min-h-11 text-sm text-accent"
        >
          ביטול השחזור האחרון ({relativeTimeHe(undoAt)})
        </button>
      ) : null}
      <p className="mt-3 text-xs leading-relaxed text-muted">
        עברתם לכתובת חדשה של האפליקציה? הטלפון שומר נתונים בנפרד לכל כתובת, ולכן הם לא עוברים לבד. אם יש לכם קוד שחזור מגיבוי בכתובת החדשה, מדביקים אותו בשחזור. אחרת מוסיפים את הנכסים מחדש.
      </p>
      {sync.token ? (
        <button
          onClick={async () => {
            if (!window.confirm("למחוק את הגיבוי ואת רישום ההתראות מהשרת? הנתונים בטלפון יישארו.")) return;
            setMsg((await deleteServerData()) ? "הנתונים נמחקו מהשרת." : "המחיקה נכשלה.");
          }}
          className="mt-3 text-xs text-rose-300"
        >
          מחיקת הנתונים מהשרת
        </button>
      ) : null}
      {msg ? <p className="mt-2 text-xs text-muted">{msg}</p> : null}
      {sync.last_error ? <p className="mt-1 text-xs text-amber-300">הגיבוי האחרון נכשל. ננסה שוב בשינוי הבא.</p> : null}
    </Card>
  );
}

function UsageSection() {
  const [usage, setUsage] = useState<{
    llm_summaries: boolean;
    llm_unavailable_reason_he?: string | null;
    llm_calls_today: number;
    llm_daily_cap: number;
  } | null>(null);
  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setUsage(d as typeof usage))
      .catch(() => undefined);
  }, []);
  if (!usage) return null;
  const pct = Math.min(100, (usage.llm_calls_today / usage.llm_daily_cap) * 100);
  return (
    <Card>
      <SectionTitle icon={<Bot className="size-4 text-accent" />}>סיכומים בעברית (Claude)</SectionTitle>
      {usage.llm_summaries ? (
        <>
          <div className="flex justify-between text-sm">
            <span>שימוש היום</span>
            <bdi className="num">
              {usage.llm_calls_today} / {usage.llm_daily_cap}
            </bdi>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-card-2">
            <div className={`h-1.5 rounded-full ${pct > 85 ? "bg-rose-400" : "bg-accent"}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">יש תקרה יומית כדי שלא תגיע חשבונית מפתיעה. כשמגיעים אליה, מוצגות כותרות במקום סיכום עד מחר.</p>
        </>
      ) : (
        <p className="text-sm text-muted">
          {usage.llm_unavailable_reason_he ?? "הסיכומים לא פעילים."} מוצגות כותרות וסיכום בסיסי במקום סיכום AI, וכפתורי "סכם עם AI" מוסתרים.
        </p>
      )}
    </Card>
  );
}
