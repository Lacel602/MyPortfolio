import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { profile, projects, cases, skills, domains, type Entry } from "./content";
import translations from "../content/ui.vi.json";
import entries from "../content/entries.vi.json";
import bio from "../content/profile.vi.json";

export type Translate = (text: string) => string;
const messages: Record<string, string> = translations;
const t: Translate = (text) => messages[text] ?? text;
const localized: Record<string, Partial<Entry>> = entries;
function translateEntry(entry: Entry): Entry {
  const patch = localized[entry.slug];
  if (!patch) return entry;
  let image = 0;
  return {
    ...entry, ...patch,
    role: entry.role && t(entry.role),
    tags: entry.tags?.map(t),
    tech: entry.tech?.map(t),
    media: entry.media?.map(item => ({
      ...item,
      alt: (item.kind === "video" ? patch.videoAlt : patch.galleryAlt?.[image++]) ?? item.alt,
    })),
  };
}

const english = { vi: false, t: (s: string) => s, profile, projects, cases, domains, skills };
const viSkills = skills.map(skill => ({ ...skill, ...bio.skills[skill.id as keyof typeof bio.skills] }));
const vietnamese: typeof english = {
  vi: true, t,
  profile: {
    ...profile, ...bio.profile,
    award: { ...profile.award, title: bio.award },
    experience: profile.experience.map(job => ({
      ...job, ...bio.experience[job.company as keyof typeof bio.experience],
    })),
  },
  skills: viSkills,
  domains: viSkills.filter(skill => domains.some(domain => domain.id === skill.id)),
  projects: projects.map(translateEntry),
  cases: cases.map(translateEntry),
};

const key = "lacel-language";
const Locale = createContext({ ...english, toggle: () => {} });
export const useLocale = () => useContext(Locale);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [vi, setVi] = useState(() => {
    try { return localStorage.getItem(key) === "vi"; }
    catch { return false; }
  });
  const language = vi ? "vi" : "en";
  useEffect(() => {
    document.documentElement.lang = language;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (meta) meta.content = vi
      ? "Portfolio lập trình game Unity của Lacel về hệ thống gameplay, hiệu năng trên thiết bị di động và LiveOps."
      : "Lacel’s Unity game engineering portfolio, focused on gameplay systems, mobile performance, and live operations.";
    try { localStorage.setItem(key, language); }
    catch { /* The current tab still keeps the selection. */ }
  }, [language, vi]);
  return (
    <Locale.Provider value={{ ...(vi ? vietnamese : english), toggle: () => setVi(!vi) }}>
      {children}
    </Locale.Provider>
  );
}
