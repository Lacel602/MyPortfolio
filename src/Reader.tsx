import { useLocale, type Translate } from "./locale";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { copy, projectYears, studyProjects, type Entry } from "./content";
import { About, Contact, Icon, StoreLink, routeFor } from "./shared";
import { travel } from "./Stage";
import { sound } from "./audio";
import { artFor, read, useReading } from "./roomView";

/*
 * What you open in a room, drawn in the page rather than in WebGL so the text
 * stays sharp: a project book whose pages turn, a case study in its frame or
 * on its screen, and the captain's letter on the ship.
 */
type Page = { figure?: ReactNode; body: ReactNode; key: string };

const hue = (slug: string) => [...slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 11);

function Plate({ entry, label, iconName }: { entry: Entry; label?: string; iconName: string }) {
  const h = hue(entry.slug);
  return (
    <div
      className="plate"
      style={{ background: `radial-gradient(circle at 50% 38%, hsl(${h} 70% 72%), hsl(${h} 55% 38%) 62%, hsl(${(h + 40) % 360} 50% 20%))` }}
    >
      <Icon name={iconName} size={86} />
      {label && <span>{label}</span>}
    </div>
  );
}
function Figure({ entry, label, crop, iconName }: { entry: Entry; label?: string; crop?: string; iconName: string }) {
  const art = artFor(entry);
  if (!art) return <Plate entry={entry} label={label} iconName={iconName} />;
  return (
    <figure className="figure">
      <img src={art} alt="" style={crop ? { transformOrigin: crop, transform: "scale(1.8)" } : undefined} />
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}
const paragraphs = (text?: string) =>
  copy(text)
    ? text
        .split(/\n+/)
        .filter(Boolean)
        .map((line, i) =>
          line.startsWith("•") ? (
            <p key={i} className="bullet">
              {line.slice(1).trim()}
            </p>
          ) : (
            <p key={i}>{line}</p>
          ),
        )
    : null;

function useWriteup(kind: string, slug: string) {
  const { t } = useLocale();
  const navigate = useNavigate();
  return (
    <a
      className="writeup"
      href={routeFor(kind, slug)}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
        event.preventDefault();
        const room = new URLSearchParams(location.search).get("room") ?? undefined;
        travel(() => {
          read(null);
          navigate(routeFor(kind, slug), { state: { room } });
        });
      }}
    >
      {t("Read the full write-up ↗")}
    </a>
  );
}

function projectPages(entry: Entry, writeup: ReactNode, t: Translate): Page[] {
  const genre = entry.gameGenre ?? "gameplay";
  const years = projectYears(entry).join("–");
  const pages: Page[] = [
    {
      key: "cover",
      figure: <Figure entry={entry} iconName={genre} />,
      body: (
        <>
          <p className="eyebrow">{[entry.studio, years].filter(Boolean).join(" · ")}</p>
          <h2>{entry.title}</h2>
          <p className="kind">{entry.genre ?? entry.gameGenre}</p>
        </>
      ),
    },
    {
      key: "summary",
      figure: <Figure entry={entry} iconName={entry.platform ?? "platform"} label={t("At a glance")} crop="20% 30%" />,
      body: (
        <>
          <dl className="book-facts">
            {(
              [
                ["Role", entry.role],
                ["Platform", entry.platform],
                ["Engine", entry.engine],
                ["Years", years],
              ] as [string, string | undefined][]
            )
              .filter(([, v]) => copy(v))
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>
          <p>{entry.summary}</p>
          {entry.store && <StoreLink entry={entry} />}
        </>
      ),
    },
  ];
  const sections: [string, string | undefined, string, string][] = [
    ["Overview", entry.overview, "gameplay", "50% 50%"],
    ["What I built", entry.systems, "tools", "80% 40%"],
    ["Hard parts", entry.challenges, "physics", "30% 70%"],
    ["Outcome", entry.outcomes, "featured", "60% 20%"],
  ];
  for (const [title, text, iconName, crop] of sections)
    if (copy(text))
      pages.push({
        key: title,
        figure: <Figure entry={entry} iconName={iconName} label={t(title)} crop={crop} />,
        body: (
          <>
            <h3>{t(title)}</h3>
            {paragraphs(text)}
          </>
        ),
      });
  pages.push({
    key: "end",
    figure: <Figure entry={entry} iconName="rendering" label={t("Tech")} crop="70% 70%" />,
    body: (
      <>
        <h3>{t("Tools on the bench")}</h3>
        {!!(entry.tech ?? entry.tags)?.length && (
          <ul className="chips small">
            {(entry.tech ?? entry.tags)!.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        {writeup}
      </>
    ),
  });
  if (pages.length % 2) pages.push({ key: "blank", body: <p className="fin">❦</p> });
  return pages;
}

function studyPages(entry: Entry, writeup: ReactNode, t: Translate, domain?: string): Page[] {
  const icon = entry.domain ?? "gameplay";
  const pages: Page[] = [
    {
      key: "cover",
      figure: <Plate entry={entry} iconName={icon} label={domain} />,
      body: (
        <>
          <p className="eyebrow">
            {t("No. ")}{String(entry.order ?? 0).padStart(2, "0")} · {studyProjects(entry).map((p) => p.title).join(" · ")}
          </p>
          <h2>{entry.title}</h2>
          <p>{entry.summary}</p>
        </>
      ),
    },
  ];
  const metrics = entry.metrics?.filter((m) => m.ownerValidated !== false) ?? [];
  const groups: [string, string, [string, string | undefined][]][] = [
    ["The problem", "physics", [["Problem", entry.problem], ["Constraints", entry.constraints], ["Diagnosis", entry.diagnosis]]],
    ["The fix", "tools", [["Solution", entry.solution], ["How it works", entry.implementation], ["Code", entry.code]]],
    ["The result", "featured", [["Trade-offs", entry.tradeoffs], ["Checking it", entry.validation], ["Lessons", entry.lessons]]],
  ];
  groups.forEach(([label, iconName, sections], i) => {
    const filled = sections.filter(([, text]) => copy(text));
    const last = i === groups.length - 1;
    if (!filled.length && !last) return;
    pages.push({
      key: label,
      figure: <Plate entry={{ ...entry, slug: entry.slug + i }} iconName={iconName} label={t(label)} />,
      body: (
        <>
          {filled.map(([title, text]) => (
            <section key={title}>
              <h3>{t(title)}</h3>
              {paragraphs(text)}
            </section>
          ))}
          {last && !!metrics.length && (
            <ul className="metrics">
              {metrics.map((m) => (
                <li key={m.label}>
                  <strong>
                    {m.baseline} → {m.final} {m.unit}
                  </strong>
                  <span>{m.label}</span>
                </li>
              ))}
            </ul>
          )}
          {last && writeup}
        </>
      ),
    });
  });
  return pages;
}

const narrowQuery = "(max-width: 760px)";
function useNarrow() {
  const [narrow, setNarrow] = useState(() => matchMedia(narrowQuery).matches);
  useEffect(() => {
    const m = matchMedia(narrowQuery);
    const update = () => setNarrow(m.matches);
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return narrow;
}

export default function Reader() {
  const reading = useReading();
  if (!reading) return null;
  if (reading.kind === "about") return <Letter />;
  return <Opened key={reading.entry.slug} entry={reading.entry} kind={reading.kind} look={reading.kind === "study" ? reading.look : "book"} />;
}

function Shell({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, []);
  return (
    <div className={"reader " + className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={dialog}>
      <div className="reader-scrim" onClick={() => read(null)} />
      {children}
      <button className="reader-close" aria-label={t("Close")} onClick={() => read(null)}>
        ✕
      </button>
    </div>
  );
}

function Opened({ entry, kind, look }: { entry: Entry; kind: "project" | "study"; look: "book" | "frame" | "screen" }) {
  const { t, domains } = useLocale();
  const writeup = useWriteup(kind === "project" ? "projects" : "case-studies", entry.slug);
  const pages = useMemo(() => (kind === "project" ? projectPages(entry, writeup, t) : studyPages(entry, writeup, t, domains.find(d => d.id === entry.domain)?.title)), [entry, kind, writeup, t, domains]);
  const narrow = useNarrow();
  const book = look === "book" && !narrow;
  const per = book ? 2 : 1;
  const count = Math.ceil(pages.length / per);
  const [at, setAt] = useState(0);
  const [turn, setTurn] = useState<null | { dir: 1 | -1; to: number }>(null);
  const go = (dir: 1 | -1) => {
    const to = at + dir;
    if (turn || to < 0 || to >= count) return;
    sound.pageChange();
    if (!book) return setAt(to);
    setTurn({ dir, to });
  };
  useEffect(() => {
    if (!turn) return;
    const timer = window.setTimeout(() => {
      setAt(turn.to);
      setTurn(null);
    }, 720);
    return () => clearTimeout(timer);
  }, [turn]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const face = (page?: Page, side = "") =>
    page ? (
      <div className={"page " + side}>
        {page.figure}
        <div className="page-body">{page.body}</div>
      </div>
    ) : (
      <div className={"page blank " + side} />
    );
  let content: ReactNode;
  if (book) {
    const spread = (i: number) => [pages[i * 2], pages[i * 2 + 1]] as const;
    const [curL, curR] = spread(at);
    if (turn) {
      const [nextL, nextR] = spread(turn.to);
      const forward = turn.dir > 0;
      content = (
        <div className="spread">
          {face(forward ? curL : nextL, "left")}
          {face(forward ? nextR : curR, "right")}
          <div className={"leaf " + (forward ? "forward" : "backward")}>
            <div className="leaf-front">{face(forward ? curR : nextR, "right")}</div>
            <div className="leaf-back">{face(forward ? nextL : curL, "left")}</div>
          </div>
        </div>
      );
    } else
      content = (
        <div className="spread">
          {face(curL, "left")}
          {face(curR, "right")}
        </div>
      );
  } else
    content = (
      <div className="sheet" key={at}>
        {face(pages[at])}
      </div>
    );

  return (
    <Shell className={"look-" + look} label={entry.title}>
      <div className={look === "book" ? "book" : look === "frame" ? "gilt" : "monitor"}>
        {content}
        {look === "screen" && <div className="scanlines" aria-hidden="true" />}
      </div>
      <nav className="reader-nav">
        <button onClick={() => go(-1)} disabled={at === 0 || !!turn} aria-label={t("Previous page")}>
          ←
        </button>
        <span>
          {at + 1} / {count}
        </span>
        <button onClick={() => go(1)} disabled={at === count - 1 || !!turn} aria-label={t("Next page")}>
          →
        </button>
      </nav>
    </Shell>
  );
}

function Letter() {
  const { t } = useLocale();
  return (
    <Shell className="look-letter" label={t("About Lacel")}>
      <div className="parchment">
        <About />
        <h3>{t("Send word")}</h3>
        <Contact />
      </div>
    </Shell>
  );
}
