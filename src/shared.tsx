import { useState } from "react";
import { Link } from "react-router-dom";
import {
  asset,
  copy,
  domains,
  links,
  profile,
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
  return (
    <div className="card-grid">
      {records.map((entry) => (
        <article className="record" key={entry.slug}>
          <Media
            item={entry.cover?.kind === "video" ? undefined : entry.cover}
            fallback
          />
          <div className="record-body">
            {entry.status === "draft" && (
              <p className="eyebrow">Draft preview</p>
            )}
            <p className="meta">
              {[
                entry.role,
                entry.platform,
                domains.find((domain) => domain.id === entry.domain)?.title,
              ]
                .filter(copy)
                .join(" / ")}
            </p>
            <h3>
              <Link
                to={routeFor(kind, entry.slug)}
                state={room ? { room } : undefined}
              >
                {entry.title} ↗
              </Link>
            </h3>
            {copy(entry.summary) && <p>{entry.summary}</p>}
            {room && kind === "case-studies" && (
              <Link
                className="text-link"
                state={{ room }}
                to={routeFor(kind, entry.slug)}
              >
                View full case study →
              </Link>
            )}
            {kind === "projects" && copy(entry.ownership) && (
              <p>{entry.ownership}</p>
            )}
            <div className="link-row">
              <ExternalLinks items={entry.links} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export function Contact() {
  const email = profile.email;
  const cv = asset(profile.cv);
  const hasEmail = !!email && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email);
  const hasLinks = links.some(
    (item) => copy(item.label) && validLink(item.url),
  );
  return (
    <div className="link-row">
      {hasEmail && (
        <a className="button primary" href={"mailto:" + email}>
          Email Lacel ↗
        </a>
      )}
      {cv && (
        <a className="button secondary" href={cv} download>
          Download CV ↓
        </a>
      )}
      <ExternalLinks items={links} />
      {!hasEmail && !cv && !hasLinks && (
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
