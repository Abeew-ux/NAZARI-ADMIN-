/* Nazari Express — administration du taxi : reçus de paiement à vérifier, tickets, liste des taxis, numéros où les clients envoient l'argent.
   L'administrateur regarde la photo du reçu, vérifie que l'argent est arrivé, puis confirme : le client reçoit son ticket.
   Il marque « Course terminée » quand le voyageur est bien parti. */
(function (NZ) {
  'use strict';
  const U = NZ.ui, V = NZ.v, K = NZ.kit;
  const { html, raw, str, ic, btn, field, fcfa, fwhen, empty, row } = U;
  const A = { roles: ['admin'] };
  const plural = (n, a, b) => (n > 1 ? b : a);
  const NBSP = String.fromCharCode(160);
  const persons = (n) => n + NBSP + 'personne' + plural(n, '', 's');
  const PAY = { mynita: 'MyNITA', amanata: 'Amanata', wave: 'Wave' };
  const CHIP = {
    paid: ['received', 'À vérifier'], confirmed: ['accepted', 'Confirmé'], done: ['delivered', 'Terminé'],
    rejected: ['cancelled', 'Refusé'], cancelled: ['cancelled', 'Annulé'],
  };
  const chipOf = (s) => { const c = CHIP[s] || CHIP.paid; return html`<span class="chip ${c[0]}">${c[1]}</span>`; };
  const setMain = (h) => { const m = document.getElementById('main'); if (m) m.innerHTML = str(h); };
  const switchRow = (name, title, sub, on) => html`<div style="display:flex;align-items:center;gap:14px;margin-top:16px"><div style="flex:1"><div style="font-weight:700">${title}</div><div class="small muted">${sub}</div></div><label class="switch"><input type="checkbox" name="${name}"${on ? raw(' checked') : ''} aria-label="${title}"><i></i></label></div>`;

  /* jours (heure du Niger) */
  const dkey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Niamey', year: 'numeric', month: '2-digit', day: '2-digit' });
  const addDays = (n) => dkey.format(new Date(Date.now() + n * 864e5));
  const longDay = (k) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''));
    if (!m) return '';
    return new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)));
  };
  const hm = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] + NBSP + 'h' + (m[2] === '00' ? '' : NBSP + m[2]) : ''; };
  const dayWord = (k) => (k === addDays(0) ? 'Aujourd\'hui' : k === addDays(1) ? 'Demain' : '');
  const whenText = (k, t) => (dayWord(k) ? dayWord(k) + ' (' + longDay(k) + ')' : longDay(k)) + (t ? ' à' + NBSP + hm(t) : '');
  const whenShort = (k, t) => (dayWord(k) || longDay(k).replace(/^\S+ /, '')) + (t ? ' à' + NBSP + hm(t) : '');

  /* =====================================================================
     Réservations : à vérifier · confirmées · passées
     ===================================================================== */
  const TA = { scope: 'todo', q: '', items: [], counts: { todo: 0, ready: 0, past: 0 } };
  const SCOPES = [['todo', 'À vérifier'], ['ready', 'Confirmés'], ['past', 'Passés']];
  const chipsHtml = () => html`<div class="filters">${SCOPES.map(([v, t]) => html`<button type="button" class="fchip${TA.scope === v ? ' on' : ''}" data-act="txa-scope" data-v="${v}" data-vid="ts-${v}">${t}${TA.counts[v] ? ' (' + TA.counts[v] + ')' : ''}</button>`)}</div>`;
  const matches = (b) => {
    const q = TA.q.trim().toLowerCase();
    if (!q) return true;
    return [b.traveller, b.phone, b.code, b.destination, b.arrive_place, b.taxi && b.taxi.name].some((x) => String(x || '').toLowerCase().includes(q));
  };
  const itemRow = (b) => row({
    icon: 'car', tone: b.status === 'paid' ? '' : b.status === 'confirmed' ? '' : 'red',
    title: b.traveller, chip: html` ${chipOf(b.status)}`,
    sub: html`${b.code} · ${persons(b.passengers)} · ${fcfa(b.total)} · ${PAY[b.pay_method] || ''}<br>${whenShort(b.arrive_on, b.arrive_time)} · ${b.arrive_place} → ${b.destination}`,
    href: '#/admin/taxi/b/' + b.id, wrap: true,
  });
  const listHtml = () => {
    const list = TA.items.filter(matches);
    if (list.length) return html`<div class="list">${list.map(itemRow)}</div>`;
    if (TA.q.trim()) return empty('search', 'Aucun résultat', 'Aucune réservation ne correspond à cette recherche.');
    return TA.scope === 'todo' ? empty('check', 'Rien à vérifier', 'Quand un client paie, son reçu apparaît ici et vous êtes prévenu.')
      : TA.scope === 'ready' ? empty('car', 'Aucun taxi confirmé', 'Les réservations dont le paiement est confirmé apparaissent ici jusqu\'à la course.')
        : empty('list', 'Rien dans le passé', 'Les courses terminées, refusées ou annulées apparaissent ici.');
  };
  const listView = () => html`<div class="actions" style="margin:0 0 12px">${btn({ label: 'Taxis et paiement', kind: 'ghost', size: 'sm', icon: 'sliders', href: '#/admin/taxis' })}</div>
    <div id="txa-chips">${chipsHtml()}</div>
    <div class="tx-search"><input class="input" id="txa-q" type="search" placeholder="Chercher : nom, téléphone, code" value="${TA.q}" autocomplete="off"></div>
    <div id="txa-list">${listHtml()}</div>`;
  async function listLoad() {
    const r = await NZ.api('taxi.admin.list', { scope: TA.q.trim() ? 'all' : TA.scope });
    TA.items = r.items || []; TA.counts = r.counts || TA.counts;
    const l = document.getElementById('txa-list'); if (l) NZ.scrollKeep(() => { l.innerHTML = str(listHtml()); });
    const c = document.getElementById('txa-chips'); if (c) c.innerHTML = str(chipsHtml());
  }
  NZ.route('/admin/taxi', async (ctx) => {
    ctx.shell({ title: 'Taxi', back: '#/admin/more', tab: 'more', skeleton: false });
    ctx.main(listView());
    try { await listLoad(); NZ.refreshMe(); } catch (e) { return ctx.fail(e); }
    ctx.poll(12000, listLoad);
  }, A);
  NZ.act('txa-scope', async (el) => {
    TA.scope = el.dataset.v; TA.items = [];
    const l = document.getElementById('txa-list'); if (l) l.innerHTML = str(U.skeleton(2));
    const c = document.getElementById('txa-chips'); if (c) c.innerHTML = str(chipsHtml());
    try { await listLoad(); } catch (e) { U.toast(e.message, 'err'); }
  });
  let qTimer = null;
  document.addEventListener('input', (e) => {
    if (!e.target || e.target.id !== 'txa-q') return;
    TA.q = e.target.value;
    const l = document.getElementById('txa-list'); if (l) l.innerHTML = str(listHtml());
    /* une recherche porte sur toutes les réservations, pas seulement l'onglet ouvert */
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { if (document.getElementById('txa-q')) listLoad().catch(() => {}); }, 300);
  });

  /* =====================================================================
     Une réservation : le reçu, les chiffres, la décision
     ===================================================================== */
  let AB = null, abCtx = null;
  function detailView(R) {
    const b = R.booking;
    const t = b.taxi || {};
    const live = ['paid', 'confirmed', 'rejected'].includes(b.status);
    const money = b.per_person ? persons(b.passengers) + ' × ' + fcfa(b.unit_price) : 'Prix du taxi : ' + fcfa(b.unit_price);
    return html`<div class="stack">
      <div class="card"><div class="code-card" style="justify-content:space-between"><div style="display:flex;gap:12px;align-items:center"><span class="disc sm solid">${ic('car', 20)}</span><div><div class="muted small">Taxi · ${whenShort(b.arrive_on, b.arrive_time)}</div><div class="h2 num">${b.code}</div></div></div>${chipOf(b.status)}</div>
        ${V.kv([['Voyageur', b.traveller], ['Téléphone', '+227 ' + U.fphone(b.phone)], ['Voyageurs', persons(b.passengers)], ['Arrivée', whenText(b.arrive_on, b.arrive_time)], ['Le taxi attend à', b.arrive_place], ['Destination', b.destination], ['Message', b.note], ['Reçue', fwhen(b.created_at)],
          b.confirmed_at ? ['Confirmée', fwhen(b.confirmed_at)] : null, b.done_at ? ['Terminée', fwhen(b.done_at)] : null, b.cancelled_at ? ['Annulée', fwhen(b.cancelled_at)] : null, b.reject_reason ? ['Raison', b.reject_reason] : null])}
        ${V.callRow(b.phone, 'Bonjour ' + b.traveller + ', ' + NZ.company().name + ' au sujet de votre taxi ' + b.code + ' : ', 'Appeler le voyageur')}</div>

      <div class="card"><div class="h2" style="margin-bottom:10px">Paiement</div>
        <div class="tx-amount"><span>${PAY[b.pay_method] || 'Paiement'}${b.pay_ref ? html` · <span class="nw">réf. ${b.pay_ref}</span>` : ''}</span><b>${fcfa(b.total)}</b></div>
        <p class="small muted" style="margin-top:8px">${money}. Cherchez ce montant sur votre compte ${PAY[b.pay_method] || ''}.${b.receipt_at ? ' Reçu envoyé ' + fwhen(b.receipt_at) + '.' : ''}</p>
        <div style="margin-top:12px">${R.receipt ? html`<button type="button" class="tx-rc" data-act="txa-zoom" data-vid="rc"><img src="${R.receipt}" alt="Reçu de paiement"></button><p class="small muted" style="margin-top:6px">Touchez la photo pour l'agrandir.</p>`
          : html`<div class="tx-rc-empty">${ic('image', 22)}<span>${b.has_receipt ? 'Reçu non chargé' : 'Reçu effacé (plus de 30 jours)'}</span></div>`}</div></div>

      ${live ? html`<div class="card tx-next">
        ${b.status === 'paid' ? html`${btn({ label: 'Confirmer le paiement', kind: 'primary', full: true, size: 'lg', icon: 'check', act: 'txa-do', data: { do: 'confirm' } })}
          ${btn({ label: 'Refuser le reçu', kind: 'danger', full: true, icon: 'x', act: 'txa-do', data: { do: 'reject' } })}` : ''}
        ${b.status === 'confirmed' ? html`${btn({ label: 'Course terminée', kind: 'primary', full: true, size: 'lg', icon: 'check', act: 'txa-do', data: { do: 'done' } })}
          ${btn({ label: 'Annuler et rembourser', kind: 'danger', full: true, act: 'txa-do', data: { do: 'cancel' } })}` : ''}
        ${b.status === 'rejected' ? html`<p class="small muted" style="margin-bottom:10px">Le client a été prévenu. Il peut envoyer un nouveau reçu.</p>${btn({ label: 'Annuler la réservation', kind: 'danger', full: true, act: 'txa-do', data: { do: 'cancel' } })}` : ''}
      </div>` : ''}

      <div class="card"><div class="h2" style="margin-bottom:8px">Taxi</div>
        ${V.kv([['Nom', t.name], ['Voiture', t.car], ['Téléphone', t.phone ? '+227 ' + U.fphone(t.phone) : '']])}
        ${t.phone ? V.callRow(t.phone, 'Bonjour ' + t.name + ', ' + NZ.company().name + ' : taxi ' + b.code + ', ' + persons(b.passengers) + ', ' + whenText(b.arrive_on, b.arrive_time) + ' à ' + b.arrive_place + '.', 'Appeler le chauffeur') : html`<p class="small muted" style="margin-top:8px">Pas de numéro pour ce taxi : ajoutez-le dans « Taxis et paiement ».</p>`}</div>
    </div>`;
  }
  NZ.route('/admin/taxi/b/:id', async (ctx) => {
    ctx.shell({ title: 'Réservation taxi', back: '#/admin/taxi', tab: 'more' });
    abCtx = ctx;
    try { AB = await NZ.api('taxi.admin.get', { id: ctx.params.id }); ctx.main(detailView(AB)); } catch (e) { return ctx.fail(e); }
    ctx.poll(15000, async () => {
      const r = await NZ.api('taxi.admin.get', { id: ctx.params.id });
      if (JSON.stringify(r.booking) !== JSON.stringify(AB.booking)) { AB = r; NZ.scrollKeep(() => ctx.main(detailView(AB))); }
    });
  }, A);
  NZ.act('txa-zoom', () => { if (AB && AB.receipt) K.viewPhoto(AB.receipt, 'Reçu de paiement'); });
  const DO = {
    confirm: { title: 'Confirmer le paiement ?', ok: 'Oui, confirmer', msg: 'Ticket envoyé au client.' },
    reject: { title: 'Refuser ce reçu ?', ok: 'Refuser le reçu', danger: true, reason: 'Raison (le client la voit)', need: true, msg: 'Client prévenu.' },
    done: { title: 'Course terminée ?', ok: 'Oui, terminée', msg: 'Course terminée.' },
    cancel: { title: 'Annuler cette réservation ?', ok: 'Annuler la réservation', danger: true, reason: 'Raison (le client la voit)', msg: 'Réservation annulée. Client prévenu.' },
  };
  NZ.act('txa-do', async (el) => {
    const what = el.dataset.do, d = DO[what], b = AB && AB.booking;
    if (!d || !b) return;
    const text = what === 'confirm' ? 'Vérifiez que ' + fcfa(b.total) + ' sont bien arrivés sur votre compte ' + (PAY[b.pay_method] || '') + '. Le client reçoit son ticket tout de suite.'
      : what === 'reject' ? 'Le client est prévenu et peut envoyer un autre reçu.'
        : what === 'done' ? 'Le ticket ne sera plus valable.'
          : 'Le client est prévenu. Pensez à le rembourser s\'il a payé.';
    let ok = await U.confirmBox({ title: d.title, text, reason: d.reason, ok: d.ok, cancel: 'Retour', danger: !!d.danger });
    while (ok && d.need && !String(ok.reason || '').trim()) {
      U.toast('Écrivez la raison : le client la lira.', 'err');
      ok = await U.confirmBox({ title: d.title, text: 'Écrivez la raison, par exemple « montant trop petit » ou « reçu illisible ».', reason: d.reason, ok: d.ok, cancel: 'Retour', danger: !!d.danger });
    }
    if (!ok) return;
    await U.busy(el, async () => {
      try {
        const r = await NZ.api('taxi.admin.decide', { id: b.id, do: what, reason: ok.reason || '' });
        AB = Object.assign({}, AB, { booking: r.booking });
        const g = await NZ.api('taxi.admin.get', { id: b.id }).catch(() => null);
        if (g) AB = g;
        if (abCtx && abCtx.alive()) NZ.scrollKeep(() => abCtx.main(detailView(AB)));
        U.toast(d.msg, 'ok'); NZ.refreshMe();
      } catch (e) { U.toast(e.message, 'err'); }
    });
  });

  /* =====================================================================
     Taxis et numéros de paiement
     ===================================================================== */
  let TT = { taxis: [], pay: {} };
  const taxiRow = (t) => row({
    icon: 'car', lead: t.pv ? V.ppBox({ id: t.id, pv: t.pv, kind: 'taxi' }, { cls: 'sm', icon: 30 }) : '', tone: t.active ? '' : 'red',
    title: t.name, sub: html`${[t.car, t.seats + NBSP + 'place' + plural(t.seats, '', 's')].filter(Boolean).join(' · ')}<br><b>${U.fnum(t.price)} FCFA</b>${t.per_person ? ' par personne' : ''}`, wrap: true,
    act: 'txa-edit', id: t.id, end: t.active ? '' : html`<span class="chip cancelled">Masqué</span>`,
  });
  const taxisView = () => html`<div class="h-sec" style="margin-top:2px"><span>Mes taxis</span>${btn({ label: 'Ajouter', kind: 'primary', size: 'sm', icon: 'plus', act: 'txa-edit' })}</div>
    ${TT.taxis.length ? html`<div class="list">${TT.taxis.map(taxiRow)}</div>` : empty('car', 'Aucun taxi', 'Ajoutez vos taxis avec leur prix : les voyageurs les voient dans « Réserver un taxi ».')}
    <div class="h-sec">Où les clients envoient l'argent</div>
    <form class="card" data-submit="txa-pay" novalidate>
      <p class="small muted" style="margin-bottom:12px">Les voyageurs voient ces numéros au moment de payer. Laissez vide ceux que vous n'avez pas.</p>
      ${field({ label: 'Numéro MyNITA', kind: 'phone', name: 'mynita', value: TT.pay.mynita || '', optional: true })}
      <div style="margin-top:14px">${field({ label: 'Numéro Amanata', kind: 'phone', name: 'amanata', value: TT.pay.amanata || '', optional: true })}</div>
      <div style="margin-top:14px">${field({ label: 'Numéro Wave', kind: 'phone', name: 'wave', value: TT.pay.wave || '', optional: true })}</div>
      <div style="margin-top:14px">${field({ label: 'Nom du compte', name: 'holder', value: TT.pay.holder || '', maxlength: 60, optional: true, placeholder: 'Ex. Nazari Express', hint: 'Le client le voit pour être sûr d\'envoyer au bon endroit.' })}</div>
      <div style="margin-top:14px">${field({ label: 'Un message pour le client', name: 'note', value: TT.pay.note || '', maxlength: 200, optional: true, placeholder: 'Ex. Envoyez le montant exact.' })}</div>
      <div style="margin-top:16px">${btn({ label: 'Enregistrer les numéros', type: 'submit', full: true })}</div></form>`;
  NZ.route('/admin/taxis', async (ctx) => {
    ctx.shell({ title: 'Taxis et paiement', back: '#/admin/taxi', tab: 'more' });
    try { TT = await NZ.api('taxi.admin.taxis'); ctx.main(taxisView()); NZ.syncPhotos(TT.taxis); } catch (e) { ctx.fail(e); }
  }, A);

  /* la photo d'un taxi : choisie dans la fiche, envoyée avec « Enregistrer » */
  const TP = { base: '', data: undefined };
  const tpCur = () => (TP.data !== undefined ? TP.data : TP.base);
  const tpPick = () => { const url = tpCur(); return html`<span class="pp big has">${url ? html`<img src="${url}" alt="">` : U.il('taxi', 62)}</span>
      <div class="ppb"><label class="btn ghost sm"><input type="file" accept="image/*" hidden data-photo="tp">${ic('image', 20)}<span>${url ? 'Changer la photo' : 'Ajouter une photo'}</span></label>${url ? btn({ label: 'Retirer la photo', kind: 'ghost', size: 'sm', act: 'txa-photo-clear' }) : ''}
      <p class="small muted">La voiture, de côté. Le client la voit dans la liste.</p></div>`; };
  const tpPaint = () => { const el = document.getElementById('tp-pick'); if (el) el.innerHTML = str(tpPick()); };
  (function hook() {
    const base = K.onPhoto;
    K.onPhoto = function (key, url) { if (key === 'tp') { TP.data = url; tpPaint(); return null; } return base ? base(key, url) : null; };
  })();
  NZ.act('txa-photo-clear', () => { TP.data = ''; tpPaint(); });
  NZ.act('txa-edit', (el) => {
    const t = el.dataset.id ? TT.taxis.find((x) => x.id === el.dataset.id) : { name: '', car: '', phone: '', seats: 4, price: '', per_person: false, active: true };
    if (!t) return;
    TP.base = t.id ? NZ.photoOf(t) || '' : ''; TP.data = undefined;
    U.openOverlay(html`<h2>${t.id ? 'Modifier le taxi' : 'Nouveau taxi'}</h2><form data-submit="txa-save" novalidate><input type="hidden" name="id" value="${t.id || ''}">
      <div class="ppick" id="tp-pick">${tpPick()}</div>
      ${field({ label: 'Nom du taxi ou du chauffeur', name: 'name', value: t.name, maxlength: 60, placeholder: 'Ex. Taxi Moussa' })}
      ${field({ label: 'Voiture', name: 'car', value: t.car || '', maxlength: 60, optional: true, placeholder: 'Ex. Toyota Corolla blanche' })}
      ${field({ label: 'Téléphone du chauffeur', kind: 'phone', name: 'phone', value: t.phone || '', optional: true, hint: 'Le voyageur le voit seulement quand son ticket est prêt.' })}
      <div class="grid2" style="margin-top:14px">${field({ label: 'Nombre de places', name: 'seats', value: t.seats, inputmode: 'numeric', hint: 'Voyageurs au maximum.' })}${field({ label: 'Prix (FCFA)', name: 'price', value: t.price, inputmode: 'numeric', placeholder: 'Ex. 5000' })}</div>
      ${switchRow('per_person', 'Prix par personne', 'Désactivé : un seul prix pour tout le taxi', t.per_person)}
      ${switchRow('active', 'Visible pour les clients', 'Masqué : n\'apparaît plus dans la liste', t.active)}
      <div class="btn-row" style="margin-top:18px">${t.id ? btn({ label: 'Supprimer', kind: 'danger', act: 'txa-del', id: t.id }) : btn({ label: 'Annuler', kind: 'ghost', act: 'overlay-close' })}${btn({ label: 'Enregistrer', type: 'submit' })}</div></form>`);
  });
  const num = (v) => { const s = String(v == null ? '' : v).replace(/[\s ]/g, ''); return /^\d{1,9}$/.test(s) ? parseInt(s, 10) : NaN; };
  NZ.submit('txa-save', async (f) => {
    const d = U.formData(f);
    if (d.name.trim().length < 2) return U.toast('Écrivez le nom du taxi.', 'err');
    const seats = num(d.seats), price = num(d.price);
    if (!(seats >= 1 && seats <= 20)) return U.toast('Le nombre de places est entre 1 et 20.', 'err');
    if (!(price >= 0)) return U.toast('Écrivez le prix en FCFA, par exemple 5000.', 'err');
    await U.busy(f.querySelector('button[type=submit]'), async () => {
      try {
        const body = { id: d.id || undefined, name: d.name, car: d.car, phone: d.phone, seats, price, per_person: !!d.per_person, active: !!d.active };
        if (TP.data !== undefined) body.photo = TP.data;
        const r = await NZ.api('taxi.admin.save', body);
        TT = { taxis: r.taxis, pay: r.pay };
        const nt = TT.taxis.find((x) => x.id === r.saved);
        let warn = '';
        if (TP.data) { if (nt && nt.pv) NZ.photoPut(nt.id, nt.pv, TP.data); else warn = 'Enregistré, mais la photo n\'a pas été gardée.'; }
        U.closeOverlay(); setMain(taxisView()); NZ.syncPhotos(TT.taxis);
        if (warn) U.toast(warn, 'err'); else U.toast('Enregistré', 'ok');
      } catch (e) { U.toast(e.message, 'err'); }
    });
  });
  NZ.act('txa-del', async (el) => {
    const ok = await U.confirmBox({ title: 'Supprimer ce taxi ?', text: 'Les réservations déjà faites gardent son nom.', ok: 'Supprimer', danger: true });
    if (!ok) return;
    try { const r = await NZ.api('taxi.admin.remove', { id: el.dataset.id }); TT = { taxis: r.taxis, pay: r.pay }; U.closeOverlay(); setMain(taxisView()); U.toast('Supprimé', 'ok'); } catch (e) { U.toast(e.message, 'err'); }
  });
  NZ.submit('txa-pay', async (f) => {
    const d = U.formData(f);
    for (const k of ['mynita', 'amanata', 'wave']) if (d[k] && !/^\d{8}$/.test(d[k])) return U.toast('Un numéro de téléphone a 8 chiffres (' + PAY[k] + ').', 'err');
    await U.busy(f.querySelector('button[type=submit]'), async () => {
      try {
        const r = await NZ.api('taxi.admin.pay', { mynita: d.mynita, amanata: d.amanata, wave: d.wave, holder: d.holder, note: d.note });
        TT = { taxis: r.taxis, pay: r.pay };
        U.toast('Numéros enregistrés', 'ok');
      } catch (e) { U.toast(e.message, 'err'); }
    });
  });

  NZ.taxiAdmin = { _state: () => ({ TA, AB, TT }) };
})((window.NZ = window.NZ || {}));
