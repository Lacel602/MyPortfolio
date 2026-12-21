import { Link, useLocation } from "react-router-dom";
import { cases, copy, projects } from "./content";
import { Cards, ExternalLinks, Media, Missing, routeFor } from "./shared";
import { useEffect } from "react";
import { useParams } from "react-router-dom";
const projectSections = [
  ["overview", "Overview"],
  ["ownership", "What I owned"],
  ["systems", "Key systems"],
  ["architecture", "Architecture and implementation"],
  ["challenges", "Technical challenges and solutions"],
  ["outcomes", "Outcomes"],
] as const;
const caseSections = [
  ["problem", "Problem"],
  ["constraints", "Constraints"],
  ["diagnosis", "Profiling and diagnosis"],
  ["tradeoffs", "Alternatives and tradeoffs"],
  ["solution", "Solution"],
  ["implementation", "Implementation"],
  ["validation", "Benchmark and validation"],
  ["lessons", "What I learned"],
] as const;

export default function Detail({
  kind,
}: {
  kind: "projects" | "case-studies";
}) {
  const { slug } = useParams();
  const location = useLocation();
  const isProject = kind === "projects";
  const entry = (isProject ? projects : cases).find(
    (record) => record.slug === slug,
  );
  const project = projects.find((record) => record.slug === entry?.project);
  const related = cases.filter((record) => record.project === slug);
  useEffect(() => {
    if (entry) document.title = entry.title + " — Lacel";
    return () => {
      document.title = "Lacel — Game Engineering Lab";
    };
  }, [entry]);
  if (!entry) return <Missing />;
  const metrics = entry.metrics?.filter(
    (metric) =>
      metric.ownerValidated === true &&
      copy(metric.label) &&
      copy(metric.unit) &&
      copy(metric.context) &&
      Number.isFinite(metric.baseline) &&
      Number.isFinite(metric.final),
  );
  const room = location.state?.room;
  return (
    <main id="main" className="shell detail">
      <Link
        className="text-link"
        to={room ? "/world?room=" + encodeURIComponent(room) : "/#" + kind}
      >
        {room
          ? "← Back to village"
          : isProject
            ? "← All projects"
            : "← All case studies"}
      </Link>
      <p className="eyebrow">
        {entry.status === "draft"
          ? "DRAFT PREVIEW"
          : isProject
            ? "PROJECT"
            : "CASE STUDY"}
      </p>
      <h1>{entry.title}</h1>
      {copy(entry.summary) && <p className="lede">{entry.summary}</p>}
      {[entry.role, entry.platform].some(copy) && (
        <p className="meta">
          {[entry.role, entry.platform].filter(copy).join(" / ")}
        </p>
      )}
      <div className="detail-media">
        <Media key={entry.slug} item={entry.cover} fallback eager />
      </div>
      <div className="detail-copy">
        {(isProject ? projectSections : caseSections).map(([key, label]) => {
          const diagram =
            key === "implementation" &&
            (copy(entry.code) || entry.media?.length);
          const benchmark = key === "validation" && !!metrics?.length;
          return copy(entry[key]) || diagram || benchmark ? (
            <section key={key}>
              <h2>{label}</h2>
              {copy(entry[key]) && <p>{entry[key]}</p>}
              {diagram && (
                <>
                  {copy(entry.code) && (
                    <pre tabIndex={0}>
                      <code>{entry.code}</code>
                    </pre>
                  )}
                  {entry.media?.map((item) => (
                    <Media item={item} key={item.path} />
                  ))}
                </>
              )}
              {benchmark && (
                <div className="metrics">
                  {metrics?.map((metric) => (
                    <article key={metric.label}>
                      <h3>{metric.label}</h3>
                      <p>
                        Before {metric.baseline} {metric.unit} → After{" "}
                        {metric.final} {metric.unit}
                      </p>
                      <p>{metric.context}</p>
                      <small>Owner-validated measurement</small>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null;
        })}
      </div>
      {isProject && entry.media?.length ? (
        <div className="detail-media">
          {entry.media.map((item) => (
            <Media item={item} key={item.path} />
          ))}
        </div>
      ) : null}
      <div className="link-row">
        <ExternalLinks items={entry.links} />
        {project && (
          <Link
            className="text-link"
            to={routeFor("projects", project.slug)}
            state={location.state}
          >
            View project ↗
          </Link>
        )}
      </div>
      {isProject && related.length > 0 && (
        <section className="home-section">
          <h2>Related case studies</h2>
          <Cards records={related} kind="case-studies" room={room} />
        </section>
      )}
    </main>
  );
}
