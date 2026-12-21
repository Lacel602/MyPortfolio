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
  project?: string;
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
};
const profileData: {
  name: string;
  headline: string;
  summary: string;
  about?: string | null;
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
    .map(([, entry]) => entry);
}
export const projects = entries("projects");
export const cases = entries("case-studies");
export const domains = [
  {
    id: "gameplay",
    icon: "◇",
    title: "Gameplay & architecture",
    terms: "Gameplay systems · State machines · Object pooling",
  },
  {
    id: "optimization",
    icon: "⌁",
    title: "Optimization & profiling",
    terms: "Unity Profiler · Memory · Frame pacing",
  },
  {
    id: "rendering",
    icon: "◈",
    title: "Rendering & VFX",
    terms: "URP · Shaders · GPU rendering",
  },
  {
    id: "physics",
    icon: "◎",
    title: "Physics & AI",
    terms: "Ragdolls · AI detection · Navigation",
  },
  {
    id: "liveops",
    icon: "⊞",
    title: "Publishing & live operations",
    terms: "Mobile releases · Analytics · SDK integration",
  },
];
