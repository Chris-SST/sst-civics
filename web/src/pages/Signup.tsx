import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { CANTONS } from "../api";
import { BUY_AFTER_SIGNUP } from "../components/PassBar";
import SignupForm from "../components/SignupForm";

export default function Signup() {
  const { t } = useTranslation();
  // Came from the Viapunt Pass bar: the learner home opens the pass once the account exists.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("pass") !== "1") return;
    try {
      localStorage.setItem(BUY_AFTER_SIGNUP, "1");
    } catch {
      /* storage unavailable */
    }
  }, []);
  const c = new URLSearchParams(window.location.search).get("canton");
  const canton = c && (CANTONS as readonly string[]).includes(c) ? c : null;

  return (
    <div className="card narrow">
      <h1>{t("signup.title")}</h1>
      <p>{t("signup.benefits")}</p>
      <SignupForm canton={canton} submitLabel={t("signup.submit")} from="page" />
    </div>
  );
}
