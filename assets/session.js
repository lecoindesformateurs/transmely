// Session du portail Transmely.
// L'Academy est chiffrée (AES-GCM). Chaque compte de comptes.js contient la clé de l'Academy,
// elle-même chiffrée avec une clé tirée de son mot de passe (PBKDF2) : sans le bon mot de passe,
// impossible de lire l'Academy, même en téléchargeant les fichiers du site.
window.Transmely = (() => {
  const CLE = 'transmely_session';
  const DUREE_SOUVENIR = 30 * 24 * 3600 * 1000; // 30 jours

  const deB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const enB64 = (o) => btoa(String.fromCharCode(...new Uint8Array(o)));

  // Renvoie la clé de l'Academy (base64) si l'identifiant et le mot de passe sont bons, sinon null.
  async function verifier(id, mdp) {
    const compte = (window.TRANSMELY_COMPTES || []).find((c) => c.id === id);
    if (!compte) return null;
    try {
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(mdp), 'PBKDF2', false, ['deriveKey']);
      const cleMdp = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: deB64(compte.sel), iterations: compte.iterations, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const cle = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(compte.iv) }, cleMdp, deB64(compte.cle));
      return enB64(cle);
    } catch { return null; } // mauvais mot de passe : le déchiffrement échoue
  }

  function lire() {
    try {
      const s = JSON.parse(sessionStorage.getItem(CLE) || localStorage.getItem(CLE) || 'null');
      if (s && s.fin && s.fin < Date.now()) { localStorage.removeItem(CLE); return null; }
      return s && s.cle ? s : null;
    } catch { return null; }
  }

  function ouvrirSession(id, souvenir, cle) {
    const s = JSON.stringify({ id, cle, debut: Date.now(), fin: souvenir ? Date.now() + DUREE_SOUVENIR : null });
    sessionStorage.setItem(CLE, s);
    if (souvenir) localStorage.setItem(CLE, s); else localStorage.removeItem(CLE);
  }

  function fermerSession() { sessionStorage.removeItem(CLE); localStorage.removeItem(CLE); }

  return { verifier, ouvrirSession, fermerSession, estConnecte: () => !!lire(), session: lire };
})();
