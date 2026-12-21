import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { travel, useStageFailed, useStageSlot } from "./Stage";

// The world is the game and nothing else: the village fills the window and
// the only page control is the way home. Everything a room holds lives in
// the room itself (books, frames, screens and the ship's crew).
export default function World() {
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
    document.title = "Slime Village — Lacel";
    document.documentElement.classList.add("in-world");
    return () => {
      document.title = "Lacel — Game Engineering Lab";
      document.documentElement.classList.remove("in-world");
    };
  }, []);
  const failed = useStageFailed();
  const slot = useStageSlot("world");
  const home = (
    <a
      className="world-home"
      href="/"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button)
          return;
        event.preventDefault();
        travel(() => navigate("/"));
      }}
    >
      <span aria-hidden="true">←</span> Home
    </a>
  );
  return (
    <main id="main" className="world">
      <h1 className="sr-only">Slime Village</h1>
      {failed ? (
        <div className="world-message">
          <p>
            The 3D village couldn’t load. Everything in it is also on the home
            page.
          </p>
          <div className="actions">
            <Link className="button primary" to="/">
              Open home page
            </Link>
            <button
              className="button secondary"
              onClick={() => window.location.reload()}
            >
              Retry village
            </button>
          </div>
        </div>
      ) : reduced && !allowMotion ? (
        <div className="world-message">
          <p>
            Reduced motion is enabled. The village moves and animates
            throughout.
          </p>
          <div className="actions">
            <Link className="button primary" to="/">
              Open home page
            </Link>
            <button
              className="button secondary"
              onClick={() => setAllowMotion(true)}
            >
              Enable 3D village
            </button>
          </div>
        </div>
      ) : (
        <div className="world-frame" tabIndex={-1} ref={slot} />
      )}
      {home}
    </main>
  );
}
