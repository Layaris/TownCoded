"""
Makes the scenery:  python scripts/scenery/make.py <folder> [text ...]     only the models whose name contains one of the texts
Then, to put them in the game:  node scripts/scenery/pack.mjs <folder>
"""
import importlib
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
FILES = [f[:-3] for f in sorted(os.listdir(os.path.dirname(os.path.abspath(__file__)))) if f.endswith('.py') and f not in ('kit.py', 'make.py')]


def one(job):
    file, name, out = job
    importlib.import_module(file).MODELS[name](name).save(out)


if __name__ == '__main__':
    out, *only = sys.argv[1:]
    jobs = [(f, n, out) for f in FILES for n in getattr(importlib.import_module(f), 'MODELS', {}) if not only or any(t in n for t in only)]
    start = time.time()
    if len(jobs) < 3:
        list(map(one, jobs))
    else:
        with ProcessPoolExecutor(4) as pool:
            list(pool.map(one, jobs))
    print(f'{len(jobs)} models in {time.time() - start:.0f} s')
