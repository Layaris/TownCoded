/** The same warm studio light for profile, wardrobe and shop previews. */
export function PreviewLighting({ shadows = false }: { shadows?: boolean }) {
  return (
    <>
      <hemisphereLight args={['#fff2dc', '#b0aaac', 1.43]} />
      <directionalLight position={[-3.5, 7, 4.5]} color="#fff1dd" intensity={1.82} castShadow={shadows}
        shadow-mapSize={[1024, 1024]} shadow-normalBias={.018} shadow-bias={-.0002} />
      <directionalLight position={[6, 3, -7]} color="#d4e3ff" intensity={.62} />
    </>
  );
}
