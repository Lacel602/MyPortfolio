import { useLocale } from "./locale";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  asset,
  copy,
  mediaFolder,
  studyProjects,
  type Entry,
  type Medium,
} from "./content";
import { AppIcon, Cards, ExternalLinks, Media, routeFor, StoreLink } from "./shared";

const sections = [
  ["overview", "Overview"],
  ["ownership", "What I owned"],
  ["systems", "Key systems"],
  ["architecture", "Architecture and implementation"],
  ["challenges", "Technical challenges and solutions"],
  ["outcomes", "Outcomes"],
] as const;
const dev = import.meta.env.DEV;
const formatMonth = (locale: string) => new Intl.DateTimeFormat(locale, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const monthEn = formatMonth("en");
const monthVi = formatMonth("vi-VN");

function Slot({ label, file, video }: { label: string; file: string; video?: boolean }) {
  if (!dev) return null;
  return (
    <figure className={"slot" + (video ? " slot-video" : "")}>
      <span aria-hidden="true">{video ? "▶" : "◇"}</span>
      <figcaption>
        {label}
        <code>{file}</code>
      </figcaption>
    </figure>
  );
}

function Shot({ item, index }: { item: Medium; index: number }) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  const url = asset(item.path);
  if (!url || failed) return null;
  return (
    <figure className="shot">
      <a href={url} target="_blank" rel="noreferrer" aria-label={t("Open ") + item.alt}>
        <img
          src={url}
          alt={item.alt}
          loading={index < 2 ? "eager" : "lazy"}
          onError={() => setFailed(true)}
        />
      </a>
    </figure>
  );
}

export function Screenshots({ entry, study = false }: { entry: Entry; study?: boolean }) {
  const { t } = useLocale();
  const folder = mediaFolder(entry.slug, study ? "case-studies" : "projects");
  const shots = (entry.media ?? []).filter((item) => item.kind !== "video" && asset(item.path));
  if (study && entry.cover && asset(entry.cover.path)) shots.unshift(entry.cover);
  const slots = study ? 2 : 3;
  return (
    <div className="shots">
      {shots.map((item, i) => <Shot item={item} index={i} key={item.path} />)}
      {Array.from({ length: Math.max(0, slots - shots.length) }, (_, i) => {
        const number = shots.length + i + 1;
        if (!dev && study && !shots.length)
          return <Media key={i} fallback />;
        return (
          <Slot
            key={i}
            label={t("Screenshot ") + number}
            file={folder + "screenshot-" + number + ".webp"}
          />
        );
      })}
    </div>
  );
}

export default function Showcase({ entry }: { entry: Entry }) {
  const { t, vi, cases, projects } = useLocale();
  const location = useLocation();
  const room = location.state?.room;
  const related = cases.filter((record) => studyProjects(record).some(p => p.slug === entry.slug));
  const folder = mediaFolder(entry.slug);
  const media = (entry.media ?? []).filter((item) => asset(item.path));
  const videos = media.filter((item) => item.kind === "video");
  const index = projects.findIndex((record) => record.slug === entry.slug);
  const previous = projects[(index - 1 + projects.length) % projects.length];
  const next = projects[(index + 1) % projects.length];
  const month = vi ? monthVi : monthEn;
  const facts = [
    ["Studio", entry.studio],
    ["Role", entry.role],
    ["Platform", entry.platform],
    ["Engine", entry.engine],
    entry.period
      ? [
          "Period",
          entry.period.map((date) => month.format(new Date(date + "-01"))).join(" – "),
        ]
      : ["Year", entry.year],
    ["Store title", entry.storeName],
  ].filter(([, value]) => copy(value));
  const hasCover = !!asset(entry.cover?.path);
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => {
    // On narrow screens the tab strip scrolls sideways: bring the open project into view.
    const strip = tabs.current;
    const active = strip?.querySelector<HTMLElement>("[aria-current]");
    if (strip && active && strip.scrollWidth > strip.clientWidth)
      strip.scrollLeft =
        active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
  }, [entry.slug]);

  return (
    <main id="main" className="shell detail project">
      <Link
        className="text-link"
        to={room ? "/world?room=" + encodeURIComponent(room) : {
          pathname: "/projects", search: location.state?.projects
        }}
      >
        {room ? t("← Back to village") : t("← All projects")}
      </Link>

      {projects.length > 1 && (
        <nav className="project-tabs" aria-label={t("Projects")} ref={tabs}>
          {projects.map((record) => (
            <Link
              key={record.slug}
              to={routeFor("projects", record.slug)}
              state={location.state}
              aria-current={record.slug === entry.slug ? "page" : undefined}
            >
              <AppIcon entry={record} size="tiny" slot={false} />
              {record.title}
            </Link>
          ))}
        </nav>
      )}

      <section className="project-hero">
        <div>
          <p className="eyebrow">
            {entry.status === "draft" ? t("DRAFT PREVIEW") : t("PROJECT")}
            {copy(entry.genre) && <span className="genre">{entry.genre}</span>}
          </p>
          <div className="title-row">
            <AppIcon entry={entry} />
            <h1>{entry.title}</h1>
          </div>
          {copy(entry.summary) && <p className="lede">{entry.summary}</p>}
          {facts.length > 0 && (
            <dl className="facts">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{t(label!)}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="link-row">
            <StoreLink entry={entry} big />
            <ExternalLinks items={entry.links} />
          </div>
        </div>
        <div className="project-cover">
          {hasCover ? (
            <Media key={entry.slug} item={entry.cover} eager />
          ) : dev ? (
            <Slot label={t("Cover image")} file={folder + "cover.webp"} />
          ) : (
            <Media item={undefined} fallback />
          )}
        </div>
      </section>

      {!!entry.tech?.length && (
        <section className="project-block">
          <p className="eyebrow">{t("TECH STACK")}</p>
          <ul className="chips">
            {entry.tech.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {!!entry.skills?.length && (
        <section className="project-block">
          <p className="eyebrow">{t("SKILLS SHOWCASED")}</p>
          <h2>{t("What this project demonstrates")}</h2>
          <div className="skill-grid">
            {entry.skills.map((skill, i) => (
              <article key={skill.title}>
                <span className="skill-index">{String(i + 1).padStart(2, "0")}</span>
                <h3>{skill.title}</h3>
                <p>{skill.detail}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {(media.length > 0 || dev) && (
        <section className="project-block" aria-labelledby="gallery-title">
          <p className="eyebrow">GAMEPLAY</p>
          <h2 id="gallery-title">{t("Video and screenshots")}</h2>
          <div className="reel">
            {videos.length
              ? videos.map((item) => <Media item={item} key={item.path} />)
              : <Slot label={t("Gameplay video")} file={folder + "gameplay.mp4"} video />}
          </div>
          <Screenshots entry={entry} />
        </section>
      )}

      <div className="detail-copy">
        {sections.map(([key, label]) =>
          copy(entry[key]) ? (
            <section key={key}>
              <h2>{t(label)}</h2>
              <p>{entry[key]}</p>
            </section>
          ) : null,
        )}
      </div>

      {related.length > 0 && (
        <section className="home-section">
          <h2>{t("Related case studies")}</h2>
          <Cards records={related} kind="case-studies" room={room} />
        </section>
      )}

      {projects.length > 1 && (
        <nav className="project-pager" aria-label={t("More projects")}>
          <Link to={routeFor("projects", previous.slug)} state={location.state}>
            <small>{t("Previous")}</small>← {previous.title}
          </Link>
          <Link to={routeFor("projects", next.slug)} state={location.state}>
            <small>{t("Next")}</small>
            {next.title} →
          </Link>
        </nav>
      )}
    </main>
  );
}
