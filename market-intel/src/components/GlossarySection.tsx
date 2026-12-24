"use client";

import { BookA } from "lucide-react";
import { GLOSSARY, type GlossaryId } from "@/lib/glossary";
import { GlossaryText } from "./Term";
import { Card, SectionTitle } from "./ui";

/** Settings: the full "מה זה?" list. Every term also opens by tapping it where it appears (dotted underline). */
export function GlossarySection() {
  return (
    <Card>
      <SectionTitle icon={<BookA className="size-4 text-accent" />}>מילון מונחים</SectionTitle>
      <p className="mb-2 text-xs text-muted">מילה עם קו מנוקד מתחתיה באפליקציה נפתחת בלחיצה. כאן כל המונחים במקום אחד.</p>
      <div className="divide-y divide-line">
        {(Object.keys(GLOSSARY) as GlossaryId[]).map((id) => (
          <details key={id} className="py-2">
            <summary className="cursor-pointer text-sm font-medium">{GLOSSARY[id].term}</summary>
            <div className="mt-1.5">
              <GlossaryText id={id} />
            </div>
          </details>
        ))}
      </div>
    </Card>
  );
}
