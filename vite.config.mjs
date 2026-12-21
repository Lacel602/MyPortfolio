import { defineConfig, loadEnv } from "vite";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const clean = (value) =>
  typeof value === "string" &&
  !!value.trim() &&
  !/^(todo\b|draft$)/i.test(value.trim());
const image = /\.(webp|avif|png|jpe?g|gif)$/i;
const movie = /\.(mp4|webm)$/i;
// Discover covers, icons, screenshots and videos for both kinds of entries.
function discover(record, kind) {
  const dir = "assets/" + kind + "/" + record.slug;
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return;
  const names = readdirSync(dir)
    .filter((name) => statSync(dir + "/" + name).isFile())
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const cover = names.find((name) => /^cover\./i.test(name) && image.test(name));
  if (cover && !(record.cover?.path && existsSync(record.cover.path)))
    record.cover = {
      path: dir + "/" + cover,
      alt: record.cover?.alt || record.title + " key art",
    };
  const icon = names.find((name) => /^icon\./i.test(name) && image.test(name));
  if (icon && !(record.icon?.path && existsSync(record.icon.path)))
    record.icon = { path: dir + "/" + icon, alt: record.title + " app icon" };
  const listed = new Set((record.media ?? []).map((item) => item?.path));
  const shots = names.filter(
    (name) => image.test(name) && name !== cover && name !== icon,
  );
  const reels = names.filter((name) => movie.test(name));
  const found = [
    ...reels.map((name, i) => {
      const captions = dir + "/" + name.replace(movie, ".vtt");
      return {
        kind: "video",
        path: dir + "/" + name,
        alt: (i === 0 && record.videoAlt) || record.title + " gameplay video",
        ...(existsSync(captions) ? { captions } : {}),
      };
    }),
    ...shots.map((name, i) => ({
      path: dir + "/" + name,
      alt: record.galleryAlt?.[i] || record.title + " screenshot " + (i + 1),
    })),
  ].filter((item) => !listed.has(item.path));
  record.media = [...(record.media ?? []), ...found];
}
function portfolio(preview) {
  const records = {};
  const media = new Set();
  function include(path) {
    if (
      typeof path === "string" &&
      /^assets\/[\w .\/-]+\.(webp|avif|png|jpe?g|gif|mp4|webm|vtt|pdf|glb|gltf)$/i.test(
        path,
      ) &&
      !path.includes("..") &&
      existsSync(path) &&
      statSync(path).isFile()
    )
      media.add(path);
  }
  const profile = read("content/profile.json");
  include(profile.cv);
  include(profile.socialImage);
  for (const id of [
    "studio",
    "optimization",
    "rendering",
    "physics",
    "liveops",
    "contact",
  ]) {
    include("assets/world/" + id + ".glb");
    include("assets/world/" + id + ".gltf");
  }
  for (const kind of ["projects", "case-studies"]) {
    const dir = "content/" + kind;
    const seen = new Set();
    if (!existsSync(dir)) continue;
    for (const filename of readdirSync(dir).filter((name) =>
      name.endsWith(".json"),
    )) {
      const path = dir + "/" + filename;
      const record = read(path);
      if (
        record?.status !== "published" &&
        !(preview && record?.status === "draft")
      )
        continue;
      if (
        !clean(record.title) ||
        !clean(record.slug) ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.slug) ||
        seen.has(record.slug)
      )
        throw Error("Invalid title or duplicate/invalid slug in " + path);
      seen.add(record.slug);
      record.metrics = record.metrics?.filter(
        (m) =>
          m.ownerValidated === true &&
          clean(m.context) &&
          clean(m.unit) &&
          clean(m.label) &&
          Number.isFinite(m.baseline) &&
          Number.isFinite(m.final),
      );
      discover(record, kind);
      for (const item of [record.cover, record.icon, ...(record.media ?? [])]) {
        include(item?.path);
        include(item?.captions);
      }
      records[path] = record;
    }
  }
  const files = Array.from(
    media,
    (path) => JSON.stringify(path) + ":" + JSON.stringify("/" + path),
  );
  return { records, media, files, profile };
}
export default defineConfig(({ command, mode }) => {
  const preview =
    command === "serve" &&
    loadEnv(mode, process.cwd()).VITE_SHOW_DRAFTS === "true";
  let data = portfolio(preview);
  return {
    plugins: [
      {
        name: "portfolio",
        configureServer(server) {
          server.watcher.on("all", (_, file) => {
            if (
              !/[\\/](content|assets)[\\/]/.test(file) ||
              file.includes("node_modules") ||
              file.includes("dist")
            )
              return;
            data = portfolio(preview);
            server.moduleGraph.invalidateAll();
            server.ws.send({ type: "full-reload" });
          });
        },
        resolveId(id) {
          if (id === "virtual:portfolio") return "\0portfolio";
        },
        load(id) {
          if (id === "\0portfolio")
            return (
              "export const records=" +
              JSON.stringify(data.records) +
              ";export const mediaFiles={" +
              data.files.join(",") +
              "}"
            );
        },
        transformIndexHtml() {
          if (data.media.has(data.profile.socialImage))
            return [
              {
                tag: "meta",
                attrs: {
                  property: "og:image",
                  content: "/" + data.profile.socialImage,
                },
                injectTo: "head",
              },
            ];
        },
        generateBundle() {
          for (const fileName of data.media)
            this.emitFile({
              type: "asset",
              fileName,
              source: readFileSync(fileName),
            });
        },
      },
    ],
  };
});
