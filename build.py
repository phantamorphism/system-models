# Bundles the plain-text systems into js/systems.js, then writes dist/index.html: the whole page in one readable file.
import json, pathlib, re
d = pathlib.Path(__file__).parent
S = [('photos', 'Photo sharing', 'laptop'), ('tickets', 'Ticket sales', 'tab'), ('camera', 'Camera app', 'camera'), ('agents', 'Agent framework', 'actor'), ('payments', 'Card payment', 'external'), ('provider', 'Provider platform', 'worker'), ('greenhouse', 'Greenhouse', 'sensor'), ('finance', 'Finance', 'files'), ('cloudflare', 'Cloudflare', 'files'), ('aws', 'AWS', 'files'), ('gcloud', 'Google Cloud', 'files'), ('kubernetes', 'Kubernetes', 'files'), ('databases', 'Databases', 'files'), ('chat', 'Live chat', 'actor'), ('orders', 'Order pipeline', 'queue'), ('captions', 'Video captions', 'camera'), ('shop', 'Shop on Kubernetes', 'cluster'), ('replicas', 'Shop database', 'database'), ('code', 'Real code', 'module'), ('cloudflare-icons', 'Cloudflare icons', 'files'), ('aws-icons', 'AWS icons', 'files'), ('gcloud-icons', 'Google Cloud icons', 'files'), ('kubernetes-icons', 'Kubernetes icons', 'files'), ('database-icons', 'Database icons', 'files'), ('new', 'New system', 'block')]
S = [x for x in S if (d / 'systems' / f'{x[0]}.txt').exists() or (d / 'systems' / f'{x[0]}.after.txt').exists()]
out = []
for i, n, k in S:
    a = d / 'systems' / f'{i}.after.txt'; b = d / 'systems' / f'{i}.before.txt'
    text = (a if a.exists() else d / 'systems' / f'{i}.txt').read_text()
    out.append(dict(id=i, name=n, form=k, text=text, **({'before': b.read_text()} if b.exists() else {})))
(d / 'js/systems.js').write_text('// Built by build.py from systems/*.txt\nwindow.SV = window.SV || {};\nSV.systems = ' + json.dumps(out, indent=1, ensure_ascii=False) + ';\nfor (const s of SV.systems) if (s.before === undefined) s.before = s.text;\n')
page = (d / 'index.html').read_text()
page = re.sub(r'<link rel="stylesheet" href="([\w./]+)">', lambda m: '<style>\n' + (d / m[1]).read_text() + '</style>', page)
page = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>\n' + (d / m[1]).read_text() + '</script>', page)
(d / 'dist').mkdir(exist_ok=True); (d / 'dist/index.html').write_text(page)
