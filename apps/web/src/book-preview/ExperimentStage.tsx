import {
  Component,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";

type Props = {
  height: number;
  compare: boolean;
  cylinder: boolean;
  flat: boolean;
  cameraKey: number;
};
function FitCamera({
  compare,
  cameraKey,
}: {
  compare: boolean;
  cameraKey: number;
}) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    camera.zoom = Math.min(size.width / (compare ? 7.7 : 5), size.height / 5.2);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, compare, invalidate]);
  useLayoutEffect(() => {
    camera.position.set(compare ? 0 : 6, 5, 8);
    camera.lookAt(0, 0.55, 0);
    invalidate();
  }, [camera, cameraKey, compare, invalidate]);
  return null;
}
function ContextGuard({ onLost }: { onLost: () => void }) {
  const { gl } = useThree();
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [gl, onLost]);
  return null;
}
function Form({
  height,
  cylinder,
  x = 0,
  quiet = false,
}: {
  height: number;
  cylinder: boolean;
  x?: number;
  quiet?: boolean;
}) {
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, -0.11, 0]} receiveShadow>
        <cylinderGeometry args={[1.25, 1.25, 0.16, 64]} />
        <meshStandardMaterial color="#e5dac4" roughness={0.95} />
      </mesh>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[cylinder ? 1 : 0, 1, height, 64]} />
        <meshStandardMaterial
          color={quiet ? "#b6bfb0" : cylinder ? "#6c9995" : "#c47a5c"}
          roughness={0.73}
          metalness={0.02}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, 0]}>
        <ringGeometry args={[1.02, 1.045, 64]} />
        <meshBasicMaterial color={quiet ? "#8c9d8a" : "#a86648"} />
      </mesh>
    </group>
  );
}
function FlatView({
  height,
  compare,
  cylinder,
}: Omit<Props, "flat" | "cameraKey">) {
  const shape = (h: number, x: number, quiet = false) => {
    const y = 290 - h * 62;
    return (
      <g transform={`translate(${x},0)`}>
        {cylinder ? (
          <>
            <path
              d={`M-50 ${y} L-50 290 Q0 318 50 290 L50 ${y}`}
              fill="#77a19a"
              stroke="#365a54"
              strokeWidth="2"
            />
            <ellipse
              cy={y}
              rx="50"
              ry="14"
              fill="#a4c4b8"
              stroke="#365a54"
              strokeWidth="2"
            />
          </>
        ) : (
          <>
            <path
              d={`M0 ${y} L-50 290 Q0 317 50 290 Z`}
              fill={quiet ? "#b6bfb0" : "#c47a5c"}
              stroke="#785440"
              strokeWidth="2"
            />
            <path
              d="M-50 290 Q0 265 50 290"
              fill="none"
              stroke="#785440"
              strokeDasharray="4 4"
            />
          </>
        )}
        <line
          x1="65"
          y1={y}
          x2="65"
          y2="290"
          stroke="#365a54"
          strokeDasharray="4 4"
        />
        <text x="72" y={(y + 290) / 2} fontSize="15" fill="#253d39">
          高 {h.toFixed(1)}
        </text>
        {!compare && (
          <text x="0" y="340" textAnchor="middle" fontSize="16" fill="#253d39">
            {cylinder ? "圆柱" : "圆锥"}
          </text>
        )}
      </g>
    );
  };
  return (
    <div className="flat-model">
      <svg
        viewBox="0 0 500 370"
        role="img"
        aria-label={`平面示意：${cylinder ? "圆柱" : "圆锥"}，高${height.toFixed(1)}，底面半径保持1`}
      >
        <line x1="30" y1="306" x2="470" y2="306" stroke="#c2b79c" />
        {compare && shape(1.4, 135, true)}
        {shape(height, compare ? 335 : 230)}
      </svg>
      <p>平面示意 · 虚线表示看不见的边界或高度</p>
    </div>
  );
}
class Boundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
export default function ExperimentStage(props: Props) {
  const [lost, setLost] = useState(false);
  const fallback = (
    <FlatView
      height={props.height}
      compare={props.compare}
      cylinder={props.cylinder}
    />
  );
  if (props.flat || lost)
    return (
      <>
        {lost && (
          <p role="status">三维暂时不可用，已保留实验并切到平面示意。</p>
        )}
        {fallback}
      </>
    );
  return (
    <Boundary fallback={fallback}>
      <Canvas
        frameloop="demand"
        shadows
        dpr={[1, 1.5]}
        orthographic
        camera={{ position: [6, 5, 8], zoom: 65, near: 0.1, far: 80 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ContextGuard onLost={() => setLost(true)} />
        <FitCamera compare={props.compare} cameraKey={props.cameraKey} />
        <ambientLight intensity={1.8} />
        <directionalLight
          position={[-3, 7, 5]}
          intensity={3.4}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-normalBias={0.04}
        />
        <directionalLight
          position={[5, 2, -4]}
          intensity={1.2}
          color="#d5e7de"
        />
        <group position={[0, -0.8, 0]}>
          {props.compare && (
            <Form height={1.4} cylinder={false} x={-1.55} quiet />
          )}
          <Form
            height={props.height}
            cylinder={props.cylinder}
            x={props.compare ? 1.55 : 0}
          />
          <ContactShadows
            key={`${props.height}:${props.cylinder}`}
            position={[0, -0.22, 0]}
            opacity={0.28}
            scale={12}
            blur={2.8}
            far={5}
            resolution={256}
            frames={1}
          />
        </group>
        <OrbitControls
          makeDefault
          enableRotate={!props.compare}
          enablePan={false}
          enableZoom={false}
          minPolarAngle={0.2}
          maxPolarAngle={1.5}
          target={[0, 0.55, 0]}
        />
      </Canvas>
    </Boundary>
  );
}
