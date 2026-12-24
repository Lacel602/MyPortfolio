import { useLocale } from "./locale";
import { Link, useLocation } from "react-router-dom";
import { copy, studyProjects } from "./content";
import { ExternalLinks, Media, Missing, routeFor } from "./shared";
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import Showcase, { Screenshots } from "./Showcase";
const caseSections = [
  ["problem", "Problem"],
  ["constraints", "Constraints"],
  ["diagnosis", "Diagnosis"],
  ["solution", "Solution"],
  ["implementation", "Implementation"],
  ["tradeoffs", "Trade-offs"],
  ["validation", "How to verify"],
  ["lessons", "What I learned"],
] as const;

export default function Detail({
  kind,
}: {
  kind: "projects" | "case-studies";
}) {
  const { t, cases, domains, projects } = useLocale();
  const { slug } = useParams();
  const location = useLocation();
  const isProject = kind === "projects";
  const entry = (isProject ? projects : cases).find(
    (record) => record.slug === slug,
  );
  useEffect(() => {
    if (entry) document.title = entry.title + " — Lacel";
    return () => {
      document.title = t("Lacel — Game Engineering Lab");
    };
  }, [entry]);
  if (!entry) return <Missing />;
  if (isProject) return <Showcase key={entry.slug} entry={entry} />;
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
    <main id="main" className="shell detail study-detail">
      <Link
        className="text-link"
        to={
          room
            ? "/world?room=" + encodeURIComponent(room)
            : {
                pathname: "/case-studies",
                search: location.state?.["case-studies"],
              }
        }
      >
        {room ? t("← Back to village") : t("← Back to case studies")}
      </Link>
      <p className="eyebrow">
        {entry.status === "draft" ? t("DRAFT PREVIEW") : t("CASE STUDY")}{" "}
        {entry.order}
        {" · "}
        {domains.find((domain) => domain.id === entry.domain)?.title}
      </p>
      <h1>{entry.title}</h1>
      {copy(entry.summary) && <p className="lede">{entry.summary}</p>}
      {[entry.role, entry.platform].some(copy) && (
        <p className="meta">
          {[entry.role, entry.platform].filter(copy).join(" / ")}
        </p>
      )}
      <div className="link-row">
        {studyProjects(entry).map((project) => (
          <Link
            key={project.slug}
            className="text-link"
            to={routeFor("projects", project.slug)}
            state={location.state}
          >
            {project.title} ↗
          </Link>
        ))}
      </div>
      <div className="detail-media">
        <Screenshots entry={entry} study />
      </div>
      <div className="detail-copy">
        {caseSections.map(([key, label]) => {
          const diagram =
            key === "implementation" &&
            (copy(entry.code) ||
              entry.media?.some((item) => item.kind === "video"));
          const benchmark = key === "validation" && !!metrics?.length;
          return copy(entry[key]) || diagram || benchmark ? (
            <section key={key}>
              <h2>{t(label)}</h2>
              {copy(entry[key]) && <p>{entry[key]}</p>}
              {diagram && (
                <>
                  {copy(entry.code) && (
                    <pre tabIndex={0}>
                      <code>{entry.code}</code>
                    </pre>
                  )}
                  {entry.media
                    ?.filter((item) => item.kind === "video")
                    .map((item) => (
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
                        {t("Before")} {metric.baseline} {metric.unit} → {t("After")}{" "}
                        {metric.final} {metric.unit}
                      </p>
                      <p>{metric.context}</p>
                      <small>{t("Owner-validated measurement")}</small>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null;
        })}
      </div>
      <div className="link-row">
        <ExternalLinks items={entry.links} />
      </div>
    </main>
  );
}
