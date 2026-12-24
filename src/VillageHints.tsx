import { useEffect, useState, type RefObject } from "react";
import { useLocale } from "./locale";

const tips = {
  studio: [
    "Come browse my project books in the Game Studio!",
    "Open the Slide Jam book in the Game Studio.",
    "Wonder how bots think? Visit the Game Studio gallery.",
    "How do I score a voice? See the Game Studio gallery!",
  ],
  optimization: [
    "Visit the clock tower to see how I render 3,000 keys.",
    "The clock tower has a trick for smoother shader loading.",
    "Wonder how I preload monsters? Visit the clock tower!",
    "See how I reset an entire map in the clock tower.",
  ],
  rendering: [
    "Want to paint a character? Visit the Rendering Lab!",
    "Why do wheels spin backwards? Check the purple dome!",
    "See how skies blend in the Rendering Lab.",
    "The purple dome has a gallery of shader tricks!",
  ],
  physics: [
    "How do bots spot camouflage? Cross the bridge to find out!",
    "Meet the jumping bots in the Physics & AI Lab!",
    "Try the house across the bridge for active ragdolls.",
    "See how bike riders use IK in the Physics & AI Lab.",
  ],
  liveops: [
    "See the seasonal towers inside the orange house!",
    "Visit LiveOps to see how I tune a boss remotely.",
    "From a mic to Google Play in a week? Visit LiveOps!",
    "How does a match resume after an ad? Head to LiveOps.",
  ],
  contact: [
    "My letters are on the ship. Come read one!",
    "Need my email? Look for the sign on the ship.",
    "Sail over to the ship and meet my mail pigeon!",
    "Looking for my CV? Open the letters on the ship.",
  ],
};

// Keep one shuffled deck across room visits. Each tip goes to the back
// after use, so even repeated visits to the same door rotate its lines.
function makePicker() {
  const deck = Object.entries(tips).flatMap(([room, lines]) => lines.map(text => ({ room, text })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  let previous = "";
  return (nearby?: string) => {
    const index = deck.findIndex(tip => nearby ? tip.room === nearby : tip.room !== previous);
    const [tip] = deck.splice(Math.max(index, 0), 1);
    deck.push(tip);
    previous = tip.room;
    return tip.text;
  };
}

export function VillageHints({ anchor, enabled, nearby }: {
  anchor: RefObject<HTMLDivElement | null>;
  enabled: boolean;
  nearby?: string;
}) {
  const { t } = useLocale();
  const [pick] = useState(makePicker);
  const [line, setLine] = useState("");
  useEffect(() => {
    setLine("");
    if (!enabled) return;
    let timer: number;
    function show(room?: string) {
      setLine(pick(room));
      timer = window.setTimeout(() => {
        setLine("");
        timer = window.setTimeout(() => show(), 6500);
      }, 6000);
    }
    timer = window.setTimeout(() => show(nearby), nearby ? 900 : 2800);
    return () => window.clearTimeout(timer);
  }, [enabled, nearby, pick]);
  return enabled && line ? (
    <div ref={anchor} className="slime-hint">
      <span>{t(line)}</span>
    </div>
  ) : null;
}
