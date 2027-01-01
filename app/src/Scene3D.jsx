// The drawn 3D office: the building, the people and the camera. It is its own file so that an office shown as the
// project's own picture (scene/Stage.jsx) never has to load the 3D engine.
import { Canvas } from '@react-three/fiber';
import { OrbitControls, SoftShadows } from '@react-three/drei';
import Office from './Office.jsx';
import Agent from './Agent.jsx';
import { useOffice } from './store.js';
import { BossController, BossHud } from './Boss.jsx';
import { SkyBackdrop, StudioLight, Effects, CinemaCamera } from './Look.jsx';

function Lights() {
  const sky = useOffice((s) => s.sky);
  const W = useOffice((s) => s.layout.W);
  const half = W / 2 + 4;
  const [dx, dy, dz] = sky.sunDir;
  return (
    <>
      <SoftShadows size={14} samples={12} focus={0.6} />
      <fog attach="fog" args={[sky.horizon, 45 + W, 90 + W * 2]} />
      <ambientLight intensity={sky.ambient * 0.6} color={sky.ambientColor} />
      <hemisphereLight args={[sky.hemiTop, sky.hemiBottom, sky.hemiI]} />
      <directionalLight
        position={[dx * (half + 10), dy * (half + 10), dz * (half + 10)]}
        intensity={sky.sunI}
        color={sky.sunColor}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-far={half * 4}
      />
      {/* moonlight */}
      <directionalLight position={[-12, 24, -10]} intensity={sky.moonI} color="#9fb6ff" />
    </>
  );
}

export default function Scene3D() {
  const ids = useOffice((s) => Object.keys(s.agents).join(','));
  return (
    <>
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ position: [9, 21, 25], fov: 34, near: 0.5, far: 400 }}
        onPointerMissed={() => { const s = useOffice.getState(); if (s.selected) s.select(s.selected); }}
      >
        <SkyBackdrop />
        <StudioLight />
        <Lights />
        <Office />
        {ids.split(',').map((id) => <Agent key={id} id={id} />)}
        <OrbitControls makeDefault target={[0, 0, 0.5]} maxPolarAngle={1.2} minDistance={8} maxDistance={45} enableDamping dampingFactor={0.08} />
        <BossController />
        <CinemaCamera />
        <Effects />
      </Canvas>
      <BossHud />
    </>
  );
}
