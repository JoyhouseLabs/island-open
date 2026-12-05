// A local development fixture: every species in the registry, side by side,
// each drawn by its own mesh file. Never reads accounts or writes saves, and
// is not part of the build entry. Open /animal-preview.html after adding an
// animal to see it walk, call, eat and rest next to the others;
// /animal-preview.html?only=fox,panda shows just those, larger.
import { useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { OrbitControls } from "@react-three/drei";
import { SPECIES, speciesProfiles, type Species } from "@island/contracts";
import { AnimalMesh, type AnimalAction, type AnimalAnim } from "./animals/AnimalMesh";
import "./styles.css";

const COLUMNS = 4;
const GAP = 3.4;
/** The actions shown in turn, so every pose of a new mesh gets a look. */
const CYCLE: { action: AnimalAction; until: number; mouth: number }[] = [
  { action: "none", until: 4, mouth: 0 },
  { action: "sniff", until: 6, mouth: 0 },
  { action: "greet", until: 8.5, mouth: 0.8 },
  { action: "browse", until: 10.5, mouth: 0 },
  { action: "rest", until: 14, mouth: 0 },
];
const CYCLE_END = CYCLE[CYCLE.length - 1]!.until;

/** Which species to show: all, or the `only` list from the address. */
const shown = (() => {
  const only = new URLSearchParams(location.search).get("only");
  const wanted = only?.split(",").map((id) => id.trim()).filter((id) => id);
  return wanted ? SPECIES.filter((species) => wanted.includes(species)) : SPECIES;
})();

const anims = Object.fromEntries(
  SPECIES.map((species, i) => [
    species,
    { phase: i * 0.4, moving: true, action: "none", mouth: 0, air: 0 },
  ]),
) as Record<Species, AnimalAnim>;

/** The animal's name on the grass in front of it, kept where the camera puts
 *  that spot. A plain element moved every frame; no second React root. */
function NameTag({ species }: { species: Species }) {
  const anchor = useRef<T.Group>(null);
  const spot = useMemo(() => new T.Vector3(), []);
  const { gl, camera, size } = useThree();
  const el = useMemo(() => {
    const node = document.createElement("span");
    node.textContent = `${speciesProfiles[species].label} · ${species}`;
    Object.assign(node.style, {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "4px 12px",
      borderRadius: "999px",
      fontSize: "13px",
      background: "#f8f9efee",
      color: "#5a6b4f",
      whiteSpace: "nowrap",
      boxShadow: "0 2px 8px #0002",
      pointerEvents: "none",
    } satisfies Partial<CSSStyleDeclaration>);
    return node;
  }, [species]);
  useEffect(() => {
    const parent = gl.domElement.parentNode!;
    parent.appendChild(el);
    return () => el.remove();
  }, [el, gl]);
  useFrame(() => {
    if (!anchor.current) return;
    const v = anchor.current.getWorldPosition(spot).project(camera);
    const seen = v.z > -1 && v.z < 1;
    el.style.visibility = seen ? "visible" : "hidden";
    el.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`;
  });
  return <group ref={anchor} position={[0, 0.02, 1.3]} />;
}

/** Steps every animal through the actions in turn; the legs keep walking
 *  except while resting. */
function AnimDriver() {
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current = (t.current + dt) % CYCLE_END;
    const step = CYCLE.find((s) => t.current < s.until)!;
    for (const anim of Object.values(anims)) {
      anim.phase += dt * 1.6;
      anim.moving = step.action !== "rest";
      anim.action = step.action;
      anim.mouth =
        step.mouth > 0 ? 0.3 + 0.4 * Math.abs(Math.sin(anim.phase * 4)) : 0;
      // The birds lift off while greeting. On the island they read `air`
      // from their own flight.
      anim.air = step.action === "greet" ? 1 : 0;
    }
  });
  return null;
}

function Fixture() {
  // Rows of four, the last row centred; a single animal stands in the middle.
  const columns = Math.min(COLUMNS, shown.length);
  const rows = Math.ceil(shown.length / columns);
  const spots = useMemo(
    () =>
      shown.map((species, i) => ({
        species,
        x: (i % columns - (columns - 1) / 2) * GAP,
        z: (Math.floor(i / columns) - (rows - 1) / 2) * GAP,
      })),
    [],
  );
  // The closer the fewer rows: the stage fills about the same of the view, and
  // a giraffe keeps its head in it.
  const [cameraY, cameraZ] =
    rows === 1 ? [3.4, 8.5] : rows === 2 ? [6.6, 12] : [11, 13];
  return (
    <main className="app">
      <div className="scene">
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{
            position: [0, cameraY, cameraZ],
            fov: 38,
            near: 0.5,
            far: 200,
          }}
          gl={{ antialias: true }}
          onCreated={({ gl }) => {
            gl.toneMapping = T.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.05;
          }}
        >
          <color attach="background" args={["#c9e4f2"]} />
          <ambientLight intensity={1.2} />
          <hemisphereLight args={["#eaf5e5", "#7b8d6b", 1.8]} />
          <directionalLight
            position={[55, 95, 40]}
            color="#fff0cd"
            intensity={2.6}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
            shadow-camera-far={200}
            shadow-bias={-0.0005}
            shadow-normalBias={0.05}
          />
          <mesh rotation-x={-Math.PI / 2} receiveShadow position={[0, -0.01, 0]}>
            <circleGeometry args={[14, 48]} />
            <meshStandardMaterial color="#a5c77e" roughness={1} />
          </mesh>
          <AnimDriver />
          {spots.map(({ species, x, z }, i) => (
            <group key={species} position={[x, 0, z]}>
              <group
                name={`preview-${species}`}
                rotation={[0, 0.35 + (i % 2) * -0.7, 0]}
              >
                <AnimalMesh species={species} anim={anims[species]} />
              </group>
              <NameTag species={species} />
            </group>
          ))}
          <OrbitControls
            target={[0, 1.2, 0]}
            enablePan={false}
            minDistance={6}
            maxDistance={40}
          />
        </Canvas>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Fixture />);
