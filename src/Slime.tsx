import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils, Mesh } from "three";

export default function Slime({
  moving,
  paused,
}: {
  moving: RefObject<number>;
  paused: boolean;
}) {
  const body = useRef<Group>(null!);
  const eyes = useRef<Group>(null!);
  const shadow = useRef<Mesh>(null!);
  const elapsed = useRef(0);
  const phase = useRef(0);
  useFrame(({ invalidate }, dt) => {
    if (paused || document.hidden) return;
    const delta = Math.min(dt, 0.06);
    elapsed.current += delta;
    const t = elapsed.current;
    phase.current += delta * 9;
    const hop = moving.current ? Math.abs(Math.sin(phase.current)) : 0;
    const squash = moving.current
      ? 0.8 + 0.32 * hop
      : 1 + 0.045 * Math.sin(t * 3.8);
    const jelly = body.current;
    jelly.position.y = MathUtils.damp(jelly.position.y, hop * 0.56, 22, delta);
    jelly.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    jelly.rotation.z = MathUtils.damp(
      jelly.rotation.z,
      -moving.current * 0.12,
      12,
      delta,
    );
    eyes.current.scale.y = Math.max(
      0.07,
      Math.min(1, Math.abs((t % 3.6) - 3.4) * 12),
    );
    shadow.current.scale.setScalar(1 - 0.22 * hop);
    invalidate();
  });
  return (
    <>
      <mesh
        ref={shadow}
        position={[0, 0.025, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[0.88, 32]} />
        <meshBasicMaterial
          color="#4d213e"
          transparent
          opacity={0.3}
          depthWrite={false}
        />
      </mesh>
      <group ref={body}>
        <group position={[0, 0.73, 0]} rotation={[-0.58, 0.09, 0]}>
          <mesh scale={[1.04, 0.91, 0.96]}>
            <sphereGeometry args={[1, 36, 24]} />
            <meshStandardMaterial
              color="#0087ff"
              emissive="#0036a2"
              roughness={0.18}
            />
          </mesh>
          <group ref={eyes} position={[0, 0.03, 0.89]}>
            {[-1, 1].map((side) => (
              <group key={side} position={[side * 0.32, 0, 0]}>
                <mesh scale={[0.106, 0.18, 0.064]}>
                  <sphereGeometry args={[1, 16, 12]} />
                  <meshBasicMaterial color="#0a183e" />
                </mesh>
                <mesh position={[-0.019, 0.062, 0.062]}>
                  <sphereGeometry args={[0.034, 10, 8]} />
                  <meshBasicMaterial color="white" />
                </mesh>
              </group>
            ))}
          </group>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * 0.52, -0.135, 0.815]}
              scale={[0.135, 0.075, 0.04]}
            >
              <sphereGeometry args={[1, 14, 8]} />
              <meshBasicMaterial color="#ff8db2" />
            </mesh>
          ))}
          <mesh position={[0, -0.092, 0.961]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.119, 0.028, 8, 20, Math.PI]} />
            <meshBasicMaterial color="#081c49" />
          </mesh>
          <mesh
            position={[-0.43, 0.49, 0.705]}
            rotation={[0, -0.4, 0.52]}
            scale={[0.184, 0.085, 0.04]}
          >
            <sphereGeometry args={[1, 14, 8]} />
            <meshBasicMaterial color="#c9faff" />
          </mesh>
        </group>
        <group position={[0, 1.58, -0.18]}>
          <mesh>
            <cylinderGeometry args={[0.04, 0.06, 0.5, 8]} />
            <meshStandardMaterial color="#4f9225" />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * 0.19, 0.22, 0]}
              rotation={[0, 0, side * 0.45]}
              scale={[0.29, 0.126, 0.18]}
            >
              <sphereGeometry args={[1, 12, 8]} />
              <meshStandardMaterial
                color={side === 1 ? "#a3f01c" : "#58c72d"}
              />
            </mesh>
          ))}
        </group>
      </group>
    </>
  );
}
