import { LocaleProvider, useLocale } from "./locale";
import { useEffect, useState, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  asset,
  copy,
  projectYears,
  showDrafts,
  type Entry,
} from "./content";
import {
  Bio,
  Cards,
  Contact,
  emptyCases,
  emptyProjects,
  Experience,
  Icon,
  Media,
  Missing,
  routeFor,
} from "./shared";
import Detail from "./Detail";
import World from "./World";
import Stage, { travel, useStageSlot } from "./Stage";
import "./style.css";
const sections = [
  ["projects", "Projects"],
  ["case-studies", "Case Studies"],
  ["skills", "Skills"],
  ["about", "About"],
  ["contact", "Contact"],
];

function Header() {
  const { t, cases } = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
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
          {menu ? t("Close") : t("Menu")}
        </button>
        <nav
          id="main-nav"
          aria-label={t("Main navigation")}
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
              {t(label)}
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
          onClick={(event) => {
            setMenu(false);
            if (event.button || event.metaKey || event.ctrlKey) return;
            event.preventDefault();
            const to = world ? back : "/world" + (room ? "?room=" + room : "");
            travel(() =>
              navigate(to, {
                state: world
                  ? undefined
                  : {
                      from: location.pathname + location.search + location.hash,
                    },
              }),
            );
          }}
        >
          <span aria-hidden="true">{world ? "←" : "◈"}</span>{" "}
          {world ? t("Engineering Lab") : t("Explore World")}
        </NavLink>
      </div>
    </header>
  );
}

function StudyIndex() {
  const { t, domains, cases } = useLocale();
  const [params] = useSearchParams();
  const filters = [
    { id: "all", title: t("All"), records: cases },
    {
      id: "featured",
      title: t("Featured"),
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
  if (!current) return <p className="empty">{t(emptyCases)}</p>;
  return (
    <>
      <nav
        className="project-tabs study-filters"
        aria-label={t("Case study filters")}
      >
        {filters.map((filter) => (
          <Link
            key={filter.id}
            to={filter.id === "all" ? "/case-studies" : "?topic=" + filter.id}
            aria-current={filter === current ? "page" : undefined}
          >
            <Icon name={filter.id} size={16} />
            {filter.title} · {filter.records.length}
          </Link>
        ))}
      </nav>
      <Cards records={current.records} kind="case-studies" />
    </>
  );
}

function valuesFor(projects: Entry[], key: "platform" | "gameGenre") {
  return [
    ...new Set(projects.map((project) => project[key]).filter(copy)),
  ].sort();
}
const filtersFor = (projects: Entry[]) => [
  {
    key: "year",
    label: "Year",
    options: [...new Set(projects.flatMap(projectYears))].sort().reverse(),
    icon: "year",
  },
  {
    key: "platform",
    label: "Platform",
    options: valuesFor(projects, "platform"),
    icon: "platform",
  },
  {
    key: "gameGenre",
    label: "Genre",
    options: valuesFor(projects, "gameGenre"),
    icon: "gameplay",
  },
] as const;

function FilterLabel({ icon, title }: { icon: string; title: string }) {
  return (
    <span>
      <Icon name={icon} size={16} />
      {title}
    </span>
  );
}

function ProjectIndex() {
  const { t, vi, projects } = useLocale();
  const [params, setParams] = useSearchParams();
  const projectFilters = filtersFor(projects);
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
  if (!projects.length) return <p className="empty">{t(emptyProjects)}</p>;
  return (
    <>
      <div
        className="project-filters"
        role="group"
        aria-label={t("Project filters")}
      >
        {projectFilters.map(({ key, label, options, icon }) => (
          <label key={key}>
            <FilterLabel
              icon={key === "year" ? icon : params.get(key) || icon}
              title={t(label)}
            />
            <select
              value={params.get(key) ?? ""}
              onChange={(e) => update(key, e.target.value)}
            >
              <option value="">
                <Icon name="all" />
                {vi ? "Tất cả" : "All " + label.toLowerCase() + "s"}
              </option>
              {options.map((value) => (
                <option key={value} value={value}>
                  <Icon name={key === "year" ? icon : value} />
                  {value}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          <FilterLabel icon={oldest ? "oldest" : "newest"} title={t("Sort by")} />
          <select
            value={oldest ? "oldest" : ""}
            onChange={(e) => update("sort", e.target.value)}
          >
            <option value="">
              <Icon name="newest" />
              {t("Newest first")}
            </option>
            <option value="oldest">
              <Icon name="oldest" />
              {t("Oldest first")}
            </option>
          </select>
        </label>
      </div>
      <div className="results-row">
        <p className="muted" role="status">
          {records.length} {vi ? "dự án" : records.length === 1 ? "project" : "projects"}
        </p>
        {params.size > 0 && (
          <button className="text-link" onClick={() => setParams({})}>
            {t("Reset filters")}
          </button>
        )}
      </div>
      {records.length ? (
        <Cards records={records} kind="projects" />
      ) : (
        <p className="empty">
          {t("No projects match these filters. Try a different combination.")}
        </p>
      )}
    </>
  );
}

function Collection({ kind }: { kind: "projects" | "case-studies" }) {
  const { t } = useLocale();
  const title = kind === "projects" ? t("All projects") : t("All case studies");
  useEffect(() => {
    document.title = title + " — Lacel";
    return () => {
      document.title = t("Lacel — Game Engineering Lab");
    };
  }, [title]);
  return (
    <main id="main" className="shell detail collection">
      <Link className="text-link" to={"/#" + kind}>
        {t("← Back to home")}
      </Link>
      <h1>{title}</h1>
      {kind === "projects" ? <ProjectIndex /> : <StudyIndex />}
    </main>
  );
}

function featured(entries: Entry[]) {
  const selected = entries.filter((entry) => entry.featured);
  return (selected.length ? selected : entries).slice(0, 3);
}

function Profile() {
  const { t, vi, profile, toggle } = useLocale();
  const cv = asset(profile.cv);
  const slot = useStageSlot("hero");
  const navigate = useNavigate();
  // Clouds roll over the page; the village carries on into the world.
  const explore = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey)
      return;
    event.preventDefault();
    travel(() => navigate("/world", { state: { from: "/" } }));
  };
  return (
    <section className="profile">
      <div className="lake" ref={slot} aria-hidden="true" />
      <Link
        className="button explore"
        to="/world"
        state={{ from: "/" }}
        onClick={explore}
      >
        <Icon name="gameplay" size={24} /> {t("Explore World")}
        <span>3D</span>
      </Link>
      <button className="language-toggle" type="button" onClick={toggle} lang={vi ? "en" : "vi"}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="12" cy="12" r="10" /><ellipse cx="12" cy="12" rx="4.5" ry="10" /><path d="M2 12h20" />
        </svg>
        {vi ? "English" : "Tiếng Việt"}
      </button>
      <img className="avatar" src="/home/slime.webp" alt="" />
      <div className="identity">
        <h1>{profile.fullName}</h1>
        <p>
          {profile.name} · {profile.headline} <span>{profile.location}</span>
        </p>
      </div>
      <div className="profile-actions">
        <Link className="button primary" to="/#contact">
          <Icon name="mail" /> {t("Contact")}
        </Link>
        {cv && (
          <a className="button secondary" href={cv} download>
            <Icon name="download" /> {t("Download CV")}
          </a>
        )}
      </div>
    </section>
  );
}

const homeTabs = [
  ["projects", "Projects"],
  ["case-studies", "Case Studies"],
  ["experience", "Experience"],
  ["about", "About"],
];
function HomeNav() {
  const { t } = useLocale();
  const [active, setActive] = useState("projects");
  useEffect(() => {
    const targets = homeTabs.map(([id]) => document.getElementById(id)!);
    const update = () => {
      let current = targets[0];
      for (const target of targets) {
        if (target.getBoundingClientRect().top <= 110) current = target;
      }
      if (
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1
      )
        current = targets[targets.length - 1];
      setActive(current.id);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <nav className="profile-nav project-tabs" aria-label={t("Main navigation")}>
      {homeTabs.map(([id, label]) => (
        <Link
          key={id}
          to={"/#" + id}
          aria-current={active === id ? "location" : undefined}
        >
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}

const illustrations: Record<string, string> = {
  "kawaii-tower": "/home/kawaii-tower.webp",
  "hyper-ragdoll": "/home/hyper-ragdoll.webp",
  "bike-skate-obby": "/home/bike-skate-obby.webp",
};

function Highlights({ kind }: { kind: "projects" | "case-studies" }) {
  const { t, vi, projects, cases } = useLocale();
  const study = kind === "case-studies";
  const entries = study ? cases : projects;
  return (
    <section className="home-section" id={kind}>
      <div className="section-title">
        <h2>{study ? t("Case studies") : t("Featured projects")}</h2>
        {!!entries.length && (
          <Link className="text-link" to={"/" + kind}>
            {vi ? `Xem cả ${entries.length} ${study ? "bài" : "dự án"}` : `All ${entries.length} ${study ? "studies" : "projects"}`} ↗
          </Link>
        )}
      </div>
      {!entries.length && (
        <p className="empty">{t(study ? emptyCases : emptyProjects)}</p>
      )}
      <div className={study ? "study-list" : "featured-grid"}>
        {featured(entries).map((entry) => (
          <Link
            className="record highlight"
            key={entry.slug}
            to={routeFor(kind, entry.slug)}
          >
            {study ? (
              <span className="category-icon">
                <Icon name={entry.domain ?? "gameplay"} size={25} />
              </span>
            ) : entry.cover?.kind !== "video" && asset(entry.cover?.path) ? (
              <Media item={entry.cover} eager fallback />
            ) : illustrations[entry.slug] ? (
              <img
                src={illustrations[entry.slug]}
                alt={vi ? "Minh họa " + entry.title : entry.title + " concept art"}
              />
            ) : (
              <div className="placeholder">
                <Icon name={entry.gameGenre ?? "gameplay"} size={48} />
              </div>
            )}
            <h3>
              {entry.status === "draft" && t("Draft · ")}
              {entry.title}
            </h3>
            {study ? (
              <span aria-hidden="true">→</span>
            ) : (
              <p>
                {[entry.platform, entry.gameGenre, entry.year]
                  .filter(copy)
                  .join(" · ")}
              </p>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}

function Home() {
  const { t, skills, cases } = useLocale();
  const [params] = useSearchParams();
  useEffect(() => { document.title = t("Lacel — Game Engineering Lab"); }, [t]);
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
    <main id="main" className="home shell">
      <Profile />
      <HomeNav />
      <Highlights kind="projects" />
      <Highlights kind="case-studies" />
      <section className="home-section experience" id="experience">
        <h2>{t("Work experience")}</h2>
        <Experience />
      </section>
      <section className="home-section" id="skills">
        <p className="eyebrow">{t("DISCIPLINES")}</p>
        <h2>{t("Engineering skills")}</h2>
        <div className="skills">
          {skills.map((skill) => (
            <article key={skill.id}>
              <span className="category-icon">
                <Icon name={skill.id} size={22} />
              </span>
              <h3>{skill.title}</h3>
              <p className="skill-terms">{skill.terms}</p>
              <p>{skill.detail}</p>
              {cases.some((study) => study.slug === skill.study) && (
                <Link
                  className="text-link"
                  to={"/case-studies/" + skill.study}
                  aria-label={t("Read case study on ") + skill.title}
                >
                  {t("Read case study →")}
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>
      <section className="home-section" id="about">
        <p className="eyebrow">{t("PROFILE")}</p>
        <h2>{t("About me")}</h2>
        <div className="about-grid">
          <Bio />
        </div>
      </section>
      <section className="home-section" id="contact">
        <p className="eyebrow">{t("CONTACT")}</p>
        <h2>{t("Get in touch")}</h2>
        <Contact />
      </section>
    </main>
  );
}

function App() {
  const { t } = useLocale();
  const { pathname, hash, key } = useLocation();
  // A second click on the same tab should still return to its section.
  const anchorKey = hash && key;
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
  }, [pathname, hash, anchorKey]);

  return (
    <>
      <a className="skip" href="#main">
        {t("Skip to content")}
      </a>
      {pathname !== "/" && pathname !== "/world" && <Header />}
      <Stage />
      {showDrafts && <div className="draft">{t("Local draft preview")}</div>}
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
      <footer hidden={pathname === "/world"}>
        <div className="shell footer">
          <Link className="wordmark" to="/">
            <span className="mark">L</span> LACEL
          </Link>
          <span>{t("GAME ENGINEERING LAB")}</span>
          <Link className="text-link" to="/#contact">
            {t("Contact")} ↗
          </Link>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <LocaleProvider>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </LocaleProvider>,
);
