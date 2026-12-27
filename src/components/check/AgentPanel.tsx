"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AGENT_TEXT } from "@/i18n/agents";
import { format, LOCALES, LOCALE_NAMES, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/I18nProvider";
import { hasIssues, type AgentId } from "@/lib/ai/agents";
import { api } from "@/lib/client/http";
import { updateDemoData, useDemoData } from "@/lib/client/demo";
import type { CheckResult, DocumentExtraction } from "@/lib/engine/types";
import { Spinner } from "../Icons";
import { Markdown } from "../portal/Markdown";

type Run = { status: "idle" } | { status: "working" } | { status: "done"; text: string } | { status: "failed"; error: string };

export function AgentPanel({
  checkId, result, extractions, autoRun = false,
}: { checkId: string; result: CheckResult; extractions: DocumentExtraction[]; autoRun?: boolean }) {
  const { locale } = useI18n();
  const t = AGENT_TEXT[locale];
  const data = useDemoData();
  const decision = data?.checks.find((c) => c.id === checkId)?.decision;
  const [challenger, setChallenger] = useState<Run>({ status: "idle" });
  const [fixer, setFixer] = useState<Run>({ status: "idle" });
  const [letter, setLetter] = useState("");
  const [language, setLanguage] = useState<Locale>("en");
  const [copied, setCopied] = useState(false);

  const run = useCallback(
    async (agent: AgentId, lang: Locale) => {
      const set = agent === "challenger" ? setChallenger : setFixer;
      set({ status: "working" });
      const res = await api<{ reply: string }>("/api/agents", { body: { agent, language: lang, extractions } });
      if (!res.ok) return set({ status: "failed", error: res.error });
      if (agent === "fixer") {
        setLetter(res.data.reply);
        setCopied(false);
      }
      set({ status: "done", text: res.data.reply });
    },
    [extractions],
  );

  // A fresh check is handed straight to the Challenger. Saved checks run only on request, to spare the AI quota.
  const started = useRef(false);
  useEffect(() => {
    if (!autoRun || started.current) return;
    started.current = true;
    void run("challenger", locale);
  }, [autoRun, locale, run]);

  const read = extractions.filter((e) => e.readable).length;
  const mismatches = result.comparisons.filter((c) => c.status === "mismatch").length;
  const issues = hasIssues(result);
  const errorLine = (error: string) => <p className="agent__error" role="alert">{error === "quotaExceeded" ? t.quota : t.failed}</p>;
  const decide = (value: "proceed" | "fix") =>
    updateDemoData((d) => ({ ...d, checks: d.checks.map((c) => (c.id === checkId ? { ...c, decision: value } : c)) }));

  return (
    <section className="agents" aria-labelledby="agents-title">
      <h2 id="agents-title" className="section-title">{t.title}</h2>
      <p className="fine-print">{t.intro}</p>
      <ol className="agents__list">
        <li className="panel agent">
          <h3 className="panel__title">1. {t.reader}</h3>
          <p className="panel__text">{t.readerRole}</p>
          <p>{format(t.readerDone, { count: read })}</p>
        </li>
        <li className="panel agent">
          <h3 className="panel__title">2. {t.matcher}</h3>
          <p className="panel__text">{t.matcherRole}</p>
          <p>{format(t.matcherDone, { count: mismatches })} · <code>{result.ruleSetVersion}</code></p>
        </li>
        <li className="panel agent">
          <h3 className="panel__title">3. {t.challenger}</h3>
          <p className="panel__text">{t.challengerRole}</p>
          {challenger.status === "working" && <p role="status"><Spinner size={16} /> {t.working}</p>}
          {challenger.status === "done" && <Markdown text={challenger.text} />}
          {challenger.status === "failed" && errorLine(challenger.error)}
          {challenger.status !== "working" && (
            <button type="button" className="btn btn--outline btn--sm no-print" onClick={() => void run("challenger", locale)}>
              {challenger.status === "idle" ? t.run : t.again}
            </button>
          )}
        </li>
        <li className="panel agent">
          <h3 className="panel__title">4. {t.fixer}</h3>
          <p className="panel__text">{t.fixerRole}</p>
          {!issues ? (
            <p>{t.nothingToFix}</p>
          ) : (
            <>
              <div className="portal-actions no-print">
                <label>
                  {t.language}{" "}
                  <select value={language} onChange={(e) => setLanguage(e.target.value as Locale)}>
                    {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}
                  </select>
                </label>
                <button type="button" className="btn btn--outline btn--sm" disabled={fixer.status === "working"} onClick={() => void run("fixer", language)}>
                  {fixer.status === "working" ? <><Spinner size={16} /> {t.working}</> : t.draft}
                </button>
              </div>
              {fixer.status === "failed" && errorLine(fixer.error)}
              {letter && (
                <>
                  <textarea className="agent__letter" aria-label={t.draftLabel} rows={14} value={letter} onChange={(e) => setLetter(e.target.value)} />
                  <div className="portal-actions no-print">
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => void navigator.clipboard.writeText(letter).then(() => setCopied(true))}>
                      {copied ? t.copied : t.copy}
                    </button>
                    <a className="btn btn--outline btn--sm" href={`mailto:?body=${encodeURIComponent(letter)}`}>{t.email}</a>
                  </div>
                </>
              )}
              <p className="fine-print">{t.human}</p>
            </>
          )}
        </li>
      </ol>
      <div className="panel">
        <h3 className="panel__title">{t.decisionTitle}</h3>
        <div className="portal-actions">
          {(["proceed", "fix"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={decision === v} className={`btn btn--sm ${decision === v ? "btn--primary" : "btn--outline"}`} onClick={() => decide(v)}>
              {v === "proceed" ? t.proceed : t.fix}
            </button>
          ))}
        </div>
        {decision && <p className="fine-print" role="status">{t.decided}</p>}
      </div>
    </section>
  );
}
