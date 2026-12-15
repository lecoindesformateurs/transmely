// Formulaire de contact avec une vérification anti-robot maison (sans Google, sans clé).
// Principe : le script Google donne un « défi » signé ; le navigateur doit trouver un nombre
// qui, avec ce défi, donne une empreinte SHA-256 commençant par « 0000 ». Il faut environ
// 65 000 essais, soit une ou deux secondes pour un visiteur, mais un vrai coût pour un robot
// qui voudrait envoyer des milliers de messages. Le script Google revérifie tout à la réception.
(() => {
  const cfg = window.TRANSMELY_CONTACT || {};
  const form = document.getElementById('form-contact');
  if (!form) return;
  const retour = document.getElementById('c-retour');
  const bouton = document.getElementById('c-envoyer');
  const caseRobot = document.getElementById('c-verif-case');
  const texteRobot = document.getElementById('c-verif-texte');
  const DIFFICULTE = '0000';
  let defi = null;      // { defi, sig } donné par le script Google
  let preuve = null;    // nombre trouvé

  const dire = (texte, type) => { retour.textContent = texte; retour.className = 'retour-form ' + type; };

  // Le défi est demandé dès l'ouverture de la page : le script refuse les envois trop rapides.
  const demanderDefi = async () => {
    if (defi) return defi;
    if (!cfg.adresseScript) { defi = { defi: Date.now() + '.demo', sig: '' }; return defi; }
    const r = await fetch(cfg.adresseScript + '?action=defi');
    defi = await r.json();
    return defi;
  };
  demanderDefi().catch(() => {}); // dès l'ouverture de la page

  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  async function resoudre(texte) {
    const enc = new TextEncoder();
    for (let n = 0; ; n++) {
      const h = hex(await crypto.subtle.digest('SHA-256', enc.encode(texte + ':' + n)));
      if (h.startsWith(DIFFICULTE)) return n;
    }
  }

  caseRobot.addEventListener('click', async () => {
    if (preuve !== null || caseRobot.classList.contains('encours')) return;
    caseRobot.classList.remove('invalide');
    caseRobot.classList.add('encours');
    texteRobot.textContent = 'Vérification…';
    try {
      const d = await demanderDefi();
      preuve = await resoudre(d.defi);
      caseRobot.classList.replace('encours', 'ok');
      caseRobot.setAttribute('aria-pressed', 'true');
      texteRobot.textContent = 'Vérifié, merci !';
    } catch {
      caseRobot.classList.remove('encours');
      texteRobot.textContent = 'Je ne suis pas un robot';
      dire('La vérification n\'a pas pu se faire. Vérifiez votre connexion et cliquez à nouveau.', 'erreur');
    }
  });

  const remettreCase = () => {
    defi = null; preuve = null;
    caseRobot.classList.remove('ok', 'encours');
    caseRobot.setAttribute('aria-pressed', 'false');
    texteRobot.textContent = 'Je ne suis pas un robot';
    demanderDefi().catch(() => {});
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    retour.className = 'retour-form';
    form.querySelectorAll('.invalide').forEach((x) => x.classList.remove('invalide'));

    const manquants = [...form.querySelectorAll('[required]')].filter((x) => x.type === 'checkbox' ? !x.checked : !x.value.trim() || !x.checkValidity());
    manquants.forEach((x) => x.classList.add('invalide'));
    if (manquants.length) {
      const m = manquants[0];
      dire(m.type === 'checkbox' ? 'Merci de cocher la case d\'accord pour envoyer votre message.'
        : m.type === 'email' && m.value ? 'Cette adresse e-mail ne semble pas valide.' : 'Merci de remplir les champs marqués d\'une étoile.', 'erreur');
      m.focus(); return;
    }
    if (preuve === null) { caseRobot.classList.add('invalide'); dire('Merci de cliquer sur « Je ne suis pas un robot ».', 'erreur'); return; }
    if (!cfg.adresseScript) { dire('Le formulaire n\'est pas encore relié à notre messagerie. Revenez bientôt !', 'erreur'); return; }

    const donnees = new URLSearchParams(new FormData(form));
    donnees.set('defi', defi.defi);
    donnees.set('sig', defi.sig);
    donnees.set('preuve', String(preuve));
    donnees.set('page', location.origin + location.pathname);
    bouton.disabled = true; bouton.textContent = 'Envoi en cours…';
    try {
      const r = await fetch(cfg.adresseScript, { method: 'POST', body: donnees });
      const res = await r.json();
      if (!res.ok) throw new Error(res.erreur || 'refus');
      form.reset();
      dire('Merci, votre message est bien parti ! Nous vous répondons par e-mail très vite.', 'ok');
    } catch (err) {
      dire(err.message === 'robot' ? 'La vérification anti-robot a expiré. Cliquez à nouveau sur la case, puis renvoyez.'
        : err.message === 'limite' ? 'Vous avez déjà envoyé plusieurs messages. Merci de réessayer dans une heure.'
        : 'L\'envoi n\'a pas abouti. Vérifiez votre connexion et réessayez dans un instant.', 'erreur');
    } finally {
      remettreCase();
      bouton.disabled = false; bouton.textContent = 'Envoyer le message';
    }
  });
})();
