"""Downloads the raw recordings of SOURCES.md, always the same versions, as 48 kHz mono WAV.

  python3 scripts/sounds/fetch.py <folder of the raw recordings>        needs curl, tar and ffmpeg
"""
import glob, os, subprocess, sys, tempfile
from multiprocessing.pool import ThreadPool
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
NPM = 'https://registry.npmjs.org/'
PACKAGES = {
    'f': (NPM + '@fastmotion/sfx/-/sfx-0.7.0.tgz', 'package/sounds/**/*'),
    'b': (NPM + 'sfxbrew/-/sfxbrew-0.5.0.tgz', 'package/samples/*'),
    's': (NPM + 'soundfont-for-samplers/-/soundfont-for-samplers-0.0.3.tgz', 'package/FluidR3_GM/shakuhachi-mp3/*'),
}
# Freesound, CC0: name here, and the path of the preview (its page is freesound.org/s/<number>).
FREESOUND = {
    'tiger': '263/263115_672090', 'lion2': '559/559600_11490791', 'lion3': '69/69572_706955', 'fox3': '397/397655_44431', 'crane': '548/548491_2762515',
    'crane2': '263/263615_4935365', 'uguisu3': '822/822518_17756109', 'dog': '484/484297_1738686', 'dog2': '630/630648_7228277', 'cat': '110/110011_1537422',
    'cat3': '412/412017_3652520', 'whale': '171/171945_3206712', 'gecker': '637/637445_4540279', 'cavy2': '435/435748_3450800', 'kinka': '852/852086_15895934',
    'wings': '572/572216_5186268', 'bubbles': '882/882270_19512113', 'splash2': '442/442773_71257', 'splash3': '469/469608_3248005',
    'songbird': '330/330843_5787558', 'callbird': '557/557837_7966491', 'snow': '613/613849_9250976',
}
FLUTE = {'A4', 'A5', 'D4', 'D5', 'G4'}
def wav(src, name): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', f'{out}/{name}.wav'], check=True)
def curl(url, to): subprocess.run(['curl', '-sfL', '--retry', '3', '-o', to, url], check=True)
with tempfile.TemporaryDirectory() as tmp, ThreadPool(4) as pool:
    for key, (url, where) in PACKAGES.items():
        curl(url, f'{tmp}/{key}.tgz')
        os.makedirs(f'{tmp}/{key}')
        subprocess.run(['tar', 'xzf', f'{tmp}/{key}.tgz', '-C', f'{tmp}/{key}'], check=True)
        jobs = []
        for p in glob.glob(f'{tmp}/{key}/{where}', recursive=True):
            stem, ext = os.path.splitext(os.path.basename(p))
            if ext not in ('.mp3', '.flac') or (key == 's' and stem not in FLUTE): continue
            jobs.append((p, 's_shakuhachi-' + stem.lower() if key == 's' else f'{key}_{stem}'))
        pool.starmap(wav, jobs)
    def one(item):
        curl(f'https://cdn.freesound.org/previews/{item[1]}-hq.mp3', f'{tmp}/a_{item[0]}.mp3')
        wav(f'{tmp}/a_{item[0]}.mp3', 'a_' + item[0])
    pool.map(one, FREESOUND.items())
print(len(os.listdir(out)), 'recordings')
