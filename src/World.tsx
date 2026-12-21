import { Link, useLocation } from "react-router-dom";
import { cases, domains, projects } from "./content";
import { About, Cards, Contact, emptyCases, emptyProjects } from "./shared";
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useSearchParams } from "react-router-dom";
const Campus = lazy(() => import("./Campus"));
const rooms = [
  { id: "studio", name: "Game Studio", domain: "gameplay" },
  { id: "optimization", name: "Optimization Center", domain: "optimization" },
  { id: "rendering", name: "Rendering Lab", domain: "rendering" },
  { id: "physics", name: "Physics & AI Lab", domain: "physics" },
  { id: "liveops", name: "LiveOps Hub", domain: "liveops" },
  { id: "contact", name: "About / Contact", domain: "contact" },
];

class WorldBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function World() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();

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
  const room = rooms.find((item) => item.id === params.get("room"));
  const active = room?.id;
  const select = (id?: string) => {
    if (id && id === active) {
      document
        .querySelector<HTMLElement>(".world-panel")
        ?.focus({ preventScroll: true });
      return;
    }
    setParams(id ? { room: id } : {}, { replace: true, state: location.state });
  };
  useEffect(() => {
    // Keep the canvas in view so the walk-in camera move stays visible.
    if (active)
      document
        .querySelector<HTMLElement>(".world-panel")
        ?.focus({ preventScroll: true });
    else if (location.search === "")
      document
        .querySelector<HTMLElement>(".world-frame")
        ?.focus({ preventScroll: true });
  }, [active]);
  const fallback = (
    <div className="world-message">
      <p>
        The 3D village couldn’t load. All sections are available in the
        Engineering Lab.
      </p>
      <div className="actions">
        <Link className="button primary" to="/">
          Open Engineering Lab
        </Link>
        <button
          className="button secondary"
          onClick={() => window.location.reload()}
        >
          Retry village
        </button>
      </div>
    </div>
  );
  const discipline = domains.find((item) => item.id === room?.domain);
  const studies = cases.filter((entry) => entry.domain === room?.domain);
  return (
    <main id="main" className="shell world">
      <p className="eyebrow">
        <span className="signal" /> INTERACTIVE WORLD
      </p>
      <h1>Slime Village</h1>
      <p className="muted">
        Tap the ground or use WASD / arrow keys to hop around (Shift to run,
        Space to jump). Tap a building or press E at its door to step inside.
      </p>
      <div className="world-frame" tabIndex={-1}>
        {reduced && !allowMotion ? (
          <div className="world-message">
            <p>
              Reduced motion is enabled. Browse the village directory or open
              the Engineering Lab.
            </p>
            <div className="actions">
              <Link className="button primary" to="/">
                Open Engineering Lab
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
          <WorldBoundary fallback={fallback}>
            <Suspense
              fallback={
                <div className="world-message" role="status">
                  Loading village… <progress aria-label="Loading village" />
                </div>
              }
            >
              <Campus active={active} onSelect={select} rooms={rooms} />
            </Suspense>
          </WorldBoundary>
        )}
      </div>
      <nav className="directory" aria-label="Village directory">
        {rooms.map((item) => (
          <button
            key={item.id}
            className="button secondary"
            aria-pressed={active === item.id}
            onClick={() => select(item.id)}
          >
            {item.name}
          </button>
        ))}
      </nav>
      {room && (
        <section className="world-panel" tabIndex={-1} aria-label={room.name}>
          <div className="panel-title">
            <h2>{room.name}</h2>
            <button className="button secondary" onClick={() => select()}>
              Back to map
            </button>
          </div>
          {discipline && <p>{discipline.terms}</p>}
          {active === "contact" ? (
            <>
              <About />
              <Contact />
            </>
          ) : (
            <>
              {active === "studio" &&
                (projects.length ? (
                  <Cards records={projects} kind="projects" room={active} />
                ) : (
                  <p className="muted">{emptyProjects}</p>
                ))}
              {active === "studio" && studies.length > 0 && (
                <h3>Gameplay case studies</h3>
              )}
              {studies.length ? (
                <Cards records={studies} kind="case-studies" room={active} />
              ) : (
                active !== "studio" && <p className="muted">{emptyCases}</p>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
