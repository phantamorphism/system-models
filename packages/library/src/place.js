// Where the code of a part is: a path from the top of its repository, or an address.
// An address at a part is where the paths inside that part go on from. See `file:` in FORMAT.md.
import { SV } from './sv.js';
const LINE = /(?::(\d+)(?::\d+)?|#L(\d+)(?:-L?\d+)?)$/, WEB = /^https?:\/\/[^\s"'<>\\]+$/i;
SV.isWeb = s => WEB.test(s) && !/^https?:\/\/[^/]*@/i.test(s);
/** Whether this is a path or an address, and not a name or the type of something. */
SV.isPlace = s => { if (/^https?:/i.test(s)) return SV.isWeb(s); const p = s.replace(LINE, ''); return !/[\\:?*"<>|#]|^\/|^\s|\s$|\s{2}/.test(p) && !p.split('/').includes('..') && /\/|^[^\s/]+\.\w{1,8}$|^(Docker|Make|Proc|Jenkins)file$/.test(p) && !/\s\/|\/\s/.test(p); };
/** { file, line, url } of a part, or null. `url` is there when it, or something around it, has an address. */
SV.placeOf = (m, name) => {
  const n = m.nodes.get(name); if (!n || !n.file) return null; if (SV.isWeb(n.file)) { const r = n.file.match(LINE); return { file: n.file, line: r && /#L/.test(r[0]) ? +r[2] : null, url: n.file }; }
  const r = n.file.match(LINE), line = r ? +(r[1] || r[2]) : null, file = r ? n.file.slice(0, r.index) : n.file, top = n.status === 'removed' ? null : SV.up(m, name).slice(1).map(x => m.nodes.get(x).file).find(f => f && SV.isWeb(f) && !/[?#]/.test(f));
  return { file, line, url: top ? `${top.replace(/\/+$/, '')}/${file.split('/').map(encodeURIComponent).join('/')}${line ? `#L${line}` : ''}` : null };
};
/** The same place, whichever line it is on by now, and whichever version of the code an address names. */
const still = s => (s || '').replace(LINE, '').replace(/^(https?:\/\/.+?\/(?:blob|tree)\/)[^/]+/, '$1').replace(/\/$/, '');
SV.samePlace = (a, b) => still(a) === still(b);
