import { useEffect, useMemo } from 'react';
import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, type BufferGeometry } from 'three';
import type { SeasonTheme } from '@towncoded/shared';
import { combinedPaint, makeLand } from './Diorama';
import { seeded } from './voxel';

type Painted = { geometry: BufferGeometry; color: string };

const canopy: Record<SeasonTheme, string[]> = {
  sakura: ['#b78f9a', '#d0a1ad', '#ddb0bb', '#779578'],
  matsuri: ['#66907c', '#7e9e84', '#91aa8a', '#4e8378'],
  momiji: ['#a46554', '#cc875f', '#d19869', '#8d7755'],
  yuki: ['#97aaa9', '#b8cece', '#d9e0de', '#7a989d'],
};

const roofColors = [
  ['#5d7b79', '#456e69', '#597987'],
  ['#98665f', '#ad795e', '#726983'],
  ['#778391', '#536c89', '#63737c'],
  ['#6f8273', '#527d73', '#9d7865'],
];

/** Low-detail, inhabited miniatures for the distant islands in the public world. */
function village(id: number, population: number, season: SeasonTheme) {
  const random = seeded('horizon:' + id);
  const greenery = canopy[season], snowy = season === 'yuki';
  const groundRadius = 4.8 + 1.1 * random() + Math.min(1.1, population * .055);
  const rock = makeLand('horizon-rock:' + id, groundRadius, 3.6 + 1.9 * random(), season);
  rock.deleteAttribute('uv');
  const trims = roofColors[id % roofColors.length]!;
  const builds: Painted[] = [], windows: Painted[] = [];
  function box(x: number, y: number, z: number, width: number, height: number, depth: number, color: string, yaw = 0, parts = builds) {
    parts.push({ geometry: new BoxGeometry(width, height, depth).rotateY(yaw).translate(x, y + height / 2, z), color });
  }
  function roof(x: number, y: number, z: number, width: number, height: number, depth: number, color: string, yaw = 0) {
    builds.push({
      geometry: new CylinderGeometry(width * .05, width * .707, height, 4)
        .rotateY(Math.PI / 4).scale(1, 1, depth / width).rotateY(yaw).translate(x, y + height / 2, z),
      color: snowy ? '#becbd0' : color,
    });
  }
  function home(x: number, z: number, size: number, index: number, yaw: number) {
    box(x, .022, z, 1.23 * size, .105, .98 * size, '#999a8e', yaw);
    box(x, .118, z, size, size * .67, size * .84, index % 2 ? '#c2a184' : '#d0b997', yaw);
    roof(x, .105 + size * .65, z, 1.32 * size, size * .50, size * 1.12, trims[index % 3]!, yaw);
    const front = .424 * size;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    for (const u of [-.23, .24]) {
      box(x + s * front + c * u * size, .31 * size, z + c * front - s * u * size,
        .20 * size, .23 * size, .045, '#8f764e', yaw, windows);
    }
  }
  const buildings = Math.min(6, Math.max(1, Math.round(population / 7) + 1));
  for (let i = 0; i < buildings; i++) {
    const yaw = (i / buildings + .12) * Math.PI * 2;
    const r = groundRadius * (.41 + random() * .065);
    home(Math.sin(yaw) * r, Math.cos(yaw) * r, .75 + random() * .37, i, yaw);
  }

  const centerSpace = id % 4;
  if (centerSpace === 0 || centerSpace === 3) {
    for (let tier = 0; tier < 3; tier++) {
      const width = 1.58 - tier * .25;
      box(0, .17 + tier * .61, 0, width * .79, .39, width * .71, '#9d755c');
      roof(0, .53 + tier * .61, 0, width + .24, .31, width + .09, trims[tier]!);
      box(0, .30 + tier * .61, .36 * width, .36, .14, .022, '#a88961', 0, windows);
    }
  } else if (centerSpace === 1) {
    for (const x of [-.75, .75]) {
      box(x, .02, 0, .18, 1.59, .18, '#a46a53');
      box(x, .00, 0, .29, .23, .29, '#777d78');
    }
    box(0, 1.23, 0, 2.09, .152, .21, '#b67b60');
    box(0, 1.62, 0, 2.23, .197, .33, snowy ? '#bbcdd1' : '#5a6471');
  } else {
    builds.push({ geometry: new CylinderGeometry(1.11, 1.24, .09, 10).translate(0, .055, 0), color: '#aaa394' });
    builds.push({ geometry: new CylinderGeometry(.91, .91, .08, 12).translate(0, .109, 0), color: snowy ? '#a5bfc5' : '#6e9c97' });
  }

  for (let i = 0; i < 7; i++) {
    const yaw = (i + .41) / 7 * Math.PI * 2;
    const r = groundRadius * (.72 + random() * .13);
    const height = .61 + random() * .62;
    const x = Math.cos(yaw) * r, z = Math.sin(yaw) * r;
    builds.push({
      geometry: new CylinderGeometry(.062, .108, height, 6).translate(x, height * .5, z),
      color: '#756452',
    });
    if ((i + id) % 3 === 0) {
      for (let tier = 0; tier < 2; tier++) builds.push({
        geometry: new ConeGeometry(height * (.56 - .09 * tier), height * .82, 7)
          .translate(x, height * (1.06 + tier * .27), z), color: greenery[(i + tier) % greenery.length]!,
      });
    } else for (let crown = 0; crown < 3; crown++) {
      const radius = height * (.46 + random() * .17);
      builds.push({
        geometry: new IcosahedronGeometry(radius, 1).scale(1, .74, 1)
          .translate(x + Math.cos(i + crown * 2.4) * .21, height + (crown % 2) * .26, z + Math.sin(crown * 2.4) * .22),
        color: greenery[(i + crown) % greenery.length]!,
      });
    }
  }

  return { rock, village: combinedPaint(builds), windows: combinedPaint(windows) };
}

export function HorizonVillage({ id, population, season, night }: { id: number; population: number; season: SeasonTheme; night: number }) {
  const land = useMemo(() => village(id, population, season), [id, population, season]);
  useEffect(() => () => Object.values(land).forEach(geometry => geometry.dispose()), [land]);

  return (
    <group name="Distant village">
      <mesh geometry={land.rock}>
        <meshStandardMaterial vertexColors roughness={.97} />
      </mesh>
      <mesh geometry={land.village}>
        <meshStandardMaterial vertexColors roughness={.91} />
      </mesh>
      <mesh geometry={land.windows}>
        <meshStandardMaterial vertexColors emissive="#ffc493" emissiveIntensity={night * .61} />
      </mesh>
    </group>
  );
}
