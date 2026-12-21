import { useLocation, useSearchParams } from "react-router-dom";

export const rooms = [
  { id: "studio", name: "Game Studio", domain: "gameplay" },
  { id: "optimization", name: "Optimization Center", domain: "optimization" },
  { id: "rendering", name: "Rendering Lab", domain: "rendering" },
  { id: "physics", name: "Physics & AI Lab", domain: "physics" },
  { id: "liveops", name: "LiveOps Hub", domain: "liveops" },
  { id: "contact", name: "About / Contact", domain: "contact" },
];

/** The open room lives in `?room=` so links and the back button can reach it. */
export function useRoom() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const room =
    location.pathname === "/world" ? rooms.find((item) => item.id === params.get("room")) : undefined;
  const active = room?.id;
  const select = (id?: string) => {
    if (id && id === active) {
      document.querySelector<HTMLElement>(".world-panel")?.focus({ preventScroll: true });
      return;
    }
    setParams(id ? { room: id } : {}, { replace: true, state: location.state });
  };
  return { room, active, select };
}
