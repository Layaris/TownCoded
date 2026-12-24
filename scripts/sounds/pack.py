"""WAVs into packs for the site: every take is an MP3, all those of a pack one after the other in a single file.

  python3 scripts/sounds/pack.py <folder made by make.py> [only these packs...]      the others stay as they are

Writes apps/web/public/assets/suoni/<pack>-<hash>.bin and apps/web/src/audio/packs.ts (where each recording starts).
"""
import glob, hashlib, os, re, subprocess, sys
from multiprocessing.pool import ThreadPool
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
src, out = sys.argv[1], os.path.join(root, 'apps/web/public/assets/suoni')
# Bright or loud things need more; a step does not.
RATE = {'core': 64, 'nature': 64, 'isle': 72, 'sky': 72, 'together': 72, 'shore': 72, 'pets': 72, 'mounts': 72, 'abyss': 72, 'dread': 64, 'fight': 80, 'aura': 88, 'special': 88, 'music': 72}
def mp3(path):
    pack = path.split('/')[-2]
    return subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', f'{RATE[pack]}k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', '-f', 'mp3', '-'], capture_output=True, check=True).stdout
os.makedirs(out, exist_ok=True)
only = set(sys.argv[2:])
index = f'{root}/apps/web/src/audio/packs.ts'
kept = dict(re.findall(r"^  (\w+): (\{\n    file: .*?^  \},\n)", open(index).read(), re.M | re.S)) if only else {}
for old in glob.glob(out + '/*.bin'):
    if not only or os.path.basename(old).rsplit('-', 1)[0] in only: os.remove(old)
lines, total = [], 0
for pack in sorted({*os.listdir(src), *kept} if only else os.listdir(src)):
    if only and pack not in only:
        if pack in kept: lines.append(f'  {pack}: {kept[pack]}')
        continue
    files = sorted(glob.glob(f'{src}/{pack}/*.wav'))
    if not files: continue
    with ThreadPool(4) as p: parts = p.map(mp3, files)
    blob, clips = b'', {}
    for f, b in zip(files, parts):
        clips.setdefault(os.path.basename(f).split('@')[0], []).append((len(blob), len(b)))
        blob += b
    name = f'{pack}-{hashlib.sha256(blob).hexdigest()[:8]}.bin'
    open(f'{out}/{name}', 'wb').write(blob)
    total += len(blob)
    print(pack, len(clips), 'sounds', len(files), 'takes', len(blob) // 1024, 'KB')
    lines.append(f"  {pack}: {{\n    file: '/assets/suoni/{name}',\n    clips: {{\n" + ''.join(f"      '{pack}/{c}': [{', '.join(f'[{a}, {n}]' for a, n in v)}],\n" for c, v in clips.items()) + '    },\n  },\n')
with open(index, 'w') as f:
    f.write('// Written by scripts/sounds/pack.py: do not edit by hand. Each recording: where it starts in the file, how long it is (bytes).\nexport const PACKS = {\n' + ''.join(lines) + '} as const;\nexport type PackName = keyof typeof PACKS;\nexport type Clip = { [P in PackName]: keyof (typeof PACKS)[P][\'clips\'] }[PackName];\n')
print('total', total // 1024, 'KB')
