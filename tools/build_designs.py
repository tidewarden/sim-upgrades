"""Stamp asset versions so browsers never mix old and new files, then write the design previews.

Run before every commit that touches a .js or .css file. Drop the preview part once a design is chosen.
"""
import hashlib, os, re


def version(path):
    return hashlib.sha256(open(path, 'rb').read()).hexdigest()[:8]


def stamp(path, names):
    text = open(path).read()
    for name in names:
        text = re.sub(re.escape(name) + r'(\?v=\w+)?(?=["\'])', f'{name}?v={version(name)}', text)
    open(path, 'w').write(text)
    return text


stamp('app.js', ['core.js', 'sources.json'])
page = stamp('index.html', ['style.css', 'app.js', 'guide.js'])
for n in range(1, 6):
    links = ''.join(f'<a href="../{i}/"' + (' aria-current="page"' if i == n else '') + f'>{i}</a>' for i in range(1, 6))
    out = re.sub(r'href="(style\.css[^"]*)">', rf'href="../\1">\n<link rel="stylesheet" href="../designs/{n}.css?v={version(f"designs/{n}.css")}">', page)
    out = re.sub(r'src="(app|guide)\.js', r'src="../\1.js', out)
    out = out.replace('</head><body>', f'</head><body>\n<nav id="designs" aria-label="Designs">Design {links}</nav>')
    os.makedirs(str(n), exist_ok=True)
    open(f'{n}/index.html', 'w').write(out)
