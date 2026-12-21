import { Link, useLocation } from "react-router-dom";
import { cases, copy, domains, profile, projects } from "./content";
import { Cards, Contact, emptyCases, emptyProjects } from "./shared";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { showDrafts } from "./content";
import { Missing } from "./shared";
import Detail from "./Detail";
import World from "./World";
import "./style.css";
const sections = [
  ["projects", "Projects"],
  ["case-studies", "Case Studies"],
  ["skills", "Skills"],
  ["about", "About"],
  ["contact", "Contact"],
];

function Header() {
  const location = useLocation();
  const [menu, setMenu] = useState(false);
  const world = location.pathname === "/world";
  const current = location.hash.slice(1) || location.pathname.split("/")[1];
  const selected = cases.find(
    (item) => location.pathname === "/case-studies/" + item.slug,
  );
  const room =
    current === "projects"
      ? "studio"
      : current === "case-studies"
        ? selected?.domain === "gameplay"
          ? "studio"
          : selected?.domain || "optimization"
        : current === "skills"
          ? "rendering"
          : ["about", "contact"].includes(current)
            ? "contact"
            : "";
  const from = location.state?.from;
  const currentRoom = new URLSearchParams(location.search).get("room");
  const back =
    typeof from === "string" &&
    (from !== "/" || !currentRoom) &&
    /^\/(?!\/)/.test(from)
      ? from
      : currentRoom
        ? "/#" +
          (currentRoom === "studio"
            ? "projects"
            : currentRoom === "contact"
              ? "contact"
              : "case-studies")
        : "/";
  return (
    <header>
      <div className="shell nav">
        <Link to="/" className="wordmark" onClick={() => setMenu(false)}>
          <span className="mark">L</span> LACEL
        </Link>
        <button
          className="menu"
          aria-expanded={menu}
          aria-controls="main-nav"
          onClick={() => setMenu(!menu)}
        >
          {menu ? "Close" : "Menu"}
        </button>
        <nav
          id="main-nav"
          aria-label="Main navigation"
          className={menu ? "open" : ""}
        >
          {sections.map(([id, label]) => (
            <Link
              key={id}
              to={"/#" + id}
              aria-current={current === id ? "location" : undefined}
              onClick={() => setMenu(false)}
            >
              {label}
            </Link>
          ))}
        </nav>
        <NavLink
          className="switch"
          to={world ? back : "/world" + (room ? "?room=" + room : "")}
          state={
            world ? undefined : { from: location.pathname + location.hash }
          }
          onClick={() => setMenu(false)}
        >
          <span aria-hidden="true">{world ? "←" : "◈"}</span>{" "}
          {world ? "Engineering Lab" : "Explore World"}
        </NavLink>
      </div>
    </header>
  );
}

function Home() {
  return (
    <main id="main" className="shell">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="signal" /> GAME ENGINEERING LAB
          </p>
          <h1>
            {profile.headline === "Unity Game Developer" ? (
              <>
                Unity Game
                <br />
                <span>Developer.</span>
              </>
            ) : (
              profile.headline
            )}
          </h1>
          <p className="lede">{profile.summary}</p>
          <div className="actions">
            <Link className="button primary" to="/#projects">
              View projects <span>↘</span>
            </Link>
            <Link
              className="button secondary"
              to="/world"
              state={{ from: "/" }}
            >
              <span className="accent">◈</span> Explore 3D world
            </Link>
          </div>
        </div>
        <Link className="hero-art" to="/world" state={{ from: "/" }}>
          <img
            src="/campus.jpg"
            alt="Blue slime with a green sprout in a village of colorful cottages"
          />
          <div className="preview-label">
            <span>Slime Village</span>
            <span>Explore in 3D ↗</span>
          </div>
        </Link>
      </section>
      <div className="discipline-strip">
        <span>UNITY</span>
        <span>GAMEPLAY SYSTEMS</span>
        <span>MOBILE PERFORMANCE</span>
        <span>RENDERING</span>
        <span>LIVE OPERATIONS</span>
      </div>
      <section className="home-section" id="projects">
        <p className="eyebrow">PROJECT PORTFOLIO</p>
        <h2>Selected projects</h2>
        {projects.length ? (
          <Cards records={projects} kind="projects" />
        ) : (
          <div className="empty">
            <span aria-hidden="true">◇</span>
            {emptyProjects}
          </div>
        )}
      </section>
      <section className="home-section" id="case-studies">
        <p className="eyebrow">TECHNICAL WRITE-UPS</p>
        <h2>Engineering case studies</h2>
        {cases.length ? (
          <Cards records={cases} kind="case-studies" />
        ) : (
          <div className="empty">
            <span aria-hidden="true">⌁</span>
            {emptyCases}
          </div>
        )}
      </section>
      <section className="home-section" id="skills">
        <p className="eyebrow">DISCIPLINES</p>
        <h2>Engineering skills</h2>
        <div className="skills">
          {domains.map((domain) => (
            <article key={domain.id}>
              <span className="skill-icon" aria-hidden="true">
                {domain.icon}
              </span>
              <h3>{domain.title}</h3>
              <p>{domain.terms}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="home-section about-grid" id="about">
        <div>
          <p className="eyebrow">PROFILE</p>
          <h2>About Lacel</h2>
          {copy(profile.about) && <p className="muted">{profile.about}</p>}
        </div>
        <div id="contact">
          <p className="eyebrow">CONTACT</p>
          <h2>Get in touch</h2>
          <Contact />
        </div>
      </section>
    </main>
  );
}

function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      target?.scrollIntoView();
      target?.setAttribute("tabindex", "-1");
      target?.focus({ preventScroll: true });
    } else if (
      pathname !== "/world" ||
      !new URLSearchParams(window.location.search).has("room")
    )
      window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header />
      {showDrafts && <div className="draft">Local draft preview</div>}
      <Routes>
        <Route index element={<Home />} />
        <Route path="/projects/:slug" element={<Detail kind="projects" />} />
        <Route
          path="/case-studies/:slug"
          element={<Detail kind="case-studies" />}
        />
        <Route path="/world" element={<World />} />
        <Route path="*" element={<Missing />} />
      </Routes>
      <footer>
        <div className="shell footer">
          <Link className="wordmark" to="/">
            <span className="mark">L</span> LACEL
          </Link>
          <span>GAME ENGINEERING LAB</span>
          <Link className="text-link" to="/#contact">
            Contact ↗
          </Link>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
