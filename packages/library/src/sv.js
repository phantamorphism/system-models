// The one object that the files of this library hang their functions on. It holds no state: what one drawing keeps, it keeps itself.
export const SV = {};
SV.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
