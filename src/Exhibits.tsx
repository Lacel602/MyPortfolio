import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import {
  type BufferGeometry,
  CanvasTexture,
  Group,
  IcosahedronGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from "three";
import { Builder, palette, random, shade, type V3 } from "./geo";
import { Halos, type Glow } from "./fx";
import { domains, studyProjects, type Entry } from "./content";
import { icons } from "./shared";
import { sound } from "./audio";
import { lookAt, read, shelves, useReading, useWall, type Wall } from "./roomView";

/* ------------------------------- Painting ------------------------------- */
function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function wrap(c: CanvasRenderingContext2D, text: string, width: number, lines: number) {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (c.measureText(next).width > width && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  if (out.length > lines) {
    out.length = lines;
    out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, "") + "…";
  }
  return out;
}
function icon(c: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, color: string, line = 1.7) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  const path = new Path2D(icons[name] ?? icons.gameplay);
  if (name === "iOS" || name === "Android") {
    c.fillStyle = color;
    c.fill(path);
  } else {
    c.strokeStyle = color;
    c.lineWidth = line;
    c.lineCap = c.lineJoin = "round";
    c.stroke(path);
  }
  c.restore();
}
const SERIF = "'Palatino Linotype', 'Book Antiqua', Palatino, Cambria, Georgia, serif";
const BOOK_COLORS = ["#8e2f2f", "#2f5d3a", "#2d4778", "#7a4a1e", "#5b2d5e", "#1f5f66", "#8a3a5a", "#3d3f7a", "#6b5320", "#2f6d4f"];
const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

function spine(entry: Entry, color: string) {
  return paint(128, 448, (c) => {
    const g = c.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, shade(color, -0.18));
    g.addColorStop(0.5, shade(color, 0.06));
    g.addColorStop(1, shade(color, -0.2));
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 448);
    c.fillStyle = "#d9b25e";
    for (const y of [22, 34, 414, 426]) c.fillRect(0, y, 128, 5);
    c.save();
    c.translate(64, 224);
    c.rotate(-Math.PI / 2);
    c.fillStyle = "#f6e3b4";
    let size = 40;
    c.font = "700 " + size + "px " + SERIF;
    while (c.measureText(entry.title).width > 330 && size > 22) c.font = "700 " + (size -= 2) + "px " + SERIF;
    const lines = wrap(c, entry.title, 330, 2);
    c.textAlign = "center";
    c.textBaseline = "middle";
    lines.forEach((line, i) => c.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.05));
    c.restore();
    icon(c, entry.gameGenre ?? "gameplay", 64, 390, 30, "#f6e3b4", 2);
  });
}
function cover(entry: Entry, color: string) {
  return paint(256, 480, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 480);
    c.strokeStyle = "#d9b25e";
    c.lineWidth = 4;
    c.strokeRect(16, 16, 224, 448);
    c.lineWidth = 1.5;
    c.strokeRect(24, 24, 208, 432);
    icon(c, entry.gameGenre ?? "gameplay", 128, 150, 92, "#f1d48a", 1.4);
    c.fillStyle = "#f6e3b4";
    c.font = "700 30px " + SERIF;
    c.textAlign = "center";
    wrap(c, entry.title, 196, 4).forEach((line, i) => c.fillText(line, 128, 270 + i * 34));
    c.font = "italic 20px " + SERIF;
    c.fillText(entry.gameGenre ?? "", 128, 430);
  });
}
function plaque(text: string, width = 256, height = 64, size = 38) {
  return paint(width, height, (c) => {
    const g = c.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, "#f2d27e");
    g.addColorStop(1, "#a77a2f");
    c.fillStyle = g;
    c.fillRect(0, 0, width, height);
    c.strokeStyle = "#6b4a18";
    c.lineWidth = 3;
    c.strokeRect(5, 5, width - 10, height - 10);
    c.fillStyle = "#2a1a04";
    c.font = "700 " + size + "px " + SERIF;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, width / 2, height / 2 + 2);
  });
}
const domainOf = (entry: Entry) => domains.find((item) => item.id === entry.domain);

function painting(entry: Entry, accent: string, index: number) {
  return paint(512, 400, (c) => {
    const rand = random(hash(entry.slug));
    const hue = ((hash(entry.slug) % 9) - 4) * 0.045;
    const g = c.createLinearGradient(0, 0, 512, 400);
    g.addColorStop(0, shade(accent, 0.12, hue));
    g.addColorStop(1, shade(accent, -0.32, hue + 0.08));
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 400);
    // Loose brush strokes for texture.
    for (let k = 0; k < 70; k++) {
      c.strokeStyle = "rgba(255,255,255," + (0.03 + rand() * 0.07) + ")";
      c.lineWidth = 6 + rand() * 18;
      c.beginPath();
      const x = rand() * 512,
        y = rand() * 400;
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 40 - rand() * 80, y + 30 - rand() * 60, x + 80 - rand() * 160, y + 40 - rand() * 80);
      c.stroke();
    }
    const glow = c.createRadialGradient(256, 150, 10, 256, 150, 170);
    glow.addColorStop(0, "rgba(255,240,200,.55)");
    glow.addColorStop(1, "rgba(255,240,200,0)");
    c.fillStyle = glow;
    c.fillRect(0, 0, 512, 400);
    icon(c, entry.domain ?? "gameplay", 256, 140, 150, "#fff6df", 1.5);
    c.fillStyle = "rgba(20,10,4,.55)";
    c.fillRect(0, 268, 512, 132);
    c.fillStyle = "#fff3d8";
    c.font = "700 32px " + SERIF;
    c.textAlign = "center";
    wrap(c, entry.title, 470, 2).forEach((line, i) => c.fillText(line, 256, 312 + i * 38));
    c.font = "italic 18px " + SERIF;
    c.fillStyle = "#f2d9a8";
    c.fillText("No. " + String(entry.order ?? index + 1).padStart(2, "0"), 256, 384);
  });
}
function display(entry: Entry, accent: string) {
  return paint(512, 320, (c) => {
    const rand = random(hash(entry.slug));
    c.fillStyle = "#04121c";
    c.fillRect(0, 0, 512, 320);
    c.strokeStyle = "rgba(120,220,255,.08)";
    c.lineWidth = 1;
    for (let x = 0; x < 512; x += 32) c.strokeRect(x, 0, 0, 320);
    for (let y = 0; y < 320; y += 32) c.strokeRect(0, y, 512, 0);
    c.fillStyle = shade(accent, -0.1);
    c.fillRect(0, 0, 512, 34);
    for (const [k, col] of ["#ff6b6b", "#ffd166", "#6bffb0"].entries()) {
      c.fillStyle = col;
      c.beginPath();
      c.arc(20 + k * 20, 17, 6, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#e9fbff";
    c.font = "600 16px Consolas, monospace";
    c.fillText((domainOf(entry)?.title ?? "").toUpperCase(), 84, 23);
    c.font = "700 28px " + "system-ui, sans-serif";
    wrap(c, entry.title, 470, 2).forEach((line, i) => c.fillText(line, 22, 76 + i * 33));
    // A chart: the case's own metrics when it has them, a trace otherwise.
    const metric = entry.metrics?.[0];
    const top = 150,
      bottom = 292;
    c.strokeStyle = "rgba(160,235,255,.35)";
    c.beginPath();
    c.moveTo(22, bottom);
    c.lineTo(490, bottom);
    c.stroke();
    if (metric) {
      const max = Math.max(metric.baseline, metric.final) || 1;
      for (const [k, value] of [metric.baseline, metric.final].entries()) {
        const h = ((bottom - top) * value) / max;
        c.fillStyle = k ? "#6bffb0" : "rgba(255,140,120,.85)";
        c.fillRect(60 + k * 170, bottom - h, 110, h);
        c.fillStyle = "#e9fbff";
        c.font = "600 16px Consolas, monospace";
        c.fillText(value + " " + metric.unit, 60 + k * 170, bottom - h - 8);
      }
      c.fillText(metric.label, 400 - c.measureText(metric.label).width / 2, top + 12);
    } else {
      c.strokeStyle = "#6bffd8";
      c.lineWidth = 3;
      c.beginPath();
      let y = top + 20;
      for (let x = 22; x <= 490; x += 12) {
        y = Math.min(bottom - 6, Math.max(top, y + (rand() - 0.42) * 22 + (x > 260 ? 2.4 : 0)));
        if (x === 22) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      c.fillStyle = "rgba(107,255,216,.12)";
      c.lineTo(490, bottom);
      c.lineTo(22, bottom);
      c.fill();
    }
    c.fillStyle = "#9fdcff";
    c.font = "15px Consolas, monospace";
    c.fillText("> " + studyProjects(entry).map((p) => p.title).join(" · "), 22, 314);
  });
}

/* ------------------------------ Shelf decor ----------------------------- */
type Decor = { width: number; build: (b: Builder, g: Builder, glows: Glow[], x: number, y: number, z: number, accent: string) => void };
const DECOR: Decor[] = [
  {
    // A cluster of candles on a brass dish.
    width: 0.26,
    build(b, g, glows, x, y, z) {
      b.cyl([x, y + 0.01, z], 0.11, 0.12, 0.02, palette.gold, 16);
      for (const [dx, dz, h] of [[-0.05, 0.02, 0.2], [0.05, -0.02, 0.14], [0.02, 0.06, 0.09]]) {
        b.cyl([x + dx, y + 0.02 + h / 2, z + dz], 0.028, 0.032, h, "#f2e6c8", 10);
        g.ball([x + dx, y + 0.06 + h, z + dz], [0.018, 0.04, 0.018], "#ffd27a");
        glows.push({ at: [x + dx, y + 0.07 + h, z + dz], color: "#ffb35c", size: 0.45, flicker: 0.35 });
      }
    },
  },
  {
    width: 0.14,
    build(b, g, glows, x, y, z) {
      const tint = ["#7dffb0", "#ff7ad9", "#7ad7ff"][Math.floor(Math.abs(x * 7)) % 3];
      g.ball([x, y + 0.09, z], [0.065, 0.08, 0.065], tint);
      b.cyl([x, y + 0.19, z], 0.022, 0.026, 0.07, "#cfe9ff", 8);
      b.cyl([x, y + 0.24, z], 0.026, 0.022, 0.03, "#c9a46a", 8);
      glows.push({ at: [x, y + 0.09, z], color: tint, size: 0.4, flicker: 0.05 });
    },
  },
  {
    // Globe on a stand.
    width: 0.28,
    build(b, _g, _glows, x, y, z) {
      b.cyl([x, y + 0.02, z], 0.08, 0.1, 0.04, "#4a2b19", 12);
      b.cyl([x, y + 0.1, z], 0.015, 0.015, 0.14, palette.gold, 6);
      b.ball([x, y + 0.27, z], [0.11, 0.11, 0.11], "#2f6fa5", undefined, [16, 12]);
      b.ball([x + 0.03, y + 0.3, z + 0.06], [0.06, 0.05, 0.05], "#5c9a4a");
      b.torus([x, y + 0.27, z], 0.13, 0.008, palette.gold, Math.PI * 1.4, [0, Math.PI / 2, 0.4], [4, 20]);
    },
  },
  {
    // Books lying in a stack.
    width: 0.36,
    build(b, _g, _glows, x, y, z) {
      ["#7a2f2f", "#2d4778", "#6b5320"].forEach((c, k) =>
        b.box([x + (k % 2 ? 0.015 : -0.01), y + 0.035 + k * 0.07, z], [0.32 - k * 0.03, 0.065, 0.24 - k * 0.02], c, [0, (k - 1) * 0.12, 0]),
      );
    },
  },
  {
    width: 0.15,
    build(b, g, glows, x, y, z, accent) {
      b.cyl([x, y + 0.025, z], 0.06, 0.07, 0.05, "#4a2b19", 8);
      g.push(new IcosahedronGeometry(0.06, 0).scale(0.8, 1.6, 0.8), [x, y + 0.14, z], accent);
      glows.push({ at: [x, y + 0.14, z], color: accent, size: 0.5, flicker: 0.05 });
    },
  },
  {
    // Hourglass.
    width: 0.16,
    build(b, _g, _glows, x, y, z) {
      for (const yy of [0.012, 0.268]) b.cyl([x, y + yy, z], 0.07, 0.07, 0.024, "#4a2b19", 10);
      for (const s of [-1, 1]) b.cyl([x + s * 0.055, y + 0.14, z], 0.008, 0.008, 0.26, "#4a2b19", 5);
      b.cone([x, y + 0.08, z], 0.05, 0.11, "#e8d49a", 10, [Math.PI, 0, 0]);
      b.cone([x, y + 0.2, z], 0.05, 0.11, "#cfe9ff", 10);
    },
  },
  {
    // Potted fern.
    width: 0.22,
    build(b, _g, _glows, x, y, z) {
      b.cyl([x, y + 0.06, z], 0.08, 0.06, 0.12, "#b5653a", 10);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        b.cone([x + Math.sin(a) * 0.04, y + 0.2, z + Math.cos(a) * 0.04], 0.03, 0.22, k % 2 ? "#4f8a3a" : "#6fae4a", 5, [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]);
      }
    },
  },
  {
    // A slime figurine.
    width: 0.16,
    build(b, g, _glows, x, y, z) {
      b.cyl([x, y + 0.015, z], 0.07, 0.075, 0.03, "#4a2b19", 12);
      g.ball([x, y + 0.08, z], [0.065, 0.055, 0.06], "#5fd3ff");
      for (const s of [-1, 1]) b.ball([x + s * 0.022, y + 0.095, z + 0.05], [0.009, 0.013, 0.006], "#10202a");
    },
  },
  {
    // Lantern.
    width: 0.2,
    build(b, g, glows, x, y, z) {
      b.box([x, y + 0.01, z], [0.14, 0.02, 0.14], palette.iron);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box([x + dx * 0.06, y + 0.11, z + dz * 0.06], [0.015, 0.2, 0.015], palette.iron);
      b.cone([x, y + 0.25, z], 0.11, 0.09, palette.iron, 4, [0, Math.PI / 4, 0]);
      g.box([x, y + 0.11, z], [0.09, 0.16, 0.09], "#ffd27a");
      glows.push({ at: [x, y + 0.11, z], color: "#ffb35c", size: 0.7, flicker: 0.2 });
    },
  },
];

/** Fill [from, to] with decor so every shelf ends flush with the others. */
function fillShelf(b: Builder, g: Builder, glows: Glow[], from: number, to: number, y: number, z: number, seed: number, accent: string) {
  const rand = random(seed);
  const order = DECOR.slice(1).sort(() => rand() - 0.5);
  order.splice(Math.floor(rand() * 2), 0, DECOR[0]);
  const chosen: Decor[] = [];
  let used = 0;
  for (const item of order) {
    if (used + item.width <= to - from - 0.04) {
      chosen.push(item);
      used += item.width;
    }
  }
  const gap = (to - from - used) / (chosen.length + 1);
  let x = from + gap;
  for (const item of chosen) {
    item.build(b, g, glows, x + item.width / 2, y, z, accent);
    x += item.width + gap;
  }
}

/* -------------------------------- Bookcase ------------------------------ */
const CASE = { w: 2.9, d: 0.44, base: 0.18, row: 0.8, side: 0.09 };
type BookSpec = { entry: Entry; x: number; y: number; t: number; h: number; color: string };

/**
 * The studio's project library: one book per project, a shelf per year from
 * 2024 at the bottom to 2026 at the top. Click the case to walk up to it, then
 * a book to take it down and read it.
 */
export function Bookcase({ at, accent }: { at: V3; accent: string }) {
  const wall = useMemo<Wall>(
    () => ({ center: new Vector3(at[0], at[1] + 1.66, at[2] + 0.3), normal: new Vector3(0, 0, 1), width: 3.2, height: 3.5 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [at[0], at[1], at[2]],
  );
  const looking = useWall() === wall;
  const reading = useReading();
  const open = reading?.kind === "project" ? reading.entry.slug : undefined;
  const [hover, setHover] = useState<string>();
  const [taking, setTaking] = useState<string>();
  useEffect(() => {
    if (!reading) setTaking(undefined);
  }, [reading]);

  const built = useMemo(() => {
    const b = new Builder();
    const g = new Builder();
    const glows: Glow[] = [];
    const { w, d, base, row, side } = CASE;
    const wood = "#5a3420",
      dark = "#3a2114",
      inner = "#2a170d";
    const top = base + row * 3;
    b.box([0, top / 2, 0.02], [w, top, 0.04], inner);
    for (const s of [-1, 1]) {
      b.box([s * (w / 2 - side / 2), (top + 0.1) / 2, d / 2], [side, top + 0.1, d], wood);
      b.box([s * (w / 2 - side / 2), top / 2, d + 0.01], [side + 0.04, top, 0.03], dark);
    }
    b.box([0, base / 2, d / 2], [w, base, d], dark);
    b.box([0, base - 0.01, d / 2 + 0.01], [w - 0.02, 0.03, d], wood);
    for (let k = 1; k <= 3; k++) b.box([0, base + k * row - 0.02, d / 2], [w - side * 2, 0.05, d], wood);
    // Crown with an arch in the house colour.
    b.box([0, top + 0.08, d / 2 + 0.02], [w + 0.16, 0.16, d + 0.08], dark);
    b.box([0, top + 0.34, d + 0.02], [w * 0.62, 0.36, 0.05], shade(accent, -0.22));
    b.torus([0, top + 0.16, 0.1], 0.55, 0.05, palette.gold, Math.PI, undefined, [5, 24]);
    for (const s of [-1, 1]) {
      b.cyl([s * (w / 2 + 0.02), top + 0.26, d / 2 + 0.04], 0.05, 0.07, 0.16, palette.gold, 10);
      b.ball([s * (w / 2 + 0.02), top + 0.38, d / 2 + 0.04], [0.06, 0.06, 0.06], palette.gold);
    }
    // Lamps hung under the crown light each shelf.
    for (const s of [-1, 0, 1]) {
      g.box([s * 0.9, top - 0.06, d - 0.05], [0.3, 0.02, 0.03], "#ffd9a0");
      glows.push({ at: [s * 0.9, top - 0.08, d - 0.02], color: "#ffcf8a", size: 0.9, flicker: 0.05 });
    }
    const books: BookSpec[] = [];
    const left = -w / 2 + side + 0.06,
      right = w / 2 - side - 0.06;
    shelves.forEach((shelf, k) => {
      const y = base + k * row;
      let x = left;
      for (const entry of shelf.books) {
        const r = random(hash(entry.slug));
        const t = 0.15 + r() * 0.05,
          h = 0.56 + r() * 0.1;
        books.push({ entry, x: x + t / 2, y, t, h, color: BOOK_COLORS[hash(entry.slug) % BOOK_COLORS.length] });
        x += t + 0.012;
      }
      if (shelf.books.length) {
        // Brass bookend.
        b.box([x + 0.02, y + 0.12, 0.22], [0.02, 0.24, 0.22], palette.gold);
        b.box([x + 0.06, y + 0.012, 0.22], [0.1, 0.02, 0.22], palette.gold);
        x += 0.1;
      }
      fillShelf(b, g, glows, x, right, y + 0.005, 0.24, 31 + k * 17, accent);
    });
    return { solid: b.finish()!, glow: g.finish()!, glows, books, top };
  }, [accent]);

  const plaques = useMemo(() => [...shelves.map((s) => plaque(s.year, 256, 64, 44)), plaque("Project Library", 512, 96, 46)], []);
  useEffect(() => () => plaques.forEach((t) => t.dispose()), [plaques]);

  const focus = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!looking) {
      sound.unlock();
      lookAt(wall);
    }
  };
  return (
    <group position={at}>
      <group onClick={focus}>
        <mesh geometry={built.solid} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.78} />
        </mesh>
        <mesh geometry={built.glow}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        {shelves.map((shelf, k) => (
          <mesh key={shelf.year} position={[0, CASE.base + k * CASE.row - 0.09, CASE.d + 0.016]}>
            <planeGeometry args={[0.46, 0.115]} />
            <meshStandardMaterial map={plaques[k]} metalness={0.25} roughness={0.55} />
          </mesh>
        ))}
        <mesh position={[0, built.top + 0.34, CASE.d + 0.05]}>
          <planeGeometry args={[1.5, 0.28]} />
          <meshStandardMaterial map={plaques[3]} metalness={0.5} roughness={0.35} />
        </mesh>
      </group>
      {built.books.map((spec) => (
        <Book
          key={spec.entry.slug}
          spec={spec}
          looking={looking}
          hover={hover === spec.entry.slug}
          out={taking === spec.entry.slug || open === spec.entry.slug}
          setHover={(on) => setHover((was) => (on ? spec.entry.slug : was === spec.entry.slug ? undefined : was))}
          onFocus={() => lookAt(wall)}
          onOpen={() => {
            if (taking) return;
            setTaking(spec.entry.slug);
            sound.unlock();
            window.setTimeout(() => read({ kind: "project", entry: spec.entry }), 420);
          }}
        />
      ))}
      <pointLight position={[0, 1.6, 1.3]} color="#ffcf8a" intensity={looking ? 5 : 3} distance={4.5} decay={1.6} />
      <Halos glows={built.glows} />
    </group>
  );
}

function Book({
  spec,
  looking,
  hover,
  out,
  setHover,
  onFocus,
  onOpen,
}: {
  spec: BookSpec;
  looking: boolean;
  hover: boolean;
  out: boolean;
  setHover: (on: boolean) => void;
  onFocus: () => void;
  onOpen: () => void;
}) {
  const group = useRef<Group>(null!);
  const pull = useRef(0);
  const turn = useRef(0);
  const materials = useMemo(() => {
    const pages = new MeshStandardMaterial({ color: "#eadcbc", roughness: 0.95 });
    const back = new MeshStandardMaterial({ color: spec.color, roughness: 0.7 });
    const front = new MeshStandardMaterial({ map: cover(spec.entry, spec.color), roughness: 0.6 });
    const edge = new MeshStandardMaterial({ map: spine(spec.entry, spec.color), roughness: 0.55, emissive: "#ffb45a", emissiveIntensity: 0 });
    return [front, back, pages, pages, edge, pages];
  }, [spec]);
  useEffect(
    () => () =>
      materials.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      }),
    [materials],
  );
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-9 * dt);
    pull.current += ((out ? 1 : hover && looking ? 0.28 : 0) - pull.current) * k;
    turn.current += ((out ? 1 : 0) - turn.current) * (1 - Math.exp(-6 * dt));
    const g = group.current;
    g.position.set(spec.x, spec.y + spec.h / 2 + 0.025 + turn.current * 0.25, 0.22 + pull.current * 0.22 + turn.current * 0.45);
    g.rotation.set(0, -turn.current * Math.PI * 0.5, -turn.current * 0.08);
    (materials[4] as MeshStandardMaterial).emissiveIntensity = hover && looking ? 0.22 : 0;
  });
  return (
    <group ref={group}>
      <mesh
        material={materials}
        castShadow
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.documentElement.classList.add("exhibit-hover");
        }}
        onPointerOut={() => {
          setHover(false);
          document.documentElement.classList.remove("exhibit-hover");
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (looking) onOpen();
          else onFocus();
        }}
      >
        <boxGeometry args={[spec.t, spec.h, 0.32]} />
      </mesh>
      {hover && looking && !out && (
        <Html position={[0, spec.h / 2 + 0.1, 0.1]} center className="shelf-tip" zIndexRange={[5, 0]}>
          <strong>{spec.entry.title}</strong>
          <span>{[spec.entry.gameGenre, spec.entry.platform].filter(Boolean).join(" · ")}</span>
        </Html>
      )}
    </group>
  );
}

/* --------------------------- Frames and screens ------------------------- */
/**
 * Case studies hang on a wall, as paintings or as glowing screens. Like the
 * bookcase: the first click walks up to the wall, the next opens one.
 */
export function Gallery({
  entries,
  look,
  at,
  yaw = 0,
  width,
  height,
  accent,
}: {
  entries: Entry[];
  look: "frame" | "screen";
  at: V3;
  yaw?: number;
  width: number;
  height: number;
  accent: string;
}) {
  const wall = useMemo<Wall>(() => {
    const normal = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    return { center: new Vector3(at[0], at[1] + height / 2, at[2]).addScaledVector(normal, 0.1), normal, width: width + 0.3, height: height + 0.35 };
  }, [at[0], at[1], at[2], yaw, width, height]);
  const looking = useWall() === wall;
  const reading = useReading();
  const open = reading?.kind === "study" ? reading.entry.slug : undefined;
  const [hover, setHover] = useState<string>();

  const layout = useMemo(() => {
    const n = Math.max(1, entries.length);
    const cols = n <= 3 ? n : Math.ceil(n / 2);
    const rows = Math.ceil(n / cols);
    const cellW = width / cols,
      cellH = height / rows;
    const aspect = look === "screen" ? 1.6 : 1.28;
    const fw = Math.min(cellW * (look === "frame" ? 0.72 : 0.84), cellH * (look === "frame" ? 0.66 : 0.8) * aspect);
    const fh = fw / aspect;
    return entries.map((entry, i) => {
      const r = Math.floor(i / cols);
      const inRow = Math.min(cols, n - r * cols);
      const c = i - r * cols;
      return {
        entry,
        x: (c - (inRow - 1) / 2) * cellW,
        y: height - (r + 0.5) * cellH,
        w: fw,
        h: fh,
      };
    });
  }, [entries, width, height, look]);

  return (
    <group position={at} rotation={[0, yaw, 0]}>
      {/* An invisible backboard catches the first click anywhere on the wall. */}
      <mesh
        position={[0, height / 2, 0.02]}
        onClick={(e) => {
          e.stopPropagation();
          if (!looking) lookAt(wall);
        }}
      >
        <planeGeometry args={[width + 0.3, height + 0.3]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {look === "screen" && (
        <group position={[0, -at[1], 0]}>
          <Console width={width} accent={accent} />
        </group>
      )}
      {layout.map((item, i) => (
        <Exhibit
          key={item.entry.slug}
          item={item}
          index={i}
          look={look}
          accent={accent}
          looking={looking}
          hover={hover === item.entry.slug}
          open={open === item.entry.slug}
          setHover={(on) => setHover((was) => (on ? item.entry.slug : was === item.entry.slug ? undefined : was))}
          onClick={() => {
            sound.unlock();
            if (!looking) return lookAt(wall);
            window.setTimeout(() => read({ kind: "study", entry: item.entry, look }), 220);
          }}
        />
      ))}
      <pointLight position={[0, height * 0.55, 1.4]} color={look === "screen" ? "#9fe8ff" : "#ffd59a"} intensity={looking ? 4 : 2.4} distance={4.5} decay={1.6} />
    </group>
  );
}

// A low desk under the screens so they don't float.
function Console({ width, accent }: { width: number; accent: string }) {
  const geometry = useMemo(() => {
    const b = new Builder();
    b.box([0, 0.78, 0.3], [width + 0.2, 0.07, 0.55], "#4a2b19");
    for (const s of [-1, 1]) b.box([s * (width / 2), 0.39, 0.3], [0.08, 0.78, 0.5], "#3a2114");
    b.box([0, 0.5, 0.06], [width, 0.5, 0.04], shade(accent, -0.3));
    for (let k = 0; k < 6; k++) b.cyl([-width / 2 + 0.3 + k * ((width - 0.6) / 5), 0.06, 0.12], 0.02, 0.02, 0.9, "#20262e", 6, [0, 0, Math.PI / 2 - 0.2 + k * 0.08]);
    b.box([-0.5, 0.83, 0.38], [0.5, 0.03, 0.18], "#20262e");
    b.box([0.45, 0.83, 0.4], [0.16, 0.03, 0.1], "#20262e");
    return b.finish()!;
  }, [width, accent]);
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.7} />
    </mesh>
  );
}

function Exhibit({
  item,
  index,
  look,
  accent,
  looking,
  hover,
  open,
  setHover,
  onClick,
}: {
  item: { entry: Entry; x: number; y: number; w: number; h: number };
  index: number;
  look: "frame" | "screen";
  accent: string;
  looking: boolean;
  hover: boolean;
  open: boolean;
  setHover: (on: boolean) => void;
  onClick: () => void;
}) {
  const group = useRef<Group>(null!);
  const screen = useRef<MeshBasicMaterial>(null!);
  const lift = useRef(0);
  const { w, h } = item;
  const texture: Texture = useMemo(
    () => (look === "screen" ? display(item.entry, accent) : painting(item.entry, accent, index)),
    [item.entry, look, accent, index],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  const frame = useMemo(() => {
    const b = new Builder();
    const g = new Builder();
    const glows: Glow[] = [];
    if (look === "frame") {
      const t = 0.07;
      const gold = shade(palette.gold, -0.05);
      for (const s of [-1, 1]) {
        b.box([0, s * (h / 2 + t / 2), 0.03], [w + t * 2, t, 0.07], gold);
        b.box([s * (w / 2 + t / 2), 0, 0.03], [t, h, 0.07], gold);
        b.box([0, s * (h / 2 + 0.012), 0.05], [w, 0.024, 0.04], "#5a3a14");
        b.box([s * (w / 2 + 0.012), 0, 0.05], [0.024, h, 0.04], "#5a3a14");
      }
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.ball([sx * (w / 2 + t / 2), sy * (h / 2 + t / 2), 0.07], [0.04, 0.04, 0.02], palette.gold);
      // Picture lamp above the frame.
      b.box([0, h / 2 + 0.12, 0.06], [0.04, 0.1, 0.04], palette.gold);
      b.cyl([0, h / 2 + 0.17, 0.14], 0.03, 0.03, Math.min(0.5, w * 0.55), palette.gold, 10, [0, 0, Math.PI / 2]);
      g.box([0, h / 2 + 0.15, 0.14], [Math.min(0.46, w * 0.5), 0.012, 0.03], "#ffe3b0");
      glows.push({ at: [0, h / 2 + 0.13, 0.16], color: "#ffd59a", size: 0.8, flicker: 0.03 });
      b.box([0, -h / 2 - 0.13, 0.03], [0.26, 0.07, 0.015], palette.gold);
    } else {
      b.box([0, 0, 0.02], [w + 0.1, h + 0.1, 0.07], "#1a1f27");
      b.box([0, -h / 2 - 0.07, 0.05], [w * 0.3, 0.035, 0.03], "#2a313b");
      g.box([w / 2 - 0.02, -h / 2 - 0.03, 0.06], [0.025, 0.012, 0.01], "#6bffb0");
      b.box([0, 0, -0.05], [0.12, 0.12, 0.1], "#2a313b");
      glows.push({ at: [w / 2 - 0.02, -h / 2 - 0.03, 0.08], color: "#6bffb0", size: 0.18, flicker: 0.1 });
    }
    return { solid: b.finish()!, glow: g.finish(), glows };
  }, [w, h, look]);

  useFrame(({ clock }, dt) => {
    lift.current += ((open ? 1 : hover && looking ? 0.5 : 0) - lift.current) * (1 - Math.exp(-10 * dt));
    const g = group.current;
    g.position.set(item.x, item.y, 0.05 + lift.current * 0.12);
    g.scale.setScalar(1 + lift.current * 0.05);
    if (screen.current) {
      const flicker = 0.92 + Math.sin(clock.elapsedTime * 50 + index) * 0.015 + (hover && looking ? 0.25 : 0);
      screen.current.color.setScalar(flicker);
    }
  });
  return (
    <group ref={group}>
      <mesh geometry={frame.solid} castShadow>
        <meshStandardMaterial vertexColors roughness={look === "frame" ? 0.4 : 0.5} metalness={look === "frame" ? 0.45 : 0.2} />
      </mesh>
      {frame.glow && (
        <mesh geometry={frame.glow}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
      <mesh
        position={[0, 0, 0.06]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.documentElement.classList.add("exhibit-hover");
        }}
        onPointerOut={() => {
          setHover(false);
          document.documentElement.classList.remove("exhibit-hover");
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      >
        <planeGeometry args={[w, h]} />
        {look === "screen" ? (
          <meshBasicMaterial ref={screen} map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial map={texture} roughness={0.85} emissive="#ffffff" emissiveMap={texture} emissiveIntensity={hover && looking ? 0.32 : 0.14} />
        )}
      </mesh>
      <Halos glows={frame.glows} />
      {hover && looking && !open && (
        <Html position={[0, -h / 2 - 0.22, 0.1]} center className="shelf-tip" zIndexRange={[5, 0]}>
          <strong>{item.entry.title}</strong>
          <span>{studyProjects(item.entry).map((p) => p.title).join(" · ")}</span>
        </Html>
      )}
    </group>
  );
}

/* ------------------------------ The ship's crew ------------------------- */
const phoneText = (phone: string) => phone.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");

/** A gull perched on the rail, the captain's phone number above its head. */
export function PerchedGull({ at, yaw, body, wing, phone }: { at: V3; yaw: number; body: BufferGeometry; wing: BufferGeometry; phone?: string | null }) {
  const bird = useRef<Group>(null!);
  const wings = useRef<Group[]>([]);
  const [hover, setHover] = useState(false);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // Mostly still; now and then it ruffles its wings or cocks its head.
    const flap = Math.max(0, Math.sin(t * 0.7) - 0.93) * 14;
    wings.current.forEach((w, i) => w && (w.rotation.x = (i ? -1 : 1) * flap * Math.sin(t * 22) * 0.4));
    bird.current.position.y = at[1] + Math.abs(Math.sin(t * 0.9)) * 0.01 + (hover ? 0.03 : 0);
    bird.current.rotation.y = yaw + Math.sin(t * 0.45) * 0.25 + (Math.sin(t * 0.13) > 0.6 ? 0.45 : 0);
  });
  const valid = !!phone && /^0\d{9}$/.test(phone);
  return (
    <group ref={bird} position={at} rotation={[0, yaw, 0]} scale={1.6}>
      <group rotation={[-0.42, 0, 0]}>
      <mesh geometry={body} castShadow>
        <meshStandardMaterial vertexColors roughness={0.6} />
      </mesh>
      {[-1, 1].map((side, i) => (
        <group
          key={side}
          ref={(g) => {
            if (g) wings.current[i] = g;
          }}
          position={[side * 0.1, 0.07, 0.08]}
          scale={[side * 0.5, 0.5, 0.5]}
          rotation={[0, side * (Math.PI / 2 - 0.1), 0]}
        >
          <mesh geometry={wing}>
            <meshStandardMaterial vertexColors roughness={0.6} side={2} />
          </mesh>
        </group>
      ))}
      </group>
      {/* Feet on the rail. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.04, -0.12, 0.02]}>
          <cylinderGeometry args={[0.008, 0.008, 0.09, 5]} />
          <meshStandardMaterial color="#ffac21" />
        </mesh>
      ))}
      {valid && (
        <Html position={[0, 0.48, 0.12]} center zIndexRange={[6, 0]}>
          <a
            className="gull-bubble"
            href={"tel:+84" + phone!.slice(1)}
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => setHover(false)}
          >
            <span aria-hidden="true">☎</span> {phoneText(phone!)}
          </a>
        </Html>
      )}
    </group>
  );
}

/** A wooden tag tied to the mast with the contact email burnt into it. */
export function EmailTag({ at, yaw = 0, email }: { at: V3; yaw?: number; email?: string | null }) {
  const tag = useRef<Group>(null!);
  const [hover, setHover] = useState(false);
  const valid = !!email && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email);
  const texture = useMemo(
    () =>
      paint(1024, 240, (c) => {
        const g = c.createLinearGradient(0, 0, 0, 240);
        g.addColorStop(0, "#d9a96b");
        g.addColorStop(1, "#a86f3c");
        c.fillStyle = g;
        c.fillRect(0, 0, 1024, 240);
        const rand = random(3);
        for (let k = 0; k < 40; k++) {
          c.strokeStyle = "rgba(90,50,20," + (0.08 + rand() * 0.12) + ")";
          c.lineWidth = 1 + rand() * 2;
          const y = rand() * 240;
          c.beginPath();
          c.moveTo(0, y);
          c.bezierCurveTo(300, y + 8 - rand() * 16, 700, y + 8 - rand() * 16, 1024, y);
          c.stroke();
        }
        c.strokeStyle = "#5a3416";
        c.lineWidth = 8;
        c.strokeRect(14, 14, 996, 212);
        c.fillStyle = "#3a1f0a";
        c.textAlign = "center";
        c.font = "italic 34px " + SERIF;
        c.fillText("Write to the captain", 512, 74);
        let size = 66;
        c.font = "700 " + size + "px " + SERIF;
        const text = valid ? email! : "Mail coming soon";
        while (c.measureText(text).width > 800 && size > 30) c.font = "700 " + (size -= 2) + "px " + SERIF;
        c.fillText(text, 512, 168);
        icon(c, "mail", 70, 120, 64, "#3a1f0a", 2.2);
        icon(c, "mail", 954, 120, 64, "#3a1f0a", 2.2);
      }),
    [email, valid],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    tag.current.rotation.z = Math.sin(t * 1.1) * 0.035;
    tag.current.rotation.x = Math.sin(t * 0.8 + 1) * 0.04 - (hover ? 0.08 : 0);
  });
  return (
    <group position={at} rotation={[0, yaw, 0]}>
      <group ref={tag}>
        {/* Two posts down to the rails. */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.48, -0.36, -0.03]}>
            <cylinderGeometry args={[0.025, 0.03, 0.36, 6]} />
            <meshStandardMaterial color="#5e3520" roughness={0.9} />
          </mesh>
        ))}
        <mesh
          position={[0, -0.22, 0]}
          castShadow
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(true);
            document.documentElement.classList.add("exhibit-hover");
          }}
          onPointerOut={() => {
            setHover(false);
            document.documentElement.classList.remove("exhibit-hover");
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (valid) window.location.href = "mailto:" + email;
          }}
        >
          <boxGeometry args={[1.5, 0.36, 0.04]} />
          <meshStandardMaterial attach="material-0" color="#8a5a32" />
          <meshStandardMaterial attach="material-1" color="#8a5a32" />
          <meshStandardMaterial attach="material-2" color="#8a5a32" />
          <meshStandardMaterial attach="material-3" color="#8a5a32" />
          <meshStandardMaterial attach="material-4" map={texture} roughness={0.8} emissive="#ffcf8a" emissiveIntensity={hover ? 0.25 : 0} />
          <meshStandardMaterial attach="material-5" color="#8a5a32" />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.62, -0.06, 0.025]}>
            <sphereGeometry args={[0.03, 8, 6]} />
            <meshStandardMaterial color={palette.gold} metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
