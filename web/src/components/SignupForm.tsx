import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  CANTONS,
  LANGUAGE_CODES,
  LANGUAGE_ENDONYMS,
  STUDY_LANGUAGES,
  apiLocale,
  post,
  type LanguageCode,
} from "../api";
import { track } from "../analytics";
import { guideUrl } from "../guide";
import { switchInterface } from "../language";
import ErrorText from "./ErrorText";

/** The sign-up form: an email address and one confirmation (16 or older, terms and privacy
 * notice). Languages, canton and the optional password start with what the visitor already uses
 * and sit under "More settings". The canton stays in view when the page does not know it, so
 * nobody outside Zurich gets the Zurich questions by accident. Used by the sign-up page and by
 * the result of the free practice. */
export default function SignupForm({
  canton: known,
  submitLabel,
  from,
}: {
  canton: string | null;
  submitLabel: string;
  from: "page" | "try";
}) {
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState("");
  const [canton, setCanton] = useState<string>(known ?? "zh");
  const [locale, setLocale] = useState<LanguageCode>(apiLocale(i18n.language));
  const [studyLanguage, setStudyLanguage] = useState<string>(apiLocale(i18n.language));
  const [withPassword, setWithPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (withPassword && password !== confirm) {
      setError({ code: "password_mismatch" });
      return;
    }
    setBusy(true);
    try {
      await post("/api/auth/signup", {
        email,
        password: withPassword ? password : null,
        locale,
        study_language: studyLanguage,
        canton,
        age_confirmed: consent,
        accept_terms: consent,
      });
      track("signup", { canton, from });
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status">
        <h2>{t("signup.checkEmailTitle")}</h2>
        <p>{t("signup.checkEmailBody", { email })}</p>
        <p className="small">{t("signup.checkEmailSignIn")}</p>
        <Link className="btn btn-secondary" to="/login">
          {t("nav.login")}
        </Link>
      </div>
    );
  }

  const mismatch = (error as { code?: string } | null)?.code === "password_mismatch";
  const lang = i18n.language.slice(0, 2);

  const cantonField = (
    <label className="field">
      <span>{t("fields.canton")}</span>
      <select value={canton} onChange={(e) => setCanton(e.target.value)}>
        {CANTONS.map((c) => (
          <option key={c} value={c}>
            {t(`cantons.${c}`)}
          </option>
        ))}
      </select>
      <span className="hint">
        {t("signup.cantonHint")} {t("signup.cantonRest")}
      </span>
    </label>
  );

  return (
    <form className="form" onSubmit={(e) => void submit(e)}>
      <label className="field">
        <span>{t("fields.email")}</span>
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {known === null && cantonField}
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
        <span>
          {t("signup.consent")} <a href={guideUrl("terms", lang)}>{t("footer.terms")}</a>,{" "}
          <a href={guideUrl("privacy", lang)}>{t("footer.privacy")}</a>
        </span>
      </label>
      <details className="signup-more">
        <summary>{t(known === null ? "signup.moreNoCanton" : "signup.more")}</summary>
        <div className="form">
          {known !== null && cantonField}
          <label className="field">
            <span>{t("fields.interfaceLanguage")}</span>
            <select
              value={locale}
              onChange={(e) => {
                const code = e.target.value as LanguageCode;
                setLocale(code);
                switchInterface(code, (lng) => i18n.changeLanguage(lng));
              }}
            >
              {LANGUAGE_CODES.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_ENDONYMS[l]}
                </option>
              ))}
            </select>
            <span className="hint">{t("signup.interfaceLanguageHint")}</span>
          </label>
          <label className="field">
            <span>{t("fields.studyLanguage")}</span>
            <select value={studyLanguage} onChange={(e) => setStudyLanguage(e.target.value)}>
              {STUDY_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {t(`languages.${l}`)}
                </option>
              ))}
            </select>
            <span className="hint">{t("signup.studyLanguageHint")}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={withPassword} onChange={(e) => setWithPassword(e.target.checked)} />
            <span>{t("signup.withPassword")}</span>
          </label>
          <p className="hint">{t("signup.passwordOptionalHint")}</p>
          {withPassword && (
            <>
              <label className="field">
                <span>{t("fields.password")}</span>
                <input
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <span className="hint">{t("fields.passwordHint")}</span>
              </label>
              <label className="field">
                <span>{t("fields.confirmPassword")}</span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            </>
          )}
        </div>
      </details>
      {mismatch ? <div className="alert alert-error">{t("errors.password_mismatch")}</div> : <ErrorText error={error} />}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>
          {submitLabel}
        </button>
        <Link to="/login" className="small">
          {t("signup.haveAccount")}
        </Link>
      </div>
    </form>
  );
}
