import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  asset,
  copy,
  domains,
  links,
  profile,
  projectYears,
  studyProjects,
  validLink,
  type Entry,
  type Medium,
} from "./content";
export const routeFor = (kind: string, slug: string) => "/" + kind + "/" + slug;
export function Media({
  item,
  fallback = false,
  eager = false,
}: {
  item?: Medium;
  fallback?: boolean;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const url = asset(item?.path);
  if (!item || !url || failed)
    return fallback ? (
      <div className="placeholder" aria-hidden="true">
        <span>◇</span>
      </div>
    ) : null;
  const captions = asset(item.captions);
  return item.kind === "video" ? (
    <video
      controls
      preload="metadata"
      playsInline
      aria-label={item.alt}
      src={url}
      onError={() => setFailed(true)}
    >
      {captions && (
        <track kind="captions" src={captions} srcLang="en" label="English" />
      )}
    </video>
  ) : (
    <img
      src={url}
      alt={item.alt || ""}
      loading={eager ? "eager" : "lazy"}
      onError={() => setFailed(true)}
    />
  );
}

const stores = {
  ios: { name: "App Store", cta: "Download on the App Store" },
  android: { name: "Google Play", cta: "Get it on Google Play" },
};

/** Store link with its status: live, removed from sale (Not available) or awaiting review. */
export function StoreLink({ entry, big }: { entry: Entry; big?: boolean }) {
  const store = entry.store;
  if (!store?.platform || !stores[store.platform])
    return big && import.meta.env.DEV ? (
      <p className="slot-note">
        Store link pending: set <code>store</code> in content/projects/
        {entry.slug}.json
      </p>
    ) : null;
  const { name, cta } = stores[store.platform];
  const status = store.status ?? "live";
  const url = validLink(store.url) ? store.url : null;
  const badge =
    status === "removed" ? (
      <span className="store-badge removed">Not available</span>
    ) : status === "review" ? (
      <span className="store-badge review">In review</span>
    ) : null;
  if (!url)
    return status === "review" ? (
      <span className={"store-row" + (big ? " big" : "")}>
        <span className={big ? "button secondary store pending" : "store-name"}>
          {big && <StoreIcon platform={store.platform} />}
          {name}
        </span>
        {badge}
      </span>
    ) : null;
  return (
    <span className={"store-row" + (big ? " big" : "")}>
      <a
        className={
          big
            ? "button store " + (status === "live" ? "primary" : "secondary")
            : "text-link"
        }
        href={url}
        target="_blank"
        rel="noreferrer"
      >
        {big ? (
          <>
            <StoreIcon platform={store.platform} /> {cta} <span>↗</span>
          </>
        ) : (
          name + " ↗"
        )}
      </a>
      {badge}
    </span>
  );
}

function StoreIcon({ platform }: { platform: "ios" | "android" }) {
  return platform === "android" ? (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d="M5 3l14 9-14 9z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M10 18h4" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** Square app icon, or a dashed 1:1 slot in development when icon.* is missing. */
export function AppIcon({
  entry,
  size = "large",
  slot = true,
}: {
  entry: Entry;
  size?: "large" | "small" | "tiny";
  slot?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const url = asset(entry.icon?.path);
  if (url && !failed)
    return (
      <img
        className={"app-icon " + size}
        src={url}
        alt={entry.icon?.alt || entry.title + " app icon"}
        onError={() => setFailed(true)}
      />
    );
  if (!import.meta.env.DEV || !slot) return null;
  return (
    <span
      className={"app-icon slot-icon " + size}
      title={"assets/projects/" + entry.slug + "/icon.png (1:1)"}
    >
      {size === "large" ? (
        <>
          icon<code>1:1</code>
        </>
      ) : (
        "1:1"
      )}
    </span>
  );
}

export function ExternalLinks({ items }: { items?: typeof links }) {
  return (
    <>
      {items
        ?.filter((item) => copy(item.label) && validLink(item.url))
        .map((item) => (
          <a className="text-link" key={item.url} href={item.url}>
            {item.label} ↗
          </a>
        ))}
    </>
  );
}

export function Cards({
  records,
  kind,
  room,
}: {
  records: Entry[];
  kind: string;
  room?: string;
}) {
  const { search } = useLocation();
  const study = kind === "case-studies";
  return (
    <div className="card-grid">
      {records.map((entry) => (
        <article className={study ? "record study" : "record"} key={entry.slug}>
          <Media
            item={entry.cover?.kind !== "video" && asset(entry.cover?.path)
              ? entry.cover
              : study ? entry.media?.find((item) => item.kind !== "video" && asset(item.path)) : undefined}
            fallback
          />
          <div className="record-body">
            {entry.status === "draft" && (
              <p className="eyebrow">Draft preview</p>
            )}
            <p className="meta">
              {study && entry.order != null && (
                <span className="study-number">{String(entry.order).padStart(2, "0")}</span>
              )}
              {[
                study ? entry.role : projectYears(entry).join("–"),
                entry.platform,
                entry.gameGenre ?? domains.find((domain) => domain.id === entry.domain)?.title,
              ]
                .filter(copy)
                .join(" / ")}
            </p>
            <h3 className={kind === "projects" ? "card-title" : undefined}>
              {kind === "projects" && <AppIcon entry={entry} size="small" />}
              <Link
                to={routeFor(kind, entry.slug)}
                state={room ? { room } : { [kind]: search }}
              >
                {entry.title} ↗
              </Link>
            </h3>
            {copy(entry.summary) && <p>{entry.summary}</p>}
            {kind === "projects" && !!entry.tags?.length && (
              <ul className="chips small" aria-label="Skills">
                {entry.tags.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {study && (
              <small>{studyProjects(entry).map((project) => project.title).join(" · ")}</small>
            )}
            {kind === "projects" && copy(entry.ownership) && (
              <p>{entry.ownership}</p>
            )}
            <div className="link-row">
              {kind === "projects" && <StoreLink entry={entry} />}
              <ExternalLinks items={entry.links} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export function About() {
  const { award } = profile;
  return (
    <div className="about-grid">
      <div className="bio">
        <h3>{profile.fullName} <span>({profile.name})</span></h3>
        <p className="meta">{profile.location}</p>
        {copy(profile.about) && <p>{profile.about}</p>}
        <p>{profile.education}</p>
        <p>{profile.english}</p>
        {validLink(award.url) && (
          <a className="award" href={award.url} target="_blank" rel="noreferrer">
            <span>{award.title}</span>
            Play {award.game} ↗
          </a>
        )}
      </div>
      <div className="experience">
        <h3>Work experience</h3>
        <ol>
          {profile.experience.map((job) => (
            <li key={job.company}>
              <div>
                <strong>{job.company}</strong>
                <span>{job.dates}</span>
              </div>
              <p className="job-role">{job.role}</p>
              {job.detail && <p>{job.detail}</p>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function Contact() {
  const email = profile.email;
  const phone = profile.phone;
  const hasPhone = !!phone && /^0\d{9}$/.test(phone);
  const cv = asset(profile.cv);
  const hasEmail = !!email && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email);
  const hasLinks = links.some(
    (item) => copy(item.label) && validLink(item.url),
  );
  return (
    <div className="link-row contact-links">
      {hasEmail && (
        <a className="button primary" href={"mailto:" + email}>
          {email} ↗
        </a>
      )}
      {hasPhone && (
        <a className="button secondary" href={"tel:+84" + phone.slice(1)}>
          {phone}
        </a>
      )}
      {cv && (
        <a className="button secondary" href={cv} download>
          Download CV ↓
        </a>
      )}
      <ExternalLinks items={links} />
      {!hasEmail && !hasPhone && !cv && !hasLinks && (
        <p className="muted">Contact details haven’t been published yet.</p>
      )}
    </div>
  );
}

export const emptyProjects = "Project write-ups haven’t been published yet.";
export const emptyCases = "Case studies haven’t been published yet.";
export function Missing() {
  return (
    <main id="main" className="shell detail">
      <h1>Page unavailable</h1>
      <Link className="text-link" to="/">
        ← Return to Engineering Lab
      </Link>
    </main>
  );
}
