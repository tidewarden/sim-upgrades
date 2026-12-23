"""Write the design previews /1 to /5 from index.html. Remove with the designs once one is chosen."""
import os
page = open('index.html').read()
for n in range(1, 6):
    links = ''.join(f'<a href="../{i}/"' + (' aria-current="page"' if i == n else '') + f'>{i}</a>' for i in range(1, 6))
    out = page.replace('href="style.css">', f'href="../style.css">\n<link rel="stylesheet" href="../designs/{n}.css">')
    out = out.replace('src="app.js"', 'src="../app.js"').replace('src="guide.js"', 'src="../guide.js"')
    out = out.replace('</head><body>', f'</head><body>\n<nav id="designs" aria-label="Designs">Design {links}</nav>')
    os.makedirs(str(n), exist_ok=True)
    open(f'{n}/index.html', 'w').write(out)
