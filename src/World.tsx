import { useLocale } from "./locale";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useRoom } from "./rooms";
import { stepBack, resetExhibits } from "./roomView";
import { Icon } from "./shared";
import { travel, useStageFailed, useStageSlot } from "./Stage";

export default function World() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const [allowMotion, setAllowMotion] = useState(false);
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    document.title = t("Slime Village — Lacel");
    document.documentElement.classList.add("in-world");
    return () => {
      document.title = t("Lacel — Game Engineering Lab");
      document.documentElement.classList.remove("in-world");
    };
  }, []);
  const failed = useStageFailed();
  const slot = useStageSlot("world");
  const { active, select } = useRoom();
  const from = useLocation().state?.from;
  const leaveRoom = () => {
    resetExhibits();
    select();
  };
  const back = () => {
    if (active) {
      if (!stepBack()) leaveRoom();
      return;
    }
    const previous = typeof from === "string" && /^\/(?!\/)/.test(from) ? from : "/";
    travel(() => navigate(previous));
  };
  return (
    <main id="main" className="world">
      <h1 className="sr-only">{t("Slime Village")}</h1>
      {failed ? (
        <div className="world-message">
          <p>
            {t("The 3D village couldn’t load. Everything in it is also on the home page.")}
          </p>
          <div className="actions">
            <Link className="button primary" to="/">
              {t("Open home page")}
            </Link>
            <button
              className="button secondary"
              onClick={() => window.location.reload()}
            >
              {t("Retry village")}
            </button>
          </div>
        </div>
      ) : reduced && !allowMotion ? (
        <div className="world-message">
          <p>
            {t("Reduced motion is enabled. The village moves and animates throughout.")}
          </p>
          <div className="actions">
            <Link className="button primary" to="/">
              {t("Open home page")}
            </Link>
            <button
              className="button secondary"
              onClick={() => setAllowMotion(true)}
            >
              {t("Enable 3D village")}
            </button>
          </div>
        </div>
      ) : (
        <div className="world-frame" tabIndex={-1} ref={slot} />
      )}
      <nav className="world-navigation" aria-label={t("World navigation")}>
        <button onClick={back}>
          <span aria-hidden="true">←</span> {t("Back")}
        </button>
        {active && (
          <button className="village-link" onClick={leaveRoom} title={t("Return to village")}>
            <Icon name="village" size={20} /> {t("Village")}
          </button>
        )}
      </nav>
    </main>
  );
}
