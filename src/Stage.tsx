import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { rooms, useRoom } from "./rooms";
import { daylight, hanoiHour } from "./clock";

const Campus = lazy(() => import("./Campus"));

/*
 * One live village serves both the homepage cover and the playable world.
 * Pages render an empty slot and the stage parks its canvas in whichever slot
 * is mounted. Moving between them happens behind a bank of cloud: the clouds
 * roll in, the page changes and the canvas is resized while nobody can see
 * it, then the clouds part as the camera drops toward the new view. The WebGL
 * context survives navigation, so the village never reloads.
 */
export type StageMode = "hero" | "world";
type Slot = { el: HTMLElement; mode: StageMode };
type Veil = "clear" | "cover" | "part";
const state = {
  slot: null as Slot | null,
  failed: false,
  veil: (location.pathname === "/world" ? "cover" : "clear") as Veil,
  /** Set while the clouds wait for the next view to be ready. */
  waiting: location.pathname === "/world",
  /** The slot the clouds are hiding; they part only once another one shows. */
  leaving: null as Slot | null,
};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const setVeil = (veil: Veil) => {
  state.veil = veil;
  emit();
};
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
if (state.veil === "cover") document.documentElement.classList.add("veil-instant");

const host = document.createElement("div");
host.className = "stage";
let lastMode: StageMode = "hero";

/** Roll the clouds in, then run `go` (a navigation) once the screen is covered. */
export function travel(go: () => void) {
  if (reducedMotion() || state.veil === "cover") return go();
  state.waiting = true;
  state.leaving = state.slot;
  setVeil("cover");
  window.setTimeout(go, 720);
}

/** Ref for the element the village should fill on this page. */
export function useStageSlot(mode: StageMode) {
  return useCallback(
    (el: HTMLElement | null) => {
      if (el) {
        state.slot = { el, mode };
        emit();
      } else if (state.slot?.mode === mode) {
        // Leaving without travel() (the back button): cover the cut at once.
        if (state.slot.el.contains(host) && state.veil === "clear" && !reducedMotion()) {
          state.waiting = true;
          state.veil = "cover";
          document.documentElement.classList.add("veil-instant");
        }
        host.hidden = true;
        document.body.append(host);
        state.slot = null;
        state.leaving = null;
        emit();
      }
    },
    [mode],
  );
}

/** True once the village failed to start (no WebGL, lost context, chunk error). */
export function useStageFailed() {
  return useSyncExternalStore(subscribe, () => state.failed);
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    state.failed = true;
    emit();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const frames = (n: number, then: () => void) =>
  n <= 0 ? then() : void requestAnimationFrame(() => frames(n - 1, then));

// Puffs spread over the screen; each drifts in from beyond the nearest edge
// and, when the clouds part, carries on outward.
const puffs = Array.from({ length: 24 }, (_, i) => {
  const col = i % 6,
    row = Math.floor(i / 6);
  const x = 2 + col * 19 + ((i * 37) % 9) - 4;
  const y = 4 + row * 30 + ((i * 53) % 13) - 6;
  return {
    x,
    y,
    dx: (x - 50) * 1.5,
    dy: (y - 50) * 1.3,
    size: 30 + ((i * 29) % 24),
    delay: (i * 23) % 170,
  };
});

function Clouds({ veil }: { veil: Veil }) {
  // Tint the bank by the village clock: pearly by day, peach at dusk, slate at night.
  const tone = useMemo(() => {
    const day = daylight(hanoiHour());
    return day > 0.6 ? "day" : 4 * day * (1 - day) > 0.45 ? "dusk" : "night";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [veil]);
  return (
    <div className={"clouds " + veil + " " + tone} aria-hidden="true">
      <div className="clouds-fill" />
      {puffs.map((p, i) => (
        <span
          key={i}
          style={
            {
              "--x": p.x + "%",
              "--y": p.y + "%",
              "--dx": p.dx + "vw",
              "--dy": p.dy + "vh",
              "--s": p.size + "vmax",
              "--d": p.delay + "ms",
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export default function Stage() {
  const current = useSyncExternalStore(subscribe, () => state.slot);
  const veil = useSyncExternalStore(subscribe, () => state.veil);
  const broken = useStageFailed();
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(reducedMotion);
  const { active, select } = useRoom();
  const shade = useMemo(() => {
    const el = document.createElement("div");
    el.className = "stage-shade";
    return el;
  }, []);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  if (current && !started) setStarted(true);
  if (current) lastMode = current.mode;
  const mode = current?.mode ?? lastMode;

  useLayoutEffect(() => {
    if (!shade.isConnected) host.append(shade);
    host.classList.toggle("hero", mode === "hero");
    if (!current) return;
    host.hidden = false;
    current.el.append(host);
  }, [current, mode, shade]);
  useEffect(() => void host.classList.toggle("ready", ready), [ready]);

  // Part the clouds once the canvas sits in its new slot and has drawn a few
  // frames there (the first can stall on shader compiles).
  useEffect(() => {
    if (!state.waiting || veil !== "cover") return;
    let live = true;
    const reveal = () => {
      if (!live) return;
      state.waiting = false;
      state.leaving = null;
      document.documentElement.classList.remove("veil-instant");
      setVeil("part");
    };
    if (broken || (current && current !== state.leaving && ready)) {
      frames(5, () => window.setTimeout(reveal, 150));
    } else if (!current && !state.leaving) {
      // Arrived on a page without the village: just lift the clouds.
      const timer = window.setTimeout(() => !state.slot && reveal(), 300);
      return () => {
        live = false;
        clearTimeout(timer);
      };
    }
    return () => {
      live = false;
    };
  }, [veil, current, ready, broken]);
  useEffect(() => {
    if (veil !== "part") return;
    const timer = window.setTimeout(() => setVeil("clear"), 1800);
    return () => clearTimeout(timer);
  }, [veil]);

  const hero = mode === "hero";
  return (
    <>
      <Clouds veil={veil} />
      {started &&
        !broken &&
        createPortal(
          <Boundary>
            <Suspense fallback={null}>
              <Campus
                rooms={rooms}
                active={hero ? undefined : active}
                onSelect={select}
                hero={hero}
                still={reduced && hero}
                onReady={() => setReady(true)}
              />
            </Suspense>
          </Boundary>,
          host,
        )}
    </>
  );
}
