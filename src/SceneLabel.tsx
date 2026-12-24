import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Group, Vector3 } from "three";
import { lookAt, type Wall } from "./roomView";
import type { V3 } from "./geo";

type Props = {
  at: V3;
  text: string;
  detail?: string;
  wall?: Wall;
  href?: string;
};

// Keep a single hit target for the lifetime of its 3D anchor. The label lives
// beside the canvas, so it can be removed without unmounting a second React root.
export function SceneLabel({ at, text, detail, wall, href }: Props) {
  const anchor = useRef<Group>(null!);
  const canvas = useThree((state) => state.gl.domElement);
  const projected = useMemo(() => new Vector3(), []);
  const label = useMemo(() => {
    if (href) {
      const link = document.createElement("a");
      link.href = href;
      link.className = "scene-label phone-bubble";
      return link;
    }
    if (wall) {
      const button = document.createElement("button");
      button.className = "scene-label exhibit-action";
      return button;
    }
    const tip = document.createElement("div");
    tip.className = "scene-label shelf-tip";
    return tip;
  }, [href, wall]);
  useLayoutEffect(() => {
    label.textContent = text;
    if (wall) label.setAttribute("aria-label", text);
    if (detail) {
      const sub = document.createElement("span");
      sub.textContent = detail;
      label.append(sub);
    }
    label.onclick = wall ? () => lookAt(wall) : null;
    label.hidden = true;
    canvas.parentElement?.append(label);
    return () => label.remove();
  }, [canvas, label, text, detail, wall]);
  useFrame(({ camera, size }) => {
    anchor.current.getWorldPosition(projected).project(camera);
    const hidden = Math.abs(projected.z) > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1;
    if (label.hidden !== hidden) label.hidden = hidden;
    if (label.hidden) return;
    const margin = label.offsetWidth / 2 + 8;
    const x = Math.max(margin, Math.min(size.width - margin, (1 + projected.x) * size.width / 2));
    const y = (1 - projected.y) * size.height / 2;
    const transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
    if (label.style.transform !== transform) label.style.transform = transform;
  });
  return <group ref={anchor} position={at} />;
}
