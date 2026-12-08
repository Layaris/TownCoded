import { useMemo } from 'react';
import { Color, LatheGeometry, Vector2 } from 'three';
import { SpiritEffectMesh } from './SpiritEffectMesh';

const gold = new Color('#b38d57');
const pale = new Color('#e3c38a');

export function AuraPreviewPedestal({ night }: { night: boolean }) {
  const { plinth, bands } = useMemo(() => {
    const profile = [
      [.001, -.265], [1.03, -.265], [1.17, -.251], [1.23, -.208], [1.23, -.143],
      [1.195, -.110], [1.205, -.088], [1.205, -.052], [1.177, -.013], [1.125, -.002], [.001, -.002],
    ].map(([radius, y]) => new Vector2(radius, y));
    const rim = new SpiritEffectMesh();
    rim.arc(1.223, -.196, 0, Math.PI * 2, .008, gold);
    rim.arc(1.137, .0006, 0, Math.PI * 2, .008, pale);
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10 + .11;
      rim.arc(1.094, .001, a, .098, .011, gold);
    }
    return { plinth: new LatheGeometry(profile, 58), bands: rim.build() };
  }, []);
  return (
    <group name="aura-pedestal">
      <mesh geometry={plinth} receiveShadow>
        <meshStandardMaterial color={night ? '#697b81' : '#9ba997'} roughness={.47} metalness={.09} />
      </mesh>
      <mesh geometry={bands}>
        <meshStandardMaterial vertexColors roughness={.37} metalness={.22} />
      </mesh>
    </group>
  );
}
