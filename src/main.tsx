import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import {
  cases,
  copy,
  domains,
  profile,
  projects,
  projectYears,
  showDrafts,
  skills,
  type Entry,
} from "./content";
import {
  About,
  Cards,
  Contact,
  emptyCases,
  emptyProjects,
  Missing,
} from "./shared";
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
              to={
                location.pathname !== "/" &&
                (id === "projects" || id === "case-studies")
                  ? "/" + id
                  : "/#" + id
              }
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
            world
              ? undefined
              : { from: location.pathname + location.search + location.hash }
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

function StudyIndex() {
  const [params] = useSearchParams();
  const filters = [
    { id: "all", title: "All", records: cases },
    {
      id: "featured",
      title: "Featured",
      records: cases.filter((study) => study.featured),
    },
    ...domains.map(({ id, title }) => ({
      id,
      title,
      records: cases.filter((study) => study.domain === id),
    })),
  ].filter((filter) => filter.records.length);
  const current =
    filters.find((filter) => filter.id === params.get("topic")) ?? filters[0];
  if (!current) return <p className="empty">{emptyCases}</p>;
  return (
    <>
      <nav
        className="project-tabs study-filters"
        aria-label="Case study filters"
      >
        {filters.map((filter) => (
          <Link
            key={filter.id}
            to={filter.id === "all" ? "/case-studies" : "?topic=" + filter.id}
            aria-current={filter === current ? "page" : undefined}
          >
            {filter.title} · {filter.records.length}
          </Link>
        ))}
      </nav>
      <Cards records={current.records} kind="case-studies" />
    </>
  );
}

function valuesFor(key: "platform" | "gameGenre") {
  return [
    ...new Set(projects.map((project) => project[key]).filter(copy)),
  ].sort();
}
const projectFilters = [
  {
    key: "year",
    label: "Year",
    options: [...new Set(projects.flatMap(projectYears))].sort().reverse(),
    icon: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18",
  },
  {
    key: "platform",
    label: "Platform",
    options: valuesFor("platform"),
    icon: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm3 17h2",
  },
  {
    key: "gameGenre",
    label: "Genre",
    options: valuesFor("gameGenre"),
    icon: "M7 6h10q3 0 4 5l1 5q0 4-3 2l-3-3H8l-3 3q-3 2-3-2l1-5q1-5 4-5Zm-1 5h4M8 9v4m7-1h.1M18 10h.1",
  },
] as const;

function FilterLabel({ icon, title }: { icon: string; title: string }) {
  return (
    <span>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={icon} />
      </svg>
      {title}
    </span>
  );
}

function ProjectIndex() {
  const [params, setParams] = useSearchParams();
  const oldest = params.get("sort") === "oldest";
  const records = projects
    .filter((project) =>
      projectFilters.every(({ key }) => {
        const value = params.get(key);
        if (!value) return true;
        return key === "year"
          ? projectYears(project).includes(value)
          : project[key] === value;
      }),
    )
    .sort((a, b) => {
      const dateA = a.period?.[1] ?? (a.year && a.year + "-12");
      const dateB = b.period?.[1] ?? (b.year && b.year + "-12");
      if (!dateA || !dateB) return Number(!!dateB) - Number(!!dateA);
      return dateB.localeCompare(dateA) * (oldest ? -1 : 1);
    });
  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }
  if (!projects.length) return <p className="empty">{emptyProjects}</p>;
  return (
    <>
      <div
        className="project-filters"
        role="group"
        aria-label="Project filters"
      >
        {projectFilters.map(({ key, label, options, icon }) => (
          <label key={key}>
            <FilterLabel icon={icon} title={label} />
            <select
              value={params.get(key) ?? ""}
              onChange={(e) => update(key, e.target.value)}
            >
              <option value="">All {label.toLowerCase()}s</option>
              {options.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          <FilterLabel
            icon="M7 20V4L3 8m4-4 4 4m6-4v16l-4-4m4 4 4-4"
            title="Sort by"
          />
          <select
            value={oldest ? "oldest" : ""}
            onChange={(e) => update("sort", e.target.value)}
          >
            <option value="">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>
      <div className="results-row">
        <p className="muted" role="status">
          {records.length} {records.length === 1 ? "project" : "projects"}
        </p>
        {params.size > 0 && (
          <button className="text-link" onClick={() => setParams({})}>
            Reset filters
          </button>
        )}
      </div>
      {records.length ? (
        <Cards records={records} kind="projects" />
      ) : (
        <p className="empty">
          No projects match these filters. Try a different combination.
        </p>
      )}
    </>
  );
}

function Collection({ kind }: { kind: "projects" | "case-studies" }) {
  const title = kind === "projects" ? "All projects" : "All case studies";
  useEffect(() => {
    document.title = title + " — Lacel";
    return () => {
      document.title = "Lacel — Game Engineering Lab";
    };
  }, [title]);
  return (
    <main id="main" className="shell detail collection">
      <Link className="text-link" to={"/#" + kind}>
        ← Back to home
      </Link>
      <h1>{title}</h1>
      {kind === "projects" ? <ProjectIndex /> : <StudyIndex />}
    </main>
  );
}

function featured(entries: Entry[]) {
  const selected = entries.filter((entry) => entry.featured);
  return (selected.length ? selected : entries).slice(0, 6);
}

function Home() {
  const [params] = useSearchParams();
  const legacyTopic = params.get("studies");
  if (legacyTopic)
    return (
      <Navigate
        replace
        to={
          legacyTopic === "all"
            ? "/case-studies"
            : "/case-studies?topic=" + encodeURIComponent(legacyTopic)
        }
      />
    );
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
          <>
            <Cards records={featured(projects)} kind="projects" />
            <Link className="button secondary view-all" to="/projects">
              View all projects <span aria-hidden="true">→</span>
            </Link>
          </>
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
          <>
            <Cards records={featured(cases)} kind="case-studies" />
            <Link className="button secondary view-all" to="/case-studies">
              View all case studies <span aria-hidden="true">→</span>
            </Link>
          </>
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
          {skills.map((skill) => (
            <article key={skill.id}>
              <span className="skill-icon" aria-hidden="true">
                {skill.icon}
              </span>
              <h3>{skill.title}</h3>
              <p className="skill-terms">{skill.terms}</p>
              <p>{skill.detail}</p>
              {cases.some((study) => study.slug === skill.study) && (
                <Link
                  className="text-link"
                  to={"/case-studies/" + skill.study}
                  aria-label={"Read case study on " + skill.title}
                >
                  Read case study →
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>
      <section className="home-section" id="about">
        <p className="eyebrow">PROFILE</p>
        <h2>About me</h2>
        <About />
      </section>
      <section className="home-section" id="contact">
        <p className="eyebrow">CONTACT</p>
        <h2>Get in touch</h2>
        <Contact />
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
        <Route path="/projects" element={<Collection kind="projects" />} />
        <Route
          path="/case-studies"
          element={<Collection kind="case-studies" />}
        />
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
