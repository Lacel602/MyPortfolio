import rawProfile from "../content/profile.json";
import rawLinks from "../content/links.json";

export type Link = { label: string; url: string };
export type Medium = {
  path: string;
  alt: string;
  kind?: "image" | "video";
  captions?: string;
};
export type Metric = {
  label: string;
  unit: string;
  baseline: number;
  final: number;
  context: string;
  ownerValidated: boolean;
};
export type Store = {
  platform: "ios" | "android";
  url?: string | null;
  /** live: on sale · removed: taken down (shown as Not available) · review: awaiting store review */
  status?: "live" | "removed" | "review";
};
export type Entry = {
  slug: string;
  title: string;
  summary: string;
  status: "draft" | "published";
  domain?: string;
  cover?: Medium;
  media?: Medium[];
  role?: string;
  platform?: string;
  project?: string | string[];
  featured?: boolean;
  overview?: string;
  ownership?: string;
  systems?: string;
  architecture?: string;
  challenges?: string;
  outcomes?: string;
  problem?: string;
  constraints?: string;
  diagnosis?: string;
  tradeoffs?: string;
  solution?: string;
  implementation?: string;
  validation?: string;
  lessons?: string;
  code?: string;
  metrics?: Metric[];
  links?: Link[];
  order?: number;
  genre?: string;
  gameGenre?: string;
  engine?: string;
  year?: string;
  studio?: string;
  period?: [string, string];
  store?: Store | null;
  storeName?: string;
  icon?: Medium;
  tags?: string[];
  tech?: string[];
  skills?: { title: string; detail: string }[];
  galleryAlt?: string[];
  videoAlt?: string;
};
const profileData: {
  name: string;
  fullName: string;
  location: string;
  headline: string;
  summary: string;
  about?: string | null;
  education: string;
  english: string;
  award: { title: string; game: string; url: string };
  experience: {
    company: string;
    role: string;
    dates: string;
    detail?: string;
  }[];
  phone?: string | null;
  email?: string | null;
  cv?: string | null;
  socialImage?: string | null;
} = rawProfile;
export const profile = profileData;
export const links: Link[] = rawLinks;
export const showDrafts =
  import.meta.env.DEV && import.meta.env.VITE_SHOW_DRAFTS === "true";
export const copy = (value: unknown): value is string =>
  typeof value === "string" &&
  !!value.trim() &&
  !/^(todo\b|draft$)/i.test(value.trim());
export function validLink(url: unknown): url is string {
  if (!copy(url)) return false;
  try {
    const parsed = new URL(url);
    return (
      ["https:", "http:"].includes(parsed.protocol) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}
import { records, mediaFiles } from "virtual:portfolio";
export const asset = (path?: string | null) =>
  copy(path) ? mediaFiles[path] : undefined;
function entries(kind: string) {
  return Object.entries(records)
    .filter(([path]) => path.startsWith("content/" + kind + "/"))
    .map(([, entry]) => entry)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}
export const projects = entries("projects");
export function projectYears(project: Entry) {
  if (!project.period) return project.year ? [project.year] : [];
  const [start, end] = project.period.map((month) => Number(month.slice(0, 4)));
  return Array.from({ length: end - start + 1 }, (_, i) => String(start + i));
}
export const mediaFolder = (slug: string, kind = "projects") =>
  "assets/" + kind + "/" + slug + "/";
export const cases = entries("case-studies");
export function studyProjects(study: Entry) {
  const slugs = Array.isArray(study.project) ? study.project : [study.project];
  return projects.filter((project) => slugs.includes(project.slug));
}
export const domains = [
  {
    id: "gameplay",
    icon: "◇",
    title: "Gameplay & architecture",
    terms: "Unity 2D & 3D · C# · State machines",
    detail:
      "I built the puzzle rules and obstacles in Slide Jam and designed a movement system that lets bikes and skates share the same input code.",
    study: "movement-framework",
  },
  {
    id: "optimization",
    icon: "⌁",
    title: "Optimization & profiling",
    terms: "Unity Profiler · GPU instancing · Addressables",
    detail:
      "I profile CPU and memory use on mobile. In Outfit Tower, I used GPU instancing to draw thousands of keys and a spatial grid to find the ones underfoot.",
    study: "keyboard-gpu-instancing",
  },
  {
    id: "rendering",
    icon: "◈",
    title: "Rendering & VFX",
    terms: "URP · Shaders · Photoshop · Spine",
    detail:
      "I built a GPU painting system for animated characters. I use Photoshop for VFX textures and UI polish, and animate characters and interfaces with Spine and DOTween.",
    study: "gpu-body-painting",
  },
  {
    id: "physics",
    icon: "◎",
    title: "Physics & AI",
    terms: "PhysX · Active ragdolls · NavMesh · IK",
    detail:
      "I build characters that react to hits and bots that plan jumps, avoid traps and judge how well a player blends into the scenery.",
    study: "camouflage-ai",
  },
  {
    id: "liveops",
    icon: "⊞",
    title: "Publishing & live operations",
    terms: "Android & iOS · Firebase · AppsFlyer",
    detail:
      "I handle mobile builds, analytics, ad mediation and in-app purchases. I use Remote Config to tune live events and Crashlytics to investigate crashes and ANRs.",
    study: "remote-game-balance",
  },
];

export const skills = [
  ...domains,
  {
    id: "tools",
    icon: "⌘",
    title: "Tools & automation",
    terms: "Unity Editor · .NET · Git · Gemini API",
    detail:
      "I build editor tools for tasks like aligning gates and generating sound packs from folders. I also built a translation tool with the Gemini API.",
    study: "unity-editor-tools",
  },
];
