import { Canvas } from "@react-three/fiber";
import { useMemo } from "react";
import RendererCleanup from "../RendererCleanup";
import { CreationModel } from "../creations/CreationModel";
import { creationTemplate } from "../creations/templates";
import type { PracticeSetting } from "@island/contracts";

type Point = [number, number, number];
function Block({ at, size, color }: { at: Point; size: Point; color: string }) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

function FlowerPot() {
  return (
    <group>
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.29, 0.21, 0.36, 12]} />
        <meshStandardMaterial color="#c48164" />
      </mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} rotation={[0, i * 2.1, 0]}>
          <mesh position={[0.06, 0.56, 0]} rotation={[0, 0, -0.24]}>
            <cylinderGeometry args={[0.018, 0.018, 0.52, 6]} />
            <meshStandardMaterial color="#59794d" />
          </mesh>
          <mesh
            position={[0.14, 0.59, 0]}
            rotation={[0, 0, -0.8]}
            scale={[0.07, 0.16, 0.035]}
          >
            <icosahedronGeometry />
            <meshStandardMaterial color="#739766" />
          </mesh>
          <group position={[0.12, 0.82, 0]}>
            {[0, 1, 2, 3, 4].map((p) => (
              <mesh
                key={p}
                position={[
                  Math.cos(p * 1.2566) * 0.07,
                  0,
                  Math.sin(p * 1.2566) * 0.07,
                ]}
                scale={[0.085, 0.055, 0.085]}
              >
                <icosahedronGeometry />
                <meshStandardMaterial color="#edbc83" />
              </mesh>
            ))}
            <mesh position={[0, 0.04, 0]}>
              <icosahedronGeometry args={[0.056]} />
              <meshStandardMaterial color="#b97b3c" />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

export default function RoomView({
  theme,
  flowerAtWindow,
}: {
  theme: PracticeSetting;
  flowerAtWindow: boolean;
}) {
  const models = useMemo(
    () => ({
      lamp: creationTemplate("lamp").blueprint,
      table: creationTemplate("table").blueprint,
      chair: creationTemplate("chair").blueprint,
    }),
    [],
  );
  const night = theme === "evening";
  return (
    <Canvas
      shadows
      frameloop="demand"
      dpr={[1, 1.5]}
      camera={{ position: [5.9, 4.5, 7.6], fov: 39 }}
      onCreated={({ camera }) => camera.lookAt(0, 1.25, 0)}
    >
      <RendererCleanup />
      <hemisphereLight
        args={[night ? "#dae7f1" : "#fff7dd", "#a49b85", 1.65]}
      />
      <directionalLight
        position={[-3, 6, 4]}
        intensity={night ? 1.3 : 2.6}
        castShadow
        shadow-mapSize={[512, 512]}
        shadow-normalBias={0.02}
      />
      <Block at={[0, -0.11, 0]} size={[5.4, 0.22, 3.8]} color="#b59270" />
      <Block
        at={[0, 0.035, 0]}
        size={[5.3, 0.07, 3.7]}
        color={night ? "#69777b" : "#d6bd91"}
      />
      <Block
        at={[0, 1.88, -1.65]}
        size={[4.8, 2.95, 0.12]}
        color={night ? "#617783" : "#d6e5c8"}
      />
      <Block at={[0, 0.52, -1.48]} size={[5, 0.14, 0.42]} color="#b98e65" />
      {[-2.35, 0, 2.35].map((x) => (
        <Block
          key={x}
          at={[x, 1.99, -1.53]}
          size={[0.11, 2.91, 0.14]}
          color="#c8a57f"
        />
      ))}
      {[1.95, 3.41].map((y) => (
        <Block
          key={y}
          at={[0, y, -1.51]}
          size={[4.84, 0.1, 0.12]}
          color="#c8a57f"
        />
      ))}
      <group position={[-0.65, 0.08, 0.05]}>
        <CreationModel blueprint={models.table} />
      </group>
      <group position={[1.64, 0.08, 0.5]} rotation={[0, -0.8, 0]} scale={0.84}>
        <CreationModel blueprint={models.chair} />
      </group>
      <group
        position={flowerAtWindow ? [1.46, 0.61, -1.47] : [-1.42, 1.59, -0.14]}
      >
        <FlowerPot />
      </group>
      <group position={[-0.22, 1.59, 0.14]}>
        {theme === "rehearsal" ? (
          <group>
            <mesh castShadow position={[0, 0.23, 0]}>
              <cylinderGeometry args={[0.41, 0.38, 0.46, 16]} />
              <meshStandardMaterial color="#ab6751" />
            </mesh>
            <mesh position={[0, 0.48, 0]}>
              <cylinderGeometry args={[0.42, 0.42, 0.04, 16]} />
              <meshStandardMaterial color="#efcf9b" />
            </mesh>
            <group rotation={[0, 0.4, 0]}>
              <Block
                at={[0.05, 0.527, 0]}
                size={[0.92, 0.044, 0.045]}
                color="#72563f"
              />
            </group>
          </group>
        ) : theme === "model" ? (
          <group rotation={[0, -0.15, 0]}>
            <Block
              at={[0, 0.04, 0]}
              size={[1.52, 0.08, 1.04]}
              color="#92a57b"
            />
            <mesh position={[-0.34, 0.1, 0]} scale={[0.27, 0.025, 0.4]}>
              <sphereGeometry args={[1, 16, 8]} />
              <meshStandardMaterial color="#82b8be" />
            </mesh>
            <Block
              at={[0.29, 0.29, 0]}
              size={[0.67, 0.08, 0.21]}
              color="#ac754e"
            />
            {[-0.23, 0.23].map((x) => (
              <Block
                key={x}
                at={[0.29 + x, 0.165, 0]}
                size={[0.075, 0.17, 0.14]}
                color="#6a5e47"
              />
            ))}
          </group>
        ) : theme === "kitchen" ? (
          <group rotation={[0, 0.3, 0]}>
            <Block
              at={[0, 0.04, 0]}
              size={[0.44, 0.08, 0.77]}
              color="#304841"
            />
            <Block
              at={[0, 0.1, 0]}
              size={[0.34, 0.025, 0.61]}
              color="#92baa9"
            />
          </group>
        ) : (
          <group scale={0.52}>
            <CreationModel blueprint={models.lamp} />
          </group>
        )}
      </group>
    </Canvas>
  );
}
