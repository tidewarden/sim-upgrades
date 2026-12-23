"""Stamp asset versions so browsers never mix old and new files.

Run before every commit that touches a .js or .css file.
"""
import hashlib, re


def version(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:8]


def stamp(path, names):
    text = open(path).read()
    for name in names:
        text = re.sub(re.escape(name) + r'(\?v=\w+)?(?=["\'])', f'{name}?v={version(name)}', text)
    open(path, 'w').write(text)
    return text


stamp('app.js', ['core.js', 'tip.js', 'sources.json'])
stamp('index.html', ['style.css', 'app.js', 'guide.js'])
