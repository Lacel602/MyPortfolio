import { useLocale } from "./locale";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  asset,
  copy,
  links,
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

export const icons: Record<string, string> = {
  iOS: "M17.3 1.3c.1 1.35-.48 2.77-1.34 3.78-.87 1.01-2.2 1.79-3.56 1.68-.13-1.28.47-2.68 1.31-3.64.87-1 2.34-1.75 3.59-1.82ZM20.8 8.62a4.93 4.93 0 0 0-2.44 4.2c0 2.1 1.26 3.75 3.02 4.51-.42 1.26-1.03 2.36-1.9 3.55-1.01 1.39-1.98 2.36-3.43 2.32-1.35-.04-1.84-.86-3.54-.86-1.72 0-2.27.82-3.57.86-1.4.05-2.48-1.13-3.48-2.52C2.72 16.84 1.6 11.1 4.8 8.07a5.4 5.4 0 0 1 3.72-1.48c1.47 0 2.93.97 3.87.97.89 0 2.64-1.1 4.38-1.01a5.24 5.24 0 0 1 4.03 2.07Z",
  Android: "M3 2.7v18.6l9.35-9.3ZM4.1 1.8l10 5.45 2.05 1.12-2.88 2.77ZM4.1 22.2l12.05-6.57-2.88-2.77ZM14.2 12l3.12-3.02 3.65 2a1.15 1.15 0 0 1 0 2.04l-3.65 2Z",
  village: "M2 11 9 4l7 7M4 9v11h10V9M8 20v-6h3v6M13 6l3-3 6 6m-2-2v11h-3",
  year: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18",
  platform: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm3 17h2",
  gameplay: "M7 6h10q3 0 4 5l1 5q0 4-3 2l-3-3H8l-3 3q-3 2-3-2l1-5q1-5 4-5Zm-1 5h4M8 9v4m7-1h.1M18 10h.1",
  newest: "M4 6h10M4 11h7M4 16h4M17 4v16l-4-4m4 4 4-4",
  oldest: "M4 18h10M4 13h7M4 8h4M17 20V4l-4 4m4-4 4 4",
  Obby: "M2 20h20V9h-6v4h-6v4H2zM16 9V2l6 2.5L16 7",
  Party: "m3 21 4-14 10 10-14 4Zm3-10 7 7m-8-3 4 4M11 6q3 0 3-4m2 7 3-3m-1 7q1-3 4-2M8 3h.1M21 16h.1",
  "Physics sandbox": "m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10L3 7m9 5 9-5m-9 5v10M7.5 4.5l9 5",
  Puzzle: "M3 5h6a3 3 0 1 1 6 0h5v5a3 3 0 1 0 0 6v5h-6a3 3 0 1 0-6 0H3v-6a3 3 0 1 0 0-6Z",
  Simulator: "M4 3v5m0 6v7M12 3v10m0 6v2M20 3v2m0 6v10M1.5 11a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M9.5 16a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M17.5 8a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  all: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  featured: "m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z",
  optimization: "M3 18a10 10 0 1 1 18 0H3ZM12 15l5-6M6 12l1 1m5-6v1",
  rendering: "m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5",
  physics: "M3 3a12.7 4.6 45 1 0 18 18A12.7 4.6 45 1 0 3 3Zm0 18A12.7 4.6 -45 1 0 21 3 12.7 4.6 -45 1 0 3 21Zm9-9h.1",
  liveops: "M2 12h5l3-8 4 16 3-8h5",
  tools: "m7 7-5 5 5 5m10-10 5 5-5 5m-3-14-4 18",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  phone: "M4 3h4l2 5-3 2a15 15 0 0 0 7 7l2-3 5 2v4q0 2-3 1A19 19 0 0 1 3 6q-.5-3 1-3Z",
  download: "M12 3v12l-5-5m5 5 5-5M4 15v5h16v-5",
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const solid = name === "iOS" || name === "Android";
  return (
    <svg className="ui-icon" aria-hidden="true" viewBox="0 0 24 24"
      width={size} height={size} fill={solid ? "currentColor" : "none"}
      stroke={solid ? "none" : "currentColor"} strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name] ?? icons.gameplay} />
    </svg>
  );
}

const stores = {
  ios: { name: "App Store", cta: "Download on the App Store" },
  android: { name: "Google Play", cta: "Get it on Google Play" },
};

/** Store link with its status: live, removed from sale (Not available) or awaiting review. */
export function StoreLink({ entry, big }: { entry: Entry; big?: boolean }) {
  const { t, vi } = useLocale();
  const store = entry.store;
  if (!store?.platform || !stores[store.platform])
    return big && import.meta.env.DEV ? (
      <p className="slot-note">
        {vi ? "Chưa có liên kết cửa hàng. Hãy thêm " : "Store link pending. Set "}<code>store</code> {vi ? "trong" : "in"} content/projects/
        {entry.slug}.json
      </p>
    ) : null;
  const { name, cta } = stores[store.platform];
  const logo = <Icon name={store.platform === "ios" ? "iOS" : "Android"} size={20} />;
  const status = store.status ?? "live";
  const url = validLink(store.url) ? store.url : null;
  const badge =
    status === "removed" ? (
      <span className="store-badge removed">{t("Not available")}</span>
    ) : status === "review" ? (
      <span className="store-badge review">{t("In review")}</span>
    ) : null;
  if (!url)
    return status === "review" ? (
      <span className={"store-row" + (big ? " big" : "")}>
        <span className={big ? "button secondary store pending" : "store-name"}>
          {logo} {name}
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
            : "store-name"
        }
        href={url}
        target="_blank"
        rel="noreferrer"
      >
        {logo} {big ? t(cta) : name} <span aria-hidden="true">↗</span>
      </a>
      {badge}
    </span>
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
  const { vi } = useLocale();
  const [failed, setFailed] = useState(false);
  const url = asset(entry.icon?.path);
  if (url && !failed)
    return (
      <img
        className={"app-icon " + size}
        src={url}
        alt={entry.icon?.alt || (vi ? "Biểu tượng " + entry.title : entry.title + " app icon")}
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
          {vi ? "Biểu tượng" : "icon"}<code>1:1</code>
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
  const { t, domains } = useLocale();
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
              <p className="eyebrow">{t("Draft preview")}</p>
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
              <ul className="chips small" aria-label={t("Skills")}>
                {entry.tags.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {kind === "projects" && copy(entry.ownership) && (
              <p>{entry.ownership}</p>
            )}
            <div className="link-row card-footer">
              {study ? (
                <small>{studyProjects(entry).map((project) => project.title).join(" · ")}</small>
              ) : (
                <StoreLink entry={entry} />
              )}
              <ExternalLinks items={entry.links} />
              <span className="category-icon" aria-hidden="true">
                <Icon name={(study ? entry.domain : entry.gameGenre) ?? "gameplay"} size={20} />
              </span>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export function Bio() {
  const { t, profile } = useLocale();
  const { award } = profile;
  return (
    <div className="bio">
      <h3>{profile.fullName} <span>({profile.name})</span></h3>
      <p className="meta">{profile.location}</p>
      {copy(profile.about) && <p>{profile.about}</p>}
      <p>{profile.education}</p>
      <p>{profile.english}</p>
      {validLink(award.url) && (
        <a className="award" href={award.url} target="_blank" rel="noreferrer">
          <span>{award.title}</span>
          {t("Play")} {award.game} ↗
        </a>
      )}
    </div>
  );
}

export function Experience() {
  const { profile } = useLocale();
  return (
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
  );
}

export function About() {
  const { t } = useLocale();
  return (
    <div className="about-grid">
      <Bio />
      <div className="experience">
        <h3>{t("Work experience")}</h3>
        <Experience />
      </div>
    </div>
  );
}

export function Contact() {
  const { t, profile } = useLocale();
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
          {email} <Icon name="mail" />
        </a>
      )}
      {hasPhone && (
        <a className="button secondary" href={"tel:+84" + phone.slice(1)}>
          {phone} <Icon name="phone" />
        </a>
      )}
      {cv && (
        <a className="button secondary" href={cv} download>
          {t("Download CV")} <Icon name="download" />
        </a>
      )}
      <ExternalLinks items={links} />
      {!hasEmail && !hasPhone && !cv && !hasLinks && (
        <p className="muted">{t("Contact details haven’t been published yet.")}</p>
      )}
    </div>
  );
}

export const emptyProjects = "Project write-ups haven’t been published yet.";
export const emptyCases = "Case studies haven’t been published yet.";
export function Missing() {
  const { t } = useLocale();
  return (
    <main id="main" className="shell detail">
      <h1>{t("Page unavailable")}</h1>
      <Link className="text-link" to="/">
        {t("← Return to Engineering Lab")}
      </Link>
    </main>
  );
}
