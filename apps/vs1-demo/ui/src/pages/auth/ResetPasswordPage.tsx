import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { ArrowRight, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Logo } from "../../components/ui/Logo";
import { SystemFooter } from "../../components/auth/SystemFooter";
import { getSupabase, isSupabaseConfigured } from "../../lib/supabase";
import { FormErrorSummary, focusField, type FormError } from "../../components/ui/FormErrorSummary";
import { FieldError, FIELD_ERROR_CLASS, errorAria } from "../../components/ui/FieldError";
import { authFailureFrom } from "../../lib/serverErrors";

// Dieselben Bausteine wie die Anmeldung (pages/auth/LoginPage.tsx): Feld,
// Beschriftung, Hauptknopf, Gold-Wort. Die Seite stand bis 06.12.2026 fest
// dunkel (#0b1620) unter dem Marketing-Header und hatte keine H1 — Wahl 2A:
// dieselbe geteilte Huelle wie der Login, sie folgt dem Theme.
const goldComponents = { gold: <span className="text-fg-accent-strong" /> };
const FIELD =
    "mt-2 w-full rounded-lg border border-stroke bg-surface px-3.5 py-3 text-body-md text-fg outline-none transition-colors placeholder:text-fg-tertiary focus:border-stroke-focus focus:ring-2 focus:ring-inset focus:ring-stroke-focus/35";
const LABEL = "block text-body-3xs font-bold uppercase tracking-[0.1em] text-fg-secondary";
const CTA =
    "mt-6 flex w-full items-center justify-center gap-2 rounded-cta btn-action-edge bg-action px-5 py-3.5 text-body-md font-semibold text-fg-on-action transition-transform duration-200 hover:-translate-y-0.5";

// Landing target for the password-reset email link. Supabase establishes a
// short-lived recovery session from the link, so updateUser({ password }) sets
// the new password for the authenticated recovery user.
export function ResetPasswordPage() {
    const navigate = useNavigate();
    const { t, i18n } = useTranslation("auth");
    const lang = i18n.resolvedLanguage || "en";

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [showPw, setShowPw] = useState(false);
    // Punkt 2 (Wahl A3, 17.10.2026): nie der Supabase-Text; ein zu schwaches
    // oder unveraendertes Passwort steht am Feld.
    const [error, setError] = useState<string | null>(null);
    const [serverPw, setServerPw] = useState<null | "weakPassword" | "samePassword">(null);
    const [done, setDone] = useState(false);

    // Regel V2 (11.10.2026): beide Regeln auf einmal, je am Feld und gesammelt
    // ueber dem Knopf — vorher kam erst "zu kurz" und nach dem naechsten
    // Versuch "stimmt nicht ueberein". Nach dem ersten Versuch laufen sie mit.
    // `error` bleibt fuer das, was der Server oder die Umgebung meldet.
    const [tried, setTried] = useState(false);
    const fieldErrors = (): FormError[] => {
        const errs: FormError[] = [];
        if (password.length < 8) errs.push({ id: "reset-password", label: t("reset.newPasswordLabel"), message: t("reset.errors.tooShort") });
        if (password !== confirm) errs.push({ id: "reset-confirm", label: t("reset.confirmPasswordLabel"), message: t("reset.errors.mismatch") });
        return errs;
    };
    const errors = tried ? fieldErrors() : [];
    const errFor = (id: string) => errors.find((x) => x.id === id)?.message
        ?? (id === "reset-password" && serverPw ? t(`authErrors.${serverPw}`) : undefined);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setTried(true);
        const now = fieldErrors();
        if (now.length) { focusField(now[0].id); return; }
        const sb = isSupabaseConfigured ? await getSupabase() : null;
        if (!sb) { setError(t("reset.errors.notConfigured")); return; }
        const { error } = await sb.auth.updateUser({ password });
        if (error) {
            const f = authFailureFrom(error);
            if (f === "weakPassword" || f === "samePassword") { setServerPw(f); focusField("reset-password"); return; }
            setError(t(f === "rateLimit" ? "authErrors.rateLimit.heading" : "authErrors.resetUnknown.heading") + " " + t(f === "rateLimit" ? "authErrors.rateLimit.message" : "authErrors.resetUnknown.message"));
            return;
        }
        setDone(true);
        setTimeout(() => navigate(`/${lang}/login`, { replace: true }), 1600);
    };

    return (
        <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
            {/* LINKS · Narrativ auf dem Gradient */}
            <div className="flex flex-col justify-between gap-8 bg-gradient-stage px-6 pb-8 pt-8 lg:w-[57%] lg:gap-0 lg:px-16 lg:py-10">
                <Logo lockup="horizontal" href="/" className="h-[36px]" />

                <div className="max-w-[520px] py-6 lg:py-0">
                    <p className="text-body-3xs font-bold uppercase tracking-[0.14em] text-brand">{t("reset.left.eyebrow")}</p>
                    <h1 className="mt-4 font-title text-[2rem] leading-[1.14] tracking-tight text-fg lg:text-[2.625rem]">
                        <Trans t={t} i18nKey="reset.left.title" components={goldComponents} />
                    </h1>
                    <p className="mt-5 max-w-[420px] text-body-lg leading-relaxed text-fg-secondary">{t("reset.left.body")}</p>
                </div>

                <SystemFooter className="hidden lg:flex" />
            </div>

            {/* RECHTS · Formular */}
            <div className="flex flex-1 flex-col justify-center border-stroke-subtle px-6 pb-10 pt-8 lg:border-l lg:px-16 lg:py-12">
                <div className="mx-auto w-full max-w-[400px]">
                    {done ? (
                        <div role="status" className="text-center">
                            <CheckCircle2 className="mx-auto text-success-700 dark:text-emerald-300" size={32} aria-hidden />
                            <h2 className="mt-4 font-copy text-[1.75rem] font-bold leading-tight text-fg">{t("reset.doneTitle")}</h2>
                            <p className="mt-2 text-body-md text-fg-secondary">{t("reset.doneBody")}</p>
                        </div>
                    ) : (
                        <form noValidate onSubmit={submit}>
                            <h2 className="font-copy text-[1.75rem] font-bold leading-tight text-fg">{t("reset.title")}</h2>
                            <p className="mt-2 text-body-md text-fg-secondary">{t("reset.subtitle")}</p>

                            {error && (
                                <div role="alert" className="mt-5 flex items-start gap-2 rounded-lg border border-error-500/30 bg-error-bg px-4 py-2.5 text-body-xs text-fg">
                                    <AlertTriangle size={15} className="mt-0.5 shrink-0 text-error-700 dark:text-red-300" aria-hidden /> {error}
                                </div>
                            )}

                            <label htmlFor="reset-password" className={"mt-7 " + LABEL}>{t("reset.newPasswordLabel")}</label>
                            <div className="relative">
                                <input
                                    id="reset-password"
                                    type={showPw ? "text" : "password"}
                                    autoComplete="new-password"
                                    value={password}
                                    onChange={(e) => { setPassword(e.target.value); setServerPw(null); }}
                                    placeholder="••••••••••"
                                    className={FIELD + " pr-24" + (errFor("reset-password") ? FIELD_ERROR_CLASS : "")}
                                    {...errorAria("reset-password", !!errFor("reset-password"))}
                                />
                                {/* Immer ein Wort, nie nur ein Icon: der Knopf hatte im
                                    offenen Zustand keinen Namen fuer Screenreader. */}
                                <button
                                    type="button"
                                    onClick={() => setShowPw((v) => !v)}
                                    aria-pressed={showPw}
                                    className={"absolute right-4 top-1/2 mt-1 -translate-y-1/2 text-body-2xs font-semibold transition-colors hover:text-fg " + (errFor("reset-password") ? "text-fg" : "text-fg-secondary")}
                                >
                                    {showPw ? t("login.hide") : t("reset.show")}
                                </button>
                            </div>
                            <FieldError id="reset-password" message={errFor("reset-password")} />

                            <label htmlFor="reset-confirm" className={"mt-5 " + LABEL}>{t("reset.confirmPasswordLabel")}</label>
                            <input
                                id="reset-confirm"
                                type={showPw ? "text" : "password"}
                                autoComplete="new-password"
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                placeholder="••••••••••"
                                className={FIELD + (errFor("reset-confirm") ? FIELD_ERROR_CLASS : "")}
                                {...errorAria("reset-confirm", !!errFor("reset-confirm"))}
                            />
                            <FieldError id="reset-confirm" message={errFor("reset-confirm")} />

                            <FormErrorSummary errors={errors} className="mt-6" />

                            <button type="submit" className={CTA}>
                                {t("reset.submit")} <ArrowRight size={16} aria-hidden />
                            </button>

                            <p className="mt-6 text-center">
                                <Link to={`/${lang}/login`} className="inline-flex min-h-[44px] items-center text-body-sm font-semibold text-brand transition-colors hover:text-fg">
                                    {t("login.backToSignIn")}
                                </Link>
                            </p>
                        </form>
                    )}
                </div>
                <SystemFooter className="mt-10 lg:hidden" />
            </div>
        </div>
    );
}
