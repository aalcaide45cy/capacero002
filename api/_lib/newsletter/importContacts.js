// api/_lib/newsletter/importContacts.js - Lee filas pegadas desde Excel (columnas separadas por tabulador, punto y coma o coma).
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/** Con cabecera se usan las columnas «email», «nombre» y «país». Sin ella, se busca el email y el primer nombre de la fila. */
export function parseContacts(text, { cleanEmail, firstName }) {
  const lines = String(text || '').split(/\r\n?|\n/).filter(l => l.trim());
  const sep = ['\t', ';', ','].find(c => lines[0]?.includes(c)) || '\t';
  const rows = lines.map(l => l.split(sep).map(c => c.trim().replace(/^"|"$/g, '')));
  const head = (rows[0] || []).map(norm);
  const col = { email: head.findIndex(h => /^(e-?mail|correo)/.test(h)), name: head.findIndex(h => /^nombre/.test(h)), country: head.findIndex(h => /^pais/.test(h)) };
  const hasHead = col.email >= 0;
  const seen = new Map(), bad = [];
  for (const r of hasHead ? rows.slice(1) : rows) {
    const raw = hasHead ? r[col.email] : r.find(c => c.includes('@'));
    if (!raw) continue;
    const email = cleanEmail(raw);
    // «gmail.con» tiene forma de email pero no existe: enviarle solo da rebotes.
    if (!email || /\.(con|cmo|comm|cim)$/.test(email) || /@(gmial|gmai|gamil|hotmal|hotmai)\./.test(email)) { bad.push(raw.slice(0, 60)); continue; }
    const name = firstName(hasHead ? r[col.name] : r.find(c => !c.includes('@') && firstName(c)));
    if (!seen.has(email)) seen.set(email, { email, name: name || null, country: (hasHead && r[col.country]?.slice(0, 60)) || null });
  }
  return { contacts: [...seen.values()], bad };
}
