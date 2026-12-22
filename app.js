/* Tableau de bord Maison — version 20261222-173603 (construite automatiquement, ne pas modifier ici) */
(function () {
  if (window.__maisonLancee) return;      // déjà lancée (en ligne ou secours)
  window.__maisonLancee = true;
  var VERSION = "20261222-173603";
  if (!document.getElementById('vue-maison')) document.body.insertAdjacentHTML('afterbegin', "<header class=\"hdr\">\n  <div>\n    <div class=\"date\" id=\"date\"></div>\n    <div class=\"hello\" id=\"hello\">Bonjour</div>\n  </div>\n  <div class=\"hdr-right\">\n    <div class=\"calm\" id=\"calm\"></div>\n    <button class=\"gear\" id=\"gear\" aria-label=\"R\u00e9glages\"></button>\n  </div>\n</header>\n\n<main id=\"vue-maison\" class=\"vue\">\n  <section class=\"col-g\">\n    <div class=\"card big\" id=\"slot-grand\"></div>\n    <div class=\"autos-maison\" id=\"autos\"></div>\n  </section>\n  <section class=\"col-m\">\n    <div class=\"card petit\" id=\"slot-petit\"></div>\n    <div class=\"card wx\" id=\"meteo\"></div>\n    <div class=\"bloc-amb\" id=\"bloc-amb\">\n      <div class=\"lbl\">Ambiances</div>\n      <div class=\"amb\" id=\"ambiances\"></div>\n    </div>\n  </section>\n  <section class=\"col-d\">\n    <div class=\"panneau sante\" id=\"p-sante\">\n      <div class=\"p-titre\"><span class=\"p-ic\">\ud83c\udf3f</span><span>Bien-\u00eatre et sant\u00e9</span><button class=\"p-btn\" data-act=\"sante-gerer\">Modifier</button></div>\n      <div id=\"eau\"></div>\n      <div id=\"pas\"></div>\n      <div id=\"sport\"></div>\n      <div id=\"medicaments\"></div>\n    </div>\n    <div class=\"panneau revi\" id=\"p-revi\">\n      <div class=\"p-titre\"><span class=\"p-ic\">\ud83d\udcda</span><span>R\u00e9visions</span><span class=\"p-cpt\" id=\"revi-compte\"></span><button class=\"p-btn\" data-act=\"revi-gerer\">Modifier</button></div>\n      <div id=\"revisions\"></div>\n      <div id=\"pomodoro\"></div>\n    </div>\n    <div class=\"panneau livre\" id=\"p-livre\">\n      <div id=\"lecture\"></div>\n    </div>\n  </section>\n</main>\n\n<main id=\"vue-village\" class=\"vue cache\">\n  <div class=\"vpage card\"><div class=\"vhost\" id=\"vhost-grand\"></div><div class=\"vtitre\">Mon village d\u2019agents IA<small>Touche un b\u00e2timent ou un agent</small></div></div>\n</main>\n\n<nav class=\"tabbar\">\n  <button class=\"tab actif\" data-vue=\"maison\" id=\"tab-maison\"></button>\n  <button class=\"tab\" data-vue=\"village\" id=\"tab-village\"></button>\n</nav>\n\n<div class=\"voile cache\" id=\"voile\"></div>\n<div class=\"sheet cache\" id=\"sheet\"></div>\n<div class=\"toast\" id=\"toast\"></div>");
  // Mise à jour automatique : si une nouvelle version est en ligne, la page se recharge toute seule
  var enLigne = window.__maisonEnLigne;
  if (enLigne) setInterval(function () {
    if (document.querySelector('.sheet:not(.cache)')) return;   // pas pendant un réglage
    fetch(enLigne + 'version.txt?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (v) { if (v && v.trim() && v.trim() !== VERSION) location.reload(); })
      .catch(function () {});
  }, 2 * 60 * 1000);
})();
/* Tableau de bord Maison — se connecte à Home Assistant (même adresse) */
(function () {
  'use strict';

  var C = window.MAISON || {};
  // Disposition de l'onglet Maison : 'a' = ambiances sous le plan, automatisations au milieu (liste qui défile)
  //                                   'b' = automatisations en bande sous le plan (défilent sur le côté), ambiances au milieu
  (function () {
    var d = (location.search.match(/dispo=([ab])/) || [])[1] || C.disposition || 'a';
    document.body.classList.add('dispo-' + d);
    var amb = document.getElementById('bloc-amb'), autos = document.getElementById('autos'), g = document.querySelector('.col-g'), m = document.querySelector('.col-m');
    if (!amb || !autos || !g || !m) return;
    if (d === 'a') { g.appendChild(amb); m.appendChild(autos); } else { m.appendChild(amb); g.appendChild(autos); }
  })();
  // « Film » remplacée par « Chill » (18/12), même si config.js dans HA n'est pas encore à jour
  var CHILL = { nom: 'Chill', icone: 'flamme', couleur: '#ff6b35',
    actions: { plafonnier: { allume: false }, ruban1: { allume: true, luminosite: 35, couleur: [255, 100, 20] }, ruban2: { allume: true, luminosite: 30, couleur: [255, 140, 40] } } };
  if (C.ambiances) C.ambiances = C.ambiances.map(function (a) { return a.nom === 'Film' ? CHILL : a; });
  var BASE = (C.adresse_home_assistant || '').replace(/\/+$/, '');
  var CLE_JETON = 'maison_jeton';
  var $ = function (id) { return document.getElementById(id); };

  (function () {   // chauffage collé au mur, porte en haut à gauche (si ces places n'ont pas été changées à la main)
    var ap = C.appareils || {};
    var anc = { temperature: [[85, 25], [96.2, 30]], porte: [[11, 85]], ruban2: [[70, 90], [92, 21]], volet: [[50, 2], [79, 2]] };
    var nouv = { temperature: [96.2, 52], porte: [12, 17], ruban2: [79.4, 11.8], volet: [79.4, 0] };
    Object.keys(nouv).forEach(function (k) { var c = ap[k]; if (c && anc[k].some(function (o) { return c.x === o[0] && c.y === o[1]; })) { c.x = nouv[k][0]; c.y = nouv[k][1]; } });
  })();
  var etats = {};          // entity_id -> état
  var app = {};            // clé appareil -> { conf, id }
  var meteoId = null;
  var previsions = null;   // prévisions heure par heure
  var previsionsHeure = 0;
  var meteoExt = null;     // météo de secours (Open-Meteo, gratuite) si Home Assistant n'en donne pas
  var meteoExtHeure = 0;
  var connexion = 'attente';
  var vue = 'maison';
  var villageGrand = false;
  var sheetOuverte = null; // { type, cle }
  var glisse = false;      // un curseur est en cours de déplacement

  /* ------------------------------------------------------------------
     Icônes (dessins simples)
     ------------------------------------------------------------------ */
  var P = {
    bulb: 'M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z',
    blind: 'M4 3h16v2.4H4zM4 7.2h16v2.4H4zM4 11.4h16v2.4H4zM4 15.6h16V18H4zM11 18h2v3h-2z',
    thermo: 'M15 13V5c0-1.66-1.34-3-3-3S9 3.34 9 5v8c-1.21.91-2 2.37-2 4 0 2.76 2.24 5 5 5s5-2.24 5-5c0-1.63-.79-3.09-2-4zm-4-8c0-.55.45-1 1-1s1 .45 1 1v8h-2V5z',
    door: 'M19 19V5c0-1.1-.9-2-2-2H7c-1.1 0-2 .9-2 2v14H3v2h18v-2h-2zm-4-6h-2v-2h2v2z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    list: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
    chev: 'M9 6l6 6-6 6-1.4-1.4L12.2 12 7.6 7.4z',
    village: 'M2 21V11.5l5.5-4.5 5.5 4.5V21H9.5v-5h-4v5zM14 21V9.8l3.5-2.9L21 9.8V21h-2.5v-4h-2v4z',
    swap: 'M6.99 11L3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z',
    up: 'M7 14l5-5 5 5z', down: 'M7 10l5 5 5-5z', stop: 'M7 7h10v10H7z',
    play: 'M8 5v14l11-7z',
    close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    gear: 'M19.14 12.94a7 7 0 0 0 0-1.88l2.03-1.58-1.92-3.32-2.39.96a7 7 0 0 0-1.62-.94L14.9 3.6h-3.84l-.36 2.58c-.58.24-1.12.55-1.62.94l-2.39-.96-1.92 3.32 2.03 1.58a7 7 0 0 0 0 1.88l-2.03 1.58 1.92 3.32 2.39-.96c.5.39 1.04.7 1.62.94l.36 2.58h3.84l.36-2.58c.58-.24 1.12-.55 1.62-.94l2.39.96 1.92-3.32-2.03-1.58zM12.98 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z',
    pill: 'M4.22 11.29l7.07-7.07a5 5 0 0 1 7.07 7.07l-7.07 7.07a5 5 0 0 1-7.07-7.07zm1.41 1.42a3 3 0 0 0 4.24 4.24L12.7 14.1 8.46 9.88l-2.83 2.83z',
    moon: 'M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z',
    sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2zM11 20h2v3h-2zM1 11h3v2H1zM20 11h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zM16.3 17.7l1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z',
    bolt: 'M7 2v11h3v9l7-12h-4l4-8z'
  };
  function ic(nom, taille, couleur) {
    taille = taille || 24;
    return '<svg width="' + taille + '" height="' + taille + '" viewBox="0 0 24 24"><path fill="' + (couleur || 'currentColor') + '" d="' + P[nom] + '"/></svg>';
  }
  // Icônes des ambiances, dessinées au trait
  var TRAITS = {
    reveil: '<path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 5v3M4.9 9.9l2.1 2.1M19.1 9.9L17 12"/>',
    stethoscope: '<path d="M6 3H5v6a5 5 0 0 0 10 0V3h-1"/><path d="M10 14v2a5 5 0 0 0 10 0v-3"/><circle cx="20" cy="10.5" r="2.4"/>',
    canape: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2z"/><path d="M5 18v2M19 18v2"/>',
    flamme: '<path d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2.2 1-3.8 2.2-5 .2 1.6 1 2.6 2 3C11.2 8.4 11 5 12 2z"/><path d="M12 21a2.2 2.2 0 0 1-2.2-2.2c0-1.4 1.2-2.3 2.2-3.8 1 1.5 2.2 2.4 2.2 3.8A2.2 2.2 0 0 1 12 21z"/>',
    casque: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="5" height="7" rx="2"/><rect x="16" y="14" width="5" height="7" rx="2"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/>',
    lune: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    etoile: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'
  };
  function trait(nom, taille) {
    taille = taille || 24;
    return '<svg width="' + taille + '" height="' + taille + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (TRAITS[nom] || TRAITS.etoile) + '</svg>';
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ------------------------------------------------------------------
     Connexion à Home Assistant
     ------------------------------------------------------------------ */
  function jeton() { try { return localStorage.getItem(CLE_JETON) || ''; } catch (e) { return ''; } }

  /* Connexion automatique : si la tablette est déjà connectée à Home Assistant
     dans ce navigateur, on réutilise cette connexion (pas besoin de clé). */
  function sessionHA() { try { return JSON.parse(localStorage.getItem('hassTokens') || 'null'); } catch (e) { return null; } }
  var renouvellement = null;
  function renouveler(h) {
    if (renouvellement) return renouvellement;
    var corps = 'grant_type=refresh_token&client_id=' + encodeURIComponent(h.clientId || (location.origin + '/')) + '&refresh_token=' + encodeURIComponent(h.refresh_token);
    renouvellement = fetch(BASE + '/auth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: corps })
      .then(function (r) { if (!r.ok) throw { code: 'sans-jeton' }; return r.json(); }, function () { throw { code: 'reseau' }; })
      .then(function (d) {
        h.access_token = d.access_token; h.expires_in = d.expires_in; h.expires = Date.now() + d.expires_in * 1000;
        try { localStorage.setItem('hassTokens', JSON.stringify(h)); } catch (e) {}
        renouvellement = null; return h.access_token;
      }, function (e) { renouvellement = null; throw e; });
    return renouvellement;
  }
  /* Connexion directe depuis la page (iPhone, écran d'accueil…) : la page de connexion de Home Assistant
     s'ouvre, on se connecte UNE fois (le trousseau de l'iPhone peut remplir le mot de passe), puis c'est retenu. */
  var CLIENT = location.origin + '/', RETOUR = location.origin + location.pathname;
  var echange = null;
  (function () {
    var m = location.search.match(/[?&]code=([^&]+)/);
    if (!m || !/[?&]state=maison/.test(location.search)) return;
    var corps = 'grant_type=authorization_code&client_id=' + encodeURIComponent(CLIENT) + '&code=' + encodeURIComponent(decodeURIComponent(m[1]));
    echange = fetch(BASE + '/auth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: corps })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        var h = { access_token: d.access_token, refresh_token: d.refresh_token, expires_in: d.expires_in, expires: Date.now() + d.expires_in * 1000, token_type: 'Bearer', clientId: CLIENT, hassUrl: location.origin };
        try { localStorage.setItem('hassTokens', JSON.stringify(h)); } catch (e) {}
      })
      .catch(function () {})
      .then(function () { try { history.replaceState(null, '', RETOUR); } catch (e) {} echange = null; });
  })();
  function allerConnexion() {
    location.href = BASE + '/auth/authorize?response_type=code&client_id=' + encodeURIComponent(CLIENT) + '&redirect_uri=' + encodeURIComponent(RETOUR) + '&state=maison';
  }
  function acces(forcer) {
    if (echange) return echange.then(function () { return acces(forcer); });
    var t = jeton();
    if (t) return Promise.resolve(t);
    var h = sessionHA();
    if (!h || !h.refresh_token) return Promise.reject({ code: 'sans-jeton' });
    if (!forcer && h.access_token && h.expires && Date.now() < h.expires - 60000) return Promise.resolve(h.access_token);
    return renouveler(h);
  }

  function api(chemin, options, deja) {
    options = options || {};
    return acces(deja).then(function (t) {
      return fetch(BASE + '/api' + chemin, {
        method: options.method || 'GET',
        headers: { 'Authorization': 'Bearer ' + t, 'Content-Type': 'application/json' },
        body: options.body ? JSON.stringify(options.body) : undefined
      }).then(function (r) {
        if (r.status === 401) {
          if (!deja && !jeton() && sessionHA()) return api(chemin, options, true);
          throw { code: 'refuse' };
        }
        if (!r.ok) throw { code: 'http', status: r.status };
        return r.json();
      }, function () { throw { code: 'reseau' }; });
    });
  }

  function service(domaine, nom, donnees) {
    return api('/services/' + domaine + '/' + nom, { method: 'POST', body: donnees || {} })
      .then(function (r) { bientot(); return r; })
      .catch(function (e) { erreur(e); throw e; });
  }

  var minuteur = null;
  function bientot() {
    setTimeout(charger, 400);
    setTimeout(charger, 1500);
  }

  function charger() {
    return api('/states').then(function (liste) {
      var n = {};
      for (var i = 0; i < liste.length; i++) n[liste[i].entity_id] = liste[i];
      etats = n;
      if (connexion !== 'ok') { connexion = 'ok'; bandeau(''); }
      resoudre();
      dessiner();
      if (meteoId && Date.now() - previsionsHeure > 15 * 60 * 1000) chargerPrevisions();
      if (!meteoId && Date.now() - meteoExtHeure > 15 * 60 * 1000) chargerMeteoExt();
    }).catch(erreur);
  }

  function erreur(e) {
    var code = (e && e.code) || 'reseau';
    connexion = code;
    if (code === 'sans-jeton') {
      // Première fois sur cet appareil : on ouvre directement la connexion Home Assistant (une seule fois)
      var deja = 0; try { deja = +sessionStorage.getItem('maison_cnx') || 0; } catch (x) {}
      if (Date.now() - deja > 60000) { try { sessionStorage.setItem('maison_cnx', Date.now()); } catch (x) {} allerConnexion(); return; }
      bandeau('<button class="b b-violet" data-act="connexion">Se connecter à Home Assistant</button>');
    }
    else if (code === 'refuse') bandeau('Home Assistant refuse la clé. Colle une nouvelle clé dans la roue ⚙.');
    else if (code === 'reseau') bandeau('Home Assistant ne répond pas. Vérifie que le Raspberry Pi est allumé.');
    else bandeau('Petit souci avec Home Assistant (erreur ' + (e.status || '?') + ').');
    dessiner();
  }

  var elBandeau = null;
  function bandeau(texte) {
    if (!texte) { if (elBandeau) { elBandeau.parentNode.removeChild(elBandeau); elBandeau = null; } return; }
    if (!elBandeau) { elBandeau = document.createElement('div'); elBandeau.className = 'bandeau'; document.body.appendChild(elBandeau); }
    if (/^<button/.test(texte)) elBandeau.innerHTML = texte; else elBandeau.textContent = texte;
  }

  function chargerPrevisions() {
    previsionsHeure = Date.now();
    api('/services/weather/get_forecasts?return_response', { method: 'POST', body: { entity_id: meteoId, type: 'hourly' } })
      .then(function (r) {
        var sr = r && r.service_response;
        var bloc = sr && sr[meteoId];
        previsions = (bloc && bloc.forecast) || null;
        dessinerMeteo();
      })
      .catch(function () {
        // Anciennes versions : prévisions dans les attributs
        var e = etats[meteoId];
        previsions = (e && e.attributes && e.attributes.forecast) || null;
        if (!previsions) chargerMeteoExt(); else dessinerMeteo();
      });
  }

  // Météo gratuite sur Internet (open-meteo.com), à la position de la maison
  function codeMeteo(c, jour) {
    if (c === 0) return jour ? 'sunny' : 'clear-night';
    if (c <= 2) return 'partlycloudy';
    if (c === 3) return 'cloudy';
    if (c === 45 || c === 48) return 'fog';
    if (c === 65 || c === 67 || c === 82) return 'pouring';
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rainy';
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snowy';
    if (c >= 95) return 'lightning-rainy';
    return 'cloudy';
  }
  function chargerMeteoExt() {
    meteoExtHeure = Date.now();
    var pos = C.meteo_position;
    var p = pos && pos.latitude != null ? Promise.resolve(pos) : api('/config');
    p.then(function (cfg) {
      if (cfg && cfg.latitude != null) posMaison = cfg;
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + cfg.latitude + '&longitude=' + cfg.longitude +
        '&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day&forecast_days=2&timezone=auto';
      return fetch(url).then(function (r) { if (!r.ok) throw 0; return r.json(); });
    }).then(function (d) {
      var cur = d.current || {}, h = d.hourly || {};
      meteoExt = { state: codeMeteo(cur.weather_code, cur.is_day), attributes: { temperature: cur.temperature_2m }, is_day: cur.is_day };
      var liste = [];
      for (var i = 0; h.time && i < h.time.length; i++) {
        liste.push({ datetime: h.time[i], temperature: h.temperature_2m[i], precipitation_probability: h.precipitation_probability[i], condition: codeMeteo(h.weather_code[i], h.is_day[i]), is_day: h.is_day[i] });
      }
      if (!meteoId) previsions = liste;
      dessinerMeteo();
    }).catch(function () { meteoExtHeure = Date.now() - 13 * 60 * 1000; dessinerMeteo(); }); // réessaie dans 2 min
  }

  /* ------------------------------------------------------------------
     Trouver les appareils ("auto:...")
     ------------------------------------------------------------------ */
  var CLASSES_OUVERTURE = ['door', 'opening', 'window', 'garage_door'];

  function correspond(id, spec) {
    var e = etats[id];
    var p = spec.split('.');
    if (id.split('.')[0] !== p[0]) return false;
    if (!p[1]) return true;
    var dc = e.attributes && e.attributes.device_class;
    if (p[1] === 'door') return CLASSES_OUVERTURE.indexOf(dc) >= 0;
    return dc === p[1];
  }

  function resoudre() {
    var ids = Object.keys(etats).sort();
    var pris = {};
    var cles = Object.keys(C.appareils || {});
    var res = {};
    cles.forEach(function (k) {
      var ent = C.appareils[k].entite || '';
      if (ent.indexOf('auto:') !== 0) { res[k] = etats[ent] ? ent : null; pris[ent] = 1; }
    });
    // 1er passage : appareils dont le nom contient un indice
    cles.forEach(function (k) {
      var c = C.appareils[k]; var ent = c.entite || '';
      if (ent.indexOf('auto:') !== 0 || !c.indices) return;
      var spec = ent.slice(5);
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i]; if (pris[id] || !correspond(id, spec)) continue;
        var nom = (id + ' ' + ((etats[id].attributes || {}).friendly_name || '')).toLowerCase();
        for (var j = 0; j < c.indices.length; j++) {
          if (nom.indexOf(c.indices[j].toLowerCase()) >= 0) { res[k] = id; pris[id] = 1; return; }
        }
      }
    });
    // 2e passage : le premier libre
    cles.forEach(function (k) {
      if (res[k] !== undefined) return;
      var spec = (C.appareils[k].entite || '').slice(5);
      res[k] = null;
      for (var i = 0; i < ids.length; i++) {
        if (!pris[ids[i]] && correspond(ids[i], spec)) { res[k] = ids[i]; pris[ids[i]] = 1; return; }
      }
    });
    cles.forEach(function (k) { app[k] = { conf: C.appareils[k], id: res[k], cle: k }; });

    var m = C.meteo || 'auto:weather';
    if (m.indexOf('auto:') === 0) { meteoId = null; for (var i = 0; i < ids.length; i++) if (ids[i].indexOf('weather.') === 0) { meteoId = ids[i]; break; } }
    else meteoId = etats[m] ? m : null;
  }

  function etat(k) { var a = app[k]; return a && a.id ? etats[a.id] : null; }
  function attr(e, n) { return e && e.attributes ? e.attributes[n] : undefined; }
  function estAllume(e) { return e && e.state === 'on'; }

  /* ------------------------------------------------------------------
     Description de l'état, en français
     ------------------------------------------------------------------ */
  function descr(k) {
    var a = app[k], e = etat(k), t = a.conf.type;
    if (!e) return 'Non relié';
    if (e.state === 'unavailable') return 'Injoignable';
    if (t === 'lumiere') {
      if (e.state !== 'on') return 'Éteint';
      var b = attr(e, 'brightness');
      return b != null ? 'Allumé · ' + Math.round(b / 2.55) + ' %' : 'Allumé';
    }
    if (t === 'volet') {
      var pos = attr(e, 'current_position');
      var mots = { open: 'Ouvert', closed: 'Fermé', opening: 'Ouverture…', closing: 'Fermeture…' };
      var txt = mots[e.state] || e.state;
      if (pos != null && e.state === 'open' && pos < 100) txt = 'Ouvert · ' + pos + ' %';
      return txt;
    }
    if (t === 'temperature') return nombre(e.state) + ' °C';
    if (t === 'porte') return e.state === 'on' ? 'Ouverte' : 'Fermée';
    return e.state;
  }
  function nombre(v) { var n = parseFloat(v); return isNaN(n) ? '–' : String(Math.round(n * 10) / 10).replace('.', ','); }
  function actif(k) {
    var e = etat(k), t = app[k].conf.type;
    if (!e) return false;
    if (t === 'lumiere') return e.state === 'on';
    if (t === 'volet') return e.state === 'open' || e.state === 'opening';
    if (t === 'porte') return e.state === 'on';
    return false;
  }
  function icone(t) { return { lumiere: 'bulb', volet: 'blind', temperature: 'thermo', porte: 'door' }[t] || 'bulb'; }

  /* ------------------------------------------------------------------
     Dessins : plan du studio et village
     ------------------------------------------------------------------ */
  // Petites icônes du plan (dessin 24 × 24), c = couleur du dessin, f = couleur du fond
  function iconePlan(k, type, c, f) {
    if (type === 'volet') return '<rect x="2.5" y="2" width="19" height="4" rx="1.5" fill="' + c + '"/>' +
      '<rect x="4" y="2" width="16" height="20" rx="1.5" fill="none" stroke="' + c + '" stroke-width="1.6"/>' +
      [7.2, 10, 12.8].map(function (y) { return '<rect x="4" y="' + y + '" width="16" height="2" fill="' + c + '"/>'; }).join('') +
      '<rect x="4" y="15.2" width="16" height="1.4" fill="' + c + '"/><rect x="10.6" y="16.6" width="2.8" height="1.6" rx=".6" fill="' + c + '"/>' +
      '<line x1="12" y1="18.8" x2="12" y2="22" stroke="' + c + '" stroke-width="1.2" opacity=".6"/>';
    if (type === 'porte') return '<rect x="5" y="2.5" width="14" height="19" rx="2" fill="none" stroke="' + c + '" stroke-width="2"/><path d="M5 21.5V4.2l9 1.8v17z" fill="' + c + '" opacity=".9"/><circle cx="12" cy="13.5" r="1.3" fill="' + f + '"/>';
    if (type === 'temperature') return '<path fill="' + c + '" d="' + P.thermo + '"/>';
    // toutes les lumières : suspension
    return '<rect x="11.1" y="1.5" width="1.8" height="6" rx=".9" fill="' + c + '"/><path d="M4 15.5a8 7.5 0 0 1 16 0z" fill="' + c + '"/><path d="M9.2 17.2h5.6a2.8 2.8 0 0 1-5.6 0z" fill="' + c + '" opacity=".8"/>';
  }

  function dessinPlan(mini) {
    var W = 535, H = 480, s = '';
    s += '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">';
    s += '<defs><linearGradient id="herbe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f6b3e"/><stop offset="1" stop-color="#1f4a2c"/></linearGradient>' +
         '<radialGradient id="halo"><stop offset="0" stop-color="#ffcc33" stop-opacity=".35"/><stop offset="1" stop-color="#ffcc33" stop-opacity="0"/></radialGradient></defs>';
    // Jardin : de l'herbe sur toute la largeur, dehors
    s += '<rect x="6" y="6" width="523" height="62" rx="12" fill="url(#herbe)"/>';
    for (var t = 0; t < 46; t++) {
      var hx = 16 + (t * 11.3) % 505, hy = 18 + (t * 17) % 40;
      s += '<path d="M' + hx + ' ' + (hy + 6) + 'l-2.5 -6M' + hx + ' ' + (hy + 6) + 'l0 -7M' + hx + ' ' + (hy + 6) + 'l2.5 -6" stroke="#4f9a5f" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".75"/>';
    }
    [[40, 26, '#ff7ab6'], [118, 50, '#ffd84d'], [415, 24, '#fff'], [470, 50, '#ff9f6b'], [300, 18, '#ffd84d']].forEach(function (f) {
      s += '<circle cx="' + f[0] + '" cy="' + f[1] + '" r="3" fill="' + f[2] + '"/><circle cx="' + f[0] + '" cy="' + f[1] + '" r="1.1" fill="#ffcc33"/>';
    });
    if (!mini) s += '<rect x="226" y="24" width="82" height="24" rx="12" fill="rgba(0,0,0,.35)"/><text x="267" y="41" text-anchor="middle" font-size="13" font-weight="600" fill="#d6f5dc">Jardin</text>';
    // Pièce
    s += '<rect x="10" y="74" width="515" height="396" rx="10" fill="#22262e" stroke="#3b4150" stroke-width="8"/>';
    // Baie vitrée (volet) côté jardin, presque contre le mur de droite
    s += '<line x1="330" y1="74" x2="508" y2="74" stroke="#5e9be0" stroke-width="8"/><line x1="419" y1="70" x2="419" y2="78" stroke="#22262e" stroke-width="2"/>';
    // Bureau, en haut à droite
    s += '<rect x="330" y="84" width="178" height="80" rx="8" fill="#3a3f4b" stroke="#4a5060" stroke-width="1.5"/>';
    if (!mini) s += '<text x="372" y="155" text-anchor="middle" font-size="11" fill="#aeb3c2">Bureau</text>';
    // Porte d'entrée en haut à gauche
    s += '<line x1="26" y1="74" x2="92" y2="74" stroke="#22262e" stroke-width="10"/>';
    s += '<line x1="26" y1="74" x2="26" y2="138" stroke="#8e8e93" stroke-width="3" stroke-linecap="round"/>';
    s += '<path d="M90 74 A64 64 0 0 1 26 138" fill="none" stroke="#8e8e93" stroke-width="1.5" stroke-dasharray="4 4"/>';
    if (!mini) s += '<text x="58" y="66" text-anchor="middle" font-size="11" fill="#8e8e93">Entrée</text>';
    Object.keys(app).forEach(function (k) {
      var a = app[k], c = a.conf; if (c.x == null) return;
      var px = 10 + c.x * 5.15, py = 74 + c.y * 3.96;
      var on = actif(k), lum = c.type === 'lumiere';
      var fond = !a.id ? '#2c2c2e' : (on ? (c.type === 'volet' ? '#64d2ff' : (c.type === 'porte' ? '#ff9f0a' : (c.type === 'temperature' ? '#ff7a45' : '#ffcc33'))) : '#2c2c2e');
      var coul = on ? '#1c1c1e' : '#c7c7cc';
      s += '<g class="mk" data-act="marqueur" data-cle="' + k + '"' + (a.id ? '' : ' opacity=".35"') + '>';
      if (on && lum) s += '<circle cx="' + px + '" cy="' + py + '" r="56" fill="url(#halo)"/>';
      s += '<circle cx="' + px + '" cy="' + py + '" r="28" fill="transparent"/>';
      s += '<circle cx="' + px + '" cy="' + (py + 2) + '" r="23" fill="rgba(0,0,0,.35)"/>';
      s += '<circle cx="' + px + '" cy="' + py + '" r="22" fill="' + fond + '" stroke="rgba(255,255,255,' + (on ? '.55' : '.14') + ')" stroke-width="2"/>';
      if (c.type === 'temperature' && etat(k) && !mini) {
        s += '<text x="' + px + '" y="' + (py + 5) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#f2f2f7">' + nombre(etat(k).state).split(',')[0] + '°</text>';
      } else {
        s += '<g transform="translate(' + (px - 12) + ',' + (py - 12) + ')">' + iconePlan(k, c.type, coul, fond) + '</g>';
      }
      s += '</g>';
    });
    return s + '</svg>';
  }

  /* ------------------------------------------------------------------
     Mon village : dessin animé repris de ta page « Village de mes projets ».
     Les infos privées (noms, résumés, agents, liens) sont dans village.js,
     rangé dans Home Assistant (jamais en ligne). Sans lui : bâtiments seuls.
     ------------------------------------------------------------------ */
  var Village = (function () {
    var cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    cv.className = 'vcanvas';
    var W = 0, H = 0, dpr = 1, T = 0, last = 0, night = 0, petit = true, focus = -1, selA = null;
    var motion = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var env = {};
    var BASE = [
      { id: 'ecole', full: 'École', col: '#6ec6ff', x: 130, y: 190, w: 190, h: 118 },
      { id: 'plan', full: 'Planification', col: '#a58bff', x: 125, y: 430, w: 92, h: 140 },
      { id: 'game', full: 'Jeux', col: '#ff7ab6', x: 315, y: 190, w: 140, h: 104 },
      { id: 'kio', full: 'Veille', col: '#ff8a6b', x: 315, y: 615, w: 76, h: 62 },
      { id: 'bar', full: 'Bar', col: '#ffc857', x: 315, y: 430, w: 132, h: 96 },
      { id: 'bib', full: 'Bibliothèque', col: '#7fe0b2', x: 125, y: 615, w: 124, h: 100 }
    ];
    var P = [], A = [], PBY = {}, LINKS = [], ZONES = [], ENS = {};
    // Deux dispositions : en hauteur (téléphone, tablette debout) et en largeur (tablette couchée)
    var DISPO = {
      haut: { ww: 410, top: -40, bot: 690, rows: [190, 430, 615], vx: [225], xr: [22, 388], fontaine: [225, 320], sapin: [196, 332],
        bat: { ecole: [130, 190], plan: [125, 430], game: [315, 190], kio: [315, 615], bar: [315, 430], bib: [125, 615] },
        zones: [[50, 240, 8, 384], [242, 480, 8, 190], [242, 480, 202, 190], [482, 662, 8, 384]],
        trees: [[20, 248, 1], [385, 252, 1.1], [205, 268, .9], [255, 272, .8], [20, 334, .9], [386, 334, .9], [22, 432, 1], [386, 432, 1.1], [205, 458, .8], [250, 462, .8], [20, 150, .9], [386, 150, .9], [250, 150, .8], [200, 72, .7], [205, 415, .7]].map(function (t) { return [t[0], t[1] <= 236 ? t[1] : t[1] <= 396 ? t[1] + 92 : t[1] + 125, t[2]]; }),
        lamps: [[62, 214], [200, 214], [355, 214], [62, 454], [200, 454], [355, 454], [62, 639], [200, 639], [355, 639]] },
      large: { ww: 690, top: -40, bot: 500, rows: [190, 430], vx: [235, 455], xr: [22, 668], fontaine: [345, 322], sapin: [316, 334],
        bat: { ecole: [125, 190], game: [345, 190], plan: [565, 190], bar: [125, 430], bib: [345, 430], kio: [565, 430] },
        zones: [[50, 240, 8, 444], [50, 240, 462, 220], [242, 480, 8, 222], [242, 480, 236, 446]],
        trees: [[20, 150, .9], [237, 150, .8], [457, 150, .8], [670, 150, .9], [200, 72, .7], [520, 76, .7], [30, 300, .9], [130, 296, .8], [215, 304, .9], [270, 300, .8], [420, 298, .9], [500, 302, .8], [600, 296, .9], [668, 304, 1], [20, 400, .9], [670, 400, .9], [237, 390, .8], [457, 392, .8]],
        lamps: [[62, 214], [200, 214], [290, 214], [420, 214], [510, 214], [640, 214], [62, 454], [200, 454], [290, 454], [420, 454], [510, 454], [640, 454]] }
    };
    var L = DISPO.haut;
    function placerBatiments() {
      P.forEach(function (p) { var b = L.bat[p.id]; p.x = b[0]; p.y = b[1]; var n = p.members.length;
        p.members.forEach(function (a, k) { a.hx = p.x - p.w * .36 + p.w * .72 * (n === 1 ? .5 : k / (n - 1)); a.fy = p.y + 22; a.x = a.hx; a.y = a.fy; }); });
      initFleurs();
    }
    function donnees() {
      var V = window.VILLAGE || {};
      var vp = {}; (V.projets || []).forEach(function (p) { vp[p.id] = p; });
      P = BASE.map(function (b, i) {
        var d = vp[b.id] || {};
        var p = { id: b.id, i: i, x: b.x, y: b.y, w: b.w, h: b.h, col: d.col || b.col, full: d.full || b.full, sum: d.sum || '', num: d.num || '', liens: d.liens || [], members: [] };
        PBY[p.id] = p; return p;
      });
      A = (V.agents || []).filter(function (a) { return PBY[a.p]; }).map(function (a) {
        var o = {}; for (var k in a) o[k] = a[k]; o.on = !!a.on; o.proj = PBY[a.p]; o.proj.members.push(o); return o;
      });
      P.forEach(function (p) {
        p.lit = p.members.some(function (a) { return a.on; });
        var n = p.members.length;
        p.members.forEach(function (a, k) {
          a.hx = p.x - p.w * .36 + p.w * .72 * (n === 1 ? .5 : k / (n - 1)); a.amp = n === 1 ? p.w * .3 : p.w * .72 / (n - 1) * .34;
          a.ph = k * 1.7 + p.i; a.sp = .45 + .1 * k; a.fy = p.y + 22; a.x = a.hx; a.y = a.fy;
        });
      });
      LINKS = (V.liens || []).filter(function (l) { return PBY[l[0]] && PBY[l[1]]; });
      ZONES = V.quartiers || [];
      ENS = V.enseignes || {};
    }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function rgba(hex, a) { var n = parseInt(hex.replace('#', ''), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
    function mx(a, b, t) { var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); function c(sh) { return Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t); } return 'rgb(' + c(16) + ',' + c(8) + ',' + c(0) + ')'; }
    function R(x, y, w, h, f, r) {
      ctx.fillStyle = f; ctx.beginPath();
      if (r) { var rr = typeof r === 'number' ? [r, r, r, r] : r; ctx.moveTo(x + rr[0], y); ctx.lineTo(x + w - rr[1], y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr[1]); ctx.lineTo(x + w, y + h - rr[2]); ctx.quadraticCurveTo(x + w, y + h, x + w - rr[2], y + h); ctx.lineTo(x + rr[3], y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr[3]); ctx.lineTo(x, y + rr[0]); ctx.quadraticCurveTo(x, y, x + rr[0], y); }
      else ctx.rect(x, y, w, h);
      ctx.fill();
    }
    function Ci(x, y, r, f) { ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); }
    function poly(p, f) { ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); ctx.fill(); }
    function txt(t, x, y, size, col, wt) { ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = wt + ' ' + size + 'px -apple-system,Roboto,system-ui,sans-serif'; ctx.fillText(t, x, y); }
    function win(x, y, w, h, lit) { var on = lit && (night < .4 || Math.sin(x * 12.9 + y * 7.3) > -.55); if (on) { ctx.fillStyle = 'rgba(255,217,138,' + (.16 + .14 * night) + ')'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6); } R(x, y, w, h, on ? '#ffd98a' : mx('#a9c3ee', '#363c66', night), 2); }
    function awning(x0, x1, y, h, c1, c2) { var n = Math.round((x1 - x0) / 11), w = (x1 - x0) / n; for (var i = 0; i < n; i++) { var c = i % 2 ? c2 : c1; R(x0 + i * w, y, w + .6, h, c); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x0 + i * w + w / 2, y + h, w / 2, 0, Math.PI); ctx.fill(); } }
    var BD = {
      ecole: function (l) {
        R(-95, -84, 190, 84, '#d8c7ae'); R(-95, -90, 190, 8, '#a8442f');
        poly([-54, -90, 0, -118, 54, -90], '#c0533c'); poly([-40, -92, 0, -112, 40, -92], '#d9755c');
        Ci(0, -100, 9, '#fff'); R(-1.8, -106, 3.6, 12, '#d0312d'); R(-6, -101.8, 12, 3.6, '#d0312d');
        [-36, -14, 14, 36].forEach(function (x) { R(x - 4, -84, 8, 78, '#f1e9dc'); });
        R(-11, -42, 22, 42, l ? '#ffd98a' : '#4a3b57', [11, 11, 0, 0]);
        [-86, -66].forEach(function (x) { win(x, -72, 13, 19, l); win(x, -44, 13, 19, l); win(-x - 13, -72, 13, 19, l); win(-x - 13, -44, 13, 19, l); });
        R(-34, -6, 68, 6, '#b9ad99'); R(70, -128, 2, 40, '#eee');
        var w = motion ? Math.sin(T * 3) * 3 : 0; poly([72, -128, 92, -122 + w, 72, -114], '#ff6b6b');
      },
      plan: function (l) {
        R(-40, -96, 80, 96, '#6f6cc0'); R(-47, -100, 94, 8, '#4d4a96');
        ctx.fillStyle = '#8b87dd'; ctx.beginPath(); ctx.arc(0, -100, 30, Math.PI, 0); ctx.fill(); R(-1, -142, 2, 14, '#d8d6ff'); Ci(0, -143, 3, '#ff6b6b');
        Ci(0, -76, 15, '#f6f0e3'); ctx.strokeStyle = '#3a3870'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -76, 15, 0, 6.283); ctx.stroke();
        var d = new Date(), mi = d.getMinutes() + d.getSeconds() / 60, h = (d.getHours() % 12) + mi / 60;
        ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, -76); ctx.lineTo(Math.sin(h / 6 * Math.PI) * 8, -76 - Math.cos(h / 6 * Math.PI) * 8); ctx.stroke();
        ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -76); ctx.lineTo(Math.sin(mi / 30 * Math.PI) * 12, -76 - Math.cos(mi / 30 * Math.PI) * 12); ctx.stroke();
        R(-26, -52, 52, 28, '#fff', 3); R(-26, -52, 52, 8, '#e0564f', [3, 3, 0, 0]);
        for (var r = 0; r < 2; r++) for (var c = 0; c < 5; c++) R(-22 + c * 9, -40 + r * 9, 6, 5, (r === 0 && c === 2) ? (l ? '#ffb454' : '#999') : '#d9dcec');
        R(-9, -18, 18, 18, l ? '#ffd98a' : '#3a3870', [9, 9, 0, 0]);
      },
      game: function (l) {
        R(-65, -70, 130, 70, '#4a3a85'); R(-70, -76, 140, 8, '#2d2357');
        R(-40, -106, 80, 30, '#1a1433', 4); ctx.strokeStyle = 'rgba(255,122,182,' + (.7 + .3 * (motion ? Math.sin(T * 5) : 1)) + ')'; ctx.lineWidth = 2; ctx.strokeRect(-38, -104, 76, 26);
        ctx.save(); ctx.shadowColor = '#ff7ab6'; ctx.shadowBlur = l ? 10 : 0; txt(ENS.game || 'GAME', 0, -91, 17, l ? '#ff9fcb' : '#8a5a75', 700); ctx.restore();
        [[-54, -58], [18, -58]].forEach(function (p, j) {
          R(p[0], p[1], 36, 26, '#0f0b24', 3);
          for (var i = 0; i < 8; i++) { var on = l && Math.floor(T * 3 + i * 1.7 + j) % 3 !== 0; R(p[0] + 4 + (i % 4) * 8, p[1] + 4 + Math.floor(i / 4) * 9, 6, 6, on ? ['#5ff', '#ff7ab6', '#ffd98a', '#8f8'][i % 4] : '#241d4a', 1); }
        });
        R(-9, -32, 18, 32, l ? '#2d2357' : '#241d4a', [9, 9, 0, 0]); Ci(0, -18, 3, l ? '#ffd98a' : '#555');
      },
      kio: function (l) {
        R(-32, -40, 64, 40, '#c46b57'); R(-38, -46, 76, 8, '#8e3d33'); awning(-38, 38, -38, 8, '#e8584e', '#fff1e6');
        R(-28, -18, 56, 6, '#6b3a30'); R(-20, -25, 14, 8, '#fff'); R(-3, -24, 12, 7, '#e9e4d8'); R(-18, -23, 10, 1.2, '#999');
        R(-26, -66, 52, 16, '#2b2236', 3); txt(ENS.kio || 'VEILLE', 0, -58, 8.5, l ? '#ffb59f' : '#7a6070', 700);
        win(14, -34, 10, 10, l);
      },
      bar: function (l) {
        R(-60, -60, 120, 60, '#7b4a3d'); R(-66, -66, 132, 8, '#4c2b27'); awning(-66, 66, -58, 14, '#ffc857', '#fff2d0');
        R(-42, -98, 84, 24, '#2a1b2b', 4);
        ctx.strokeStyle = l ? '#ffc857' : '#7a6a50'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-34, -92); ctx.lineTo(-20, -92); ctx.lineTo(-27, -83); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-27, -83); ctx.lineTo(-27, -77); ctx.moveTo(-31, -77); ctx.lineTo(-23, -77); ctx.stroke();
        txt(ENS.bar || 'BAR', 8, -86, 10, l ? '#ffd98a' : '#8a7a60', 700);
        for (var i = 0; i < 9; i++) Ci(-70 + i * 17.5, -100 + Math.sin(i / 8 * Math.PI) * 10, 2, ['#ffd98a', '#ff7ab6', '#7fe0b2', '#6ec6ff'][i % 4]);
        R(-9, -36, 18, 36, '#2a1b2b', [9, 9, 0, 0]); win(-52, -34, 18, 16, true); win(34, -34, 18, 16, true);
        [-48, 48].forEach(function (x) { ctx.fillStyle = '#5b3b32'; ctx.beginPath(); ctx.ellipse(x, 8, 12, 4, 0, 0, 6.283); ctx.fill(); Ci(x, 6, 2, '#ffd98a'); });
      },
      bib: function (l) {
        R(-58, -72, 116, 72, '#cdd9c9'); poly([-66, -72, 0, -100, 66, -72], '#6f8f78'); txt(ENS.bib || 'ARCHIVES', 0, -80, 6.5, '#fff', 700);
        [-48, -30, 30, 48].forEach(function (x) { R(x - 4, -68, 8, 60, '#f4f6ee'); });
        var ang = motion ? T * .4 : 0; Ci(0, -36, 17, '#555e72'); ctx.strokeStyle = '#c8d0e0'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, -36, 15, 0, 6.283); ctx.stroke();
        ctx.lineWidth = 2; for (var i = 0; i < 3; i++) { var a = ang + i * 2.094; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 3, -36 + Math.sin(a) * 3); ctx.lineTo(Math.cos(a) * 12, -36 + Math.sin(a) * 12); ctx.stroke(); }
        Ci(0, -36, 3.5, l ? '#7fe0b2' : '#8a90a0'); R(-62, -8, 124, 8, '#a9b8a6');
      }
    };
    // Décor
    var stars = [], flies = [], snow = [], hills = [], flw = [];
    for (var q = 0; q < 240; q++) stars.push([-700 + Math.random() * 1800, -420 + Math.random() * 450, Math.random() * 6.28, .4 + Math.random() * 1.1]);
    for (var f = 0; f < 16; f++) flies.push([Math.random() * 400, 60 + Math.random() * 480, Math.random() * 6.28, .3 + Math.random() * .5]);
    for (var s0 = 0; s0 < 55; s0++) snow.push([Math.random() * 420 - 10, Math.random() * 720, .6 + Math.random() * 1.2, Math.random() * 6.28]);
    for (var hx = -900; hx < 1300; hx += 70) hills.push([hx + ((hx * 37) % 23), 46 + ((hx * 13) % 5), 44 + Math.abs((hx * 29) % 34)]);
    var cars = [[212, 22, '#ff6b6b', .1], [452, -17, '#ffc857', .55], [637, 26, '#6ec6ff', .8]];
    function noel() { var d = new Date(), m = d.getMonth(), j = d.getDate(); return m === 11 || (m === 0 && j <= 6); }
    function nuitCible() {
      var sol = env.soleil && env.soleil();
      var d = new Date(), h = d.getHours() + d.getMinutes() / 60;
      if (sol === 'below_horizon') return 1; if (sol === 'above_horizon') return h >= 17 && h < 21 ? .25 : 0;
      if (h >= 20.5 || h < 6) return 1; if (h >= 19) return (h - 19) / 1.5; if (h >= 7.5) return 0; return 1 - (h - 6) / 1.5;
    }
    function tree(x, y, s) {
      var sw = motion ? Math.sin(T * .8 + x) * 1.2 : 0; ctx.save(); ctx.translate(x, y); ctx.scale(s, s); R(-2, -12, 4, 12, '#3a2b2a');
      Ci(sw, -20, 11, mx('#3f9d62', '#245a4a', night)); Ci(sw - 6, -14, 8, mx('#4db272', '#2d6b57', night)); Ci(sw + 6, -15, 8, mx('#2e8656', '#1f4f42', night));
      if (noel()) { ctx.fillStyle = mx('#ffffff', '#dfe6f5', night); ctx.beginPath(); ctx.ellipse(sw, -27, 7, 3.2, 0, 0, 6.283); ctx.fill(); ctx.beginPath(); ctx.ellipse(sw - 7, -19, 4, 2, 0, 0, 6.283); ctx.fill(); ctx.beginPath(); ctx.ellipse(sw + 7, -20, 4, 2, 0, 0, 6.283); ctx.fill(); }
      ctx.restore();
    }
    function guy(a, i) {
      var p = a.proj, on = a.on, col = p.col, x = a.x, y = a.y, bob = on && motion ? Math.abs(Math.sin(T * 7 + i)) * 2 : 0;
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y, 7, 2.5, 0, 0, 6.283); ctx.fill();
      R(x - 5, y - 14 - bob, 10, 13, on ? col : '#6d7399', 3); Ci(x, y - 19 - bob, 6, on ? '#ffe2c6' : '#aeb3d4');
      ctx.fillStyle = on ? col : '#6d7399'; ctx.beginPath(); ctx.arc(x, y - 20 - bob, 6.2, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      if (on) { Ci(x - 2, y - 19 - bob, .9, '#2b2540'); Ci(x + 2, y - 19 - bob, .9, '#2b2540'); }
      else { R(x - 3.5, y - 19, 3, .9, '#2b2540'); R(x + .5, y - 19, 3, .9, '#2b2540'); txt('z', x + 9, y - 28 + (motion ? Math.sin(T * 2 + i) * 2 : 0), 8, '#c3c7e6', 700); }
      if (a.ico) { ctx.save(); ctx.globalAlpha = on ? 1 : .45; ctx.font = '9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(a.ico, x, y - 34 - bob); ctx.restore(); }
      if (selA === a) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y - 12, 14, 0, 6.283); ctx.stroke(); }
      if (focus === p.i && a.nom && (p.members.length <= 4 || selA === a)) { txt(a.nom[0] || '', x, y + 9, 8, '#eef0ff', 500); txt(a.nom[1] || '', x, y + 18, 8, '#eef0ff', 500); }
    }
    function lpath(a, b) { var A1 = PBY[a], B1 = PBY[b], m = (A1.x + B1.x) / 2, vx = L.vx.reduce(function (r, v) { return Math.abs(v - m) < Math.abs(r - m) ? v : r; }, L.vx[0]);
      return [[A1.x, A1.y + 22], [vx, A1.y + 22], [vx, B1.y + 22], [B1.x, B1.y + 22]]; }
    function along(pts, t) { var L = [], tot = 0, i; for (i = 1; i < pts.length; i++) { var d = Math.sqrt(Math.pow(pts[i][0] - pts[i - 1][0], 2) + Math.pow(pts[i][1] - pts[i - 1][1], 2)); L.push(d); tot += d; } var r = t * tot; for (var j = 0; j < L.length; j++) { if (r <= L[j] || j === L.length - 1) { var k = L[j] ? r / L[j] : 0; return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * k, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * k]; } r -= L[j]; } }
    function initFleurs() {
      flw = [];
      for (var fi = 0; fi < (L === DISPO.large ? 50 : 34); fi++) {
        var fx = 14 + ((fi * 97) % (L.ww - 38)), fy = 60 + ((fi * 53) % (L.bot - 100));
        if (L.vx.some(function (v) { return Math.abs(fx - v) < 16; })) continue; if (L.rows.some(function (r) { return Math.abs(fy - r - 22) < 14; })) continue;
        if (P.some(function (p) { return Math.abs(fx - p.x) < p.w * .62 && fy < p.y + 30 && fy > p.y - p.h - 50; })) continue;
        flw.push([fx, fy, ['#ff7ab6', '#ffc857', '#b69cff', '#ff8a6b', '#fff'][fi % 5]]);
      }
    }
    // Caméra
    var CAM = { x: 205, y: 330, s: 1 }, CT = { x: 205, y: 330, s: 1 }, snap = true;
    function cible() {
      var cx = L.ww / 2, hm = L.bot - L.top;
      if (petit) { CT.s = Math.max(W / (L.ww + 20), H / (hm + 20)); CT.x = cx; CT.y = (L.top + L.bot) / 2 - 4; }   // petite image : remplit le cadre, tout le village visible (cadre au bon format)
      else if (focus < 0) { var tel = W / H < .75; CT.s = Math.min(W / (L.ww + (tel ? 12 : 16)), H / (hm * (tel ? .86 : 1))); CT.x = cx; CT.y = (L.top + L.bot) / 2 + (tel ? 14 : 6); }   // remplit la largeur (téléphone), on peut rogner un peu de ciel
      else { var b = P[focus]; CT.s = clamp(Math.min(W / (b.w + 90), H / (b.h + 170)), .9, 3); CT.x = b.x; CT.y = b.y - b.h / 2 + 14; }
    }
    function draw() {
      var s = CAM.s, n = night, i;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (W / 2 - CAM.x * s), dpr * (H / 2 - CAM.y * s));
      var g = ctx.createLinearGradient(0, -300, 0, 48); g.addColorStop(0, mx('#4f9fe8', '#0f1338', n)); g.addColorStop(.7, mx('#a6dbff', '#3b2f6d', n)); g.addColorStop(1, mx('#ffe6c4', '#cf7a8a', n));
      ctx.fillStyle = g; ctx.fillRect(-3000, -2000, 6400, 2048);
      if (n > .02) stars.forEach(function (t) { var tw = motion ? .5 + .5 * Math.sin(T * t[3] * 2 + t[2]) : .8; ctx.fillStyle = 'rgba(255,255,255,' + (.2 + .5 * tw) * n + ')'; ctx.beginPath(); ctx.arc(t[0], t[1], t[3], 0, 6.283); ctx.fill(); });
      var mg = ctx.createRadialGradient(348, -6, 2, 348, -6, 42); mg.addColorStop(0, 'rgba(255,240,190,.5)'); mg.addColorStop(1, 'rgba(255,240,190,0)'); ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(348, -6, 42, 0, 6.283); ctx.fill();
      Ci(348, -6, 13, mx('#ffdc6e', '#fff4d6', n));
      if (n < .98) for (var k = 0; k < 4; k++) { var cx = ((T * 4 + k * 150) % 640) - 140, cy = -26 + k * 20; ctx.fillStyle = 'rgba(255,255,255,' + (.8 * (1 - n)) + ')'; ctx.beginPath(); ctx.ellipse(cx, cy, 26, 8, 0, 0, 6.283); ctx.ellipse(cx + 14, cy - 5, 16, 8, 0, 0, 6.283); ctx.ellipse(cx - 14, cy - 3, 14, 6, 0, 0, 6.283); ctx.fill(); }
      hills.forEach(function (h) { Ci(h[0], h[1], h[2] * .5, mx('#79c488', '#1b3a52', n)); });
      var X = noel(), gg = ctx.createLinearGradient(0, 44, 0, 700);
      gg.addColorStop(0, mx(X ? '#b9dcc0' : '#8fd18b', X ? '#2f4a63' : '#27425a', n)); gg.addColorStop(1, mx(X ? '#9fcfa6' : '#68b46f', X ? '#22384b' : '#1b3040', n)); ctx.fillStyle = gg; ctx.fillRect(-3000, 44, 6400, 3000);
      ZONES.forEach(function (b0, zi) {
        var zr = L.zones[zi]; if (!zr) return; var b = [b0[0], zr[0], zr[1], b0[3], zr[2], zr[3]];
        R(b[4], b[1], b[5], b[2] - b[1], rgba(b[3], .11 + .05 * n), 12); ctx.setLineDash([5, 5]); ctx.strokeStyle = rgba(b[3], .4); ctx.lineWidth = 1; ctx.strokeRect(b[4], b[1], b[5], b[2] - b[1]); ctx.setLineDash([]);
        if (b[0]) { var zw = b[0].length * 5 + 12; R(b[4] + 6, b[2] - 14, zw, 11, rgba(b[3], .32), 5.5); txt(b[0], b[4] + 6 + zw / 2, b[2] - 8.5, 7, mx('#1d3a52', '#eef0ff', n), 700); }
      });
      var rd = mx('#8d8aa3', '#4a4468', n);
      var x0 = L.xr[0], x1 = L.xr[1], r0 = L.rows[0] + 22, r1 = L.rows[L.rows.length - 1] + 22;
      L.rows.forEach(function (y) { var yy = y + 22; ctx.fillStyle = rd; ctx.fillRect(x0, yy - 10, x1 - x0, 20); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke(); ctx.setLineDash([]); });
      L.vx.forEach(function (vx) { ctx.fillStyle = rd; ctx.fillRect(vx - 9, r0 - 10, 18, r1 - r0 + 20); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(vx, r0); ctx.lineTo(vx, r1); ctx.stroke(); ctx.setLineDash([]); });
      L.lamps.forEach(function (l) {
        R(l[0] - 1, l[1] - 26, 2, 26, mx('#6a6a86', '#2c2a44', n));
        if (n > .02) { var lg = ctx.createRadialGradient(l[0], l[1] - 28, 1, l[0], l[1] - 28, 24); lg.addColorStop(0, 'rgba(255,217,138,' + .5 * n + ')'); lg.addColorStop(1, 'rgba(255,217,138,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(l[0], l[1] - 28, 24, 0, 6.283); ctx.fill(); }
        Ci(l[0], l[1] - 28, 3, mx('#f4efe0', '#ffd98a', n));
      });
      if (!X) flw.forEach(function (f) { var c = mx(f[2], '#55607e', n * .7); R(f[0] - .4, f[1], .8, 4, mx('#3f8f55', '#2a4a50', n)); for (var q = 0; q < 5; q++) { var a = q * 1.2566; Ci(f[0] + Math.cos(a) * 1.7, f[1] + Math.sin(a) * 1.7, 1.3, c); } Ci(f[0], f[1], .9, mx('#ffe27a', '#8a8fae', n * .7)); });
      var fx = L.fontaine[0], fy = L.fontaine[1]; Ci(fx, fy, 17, mx('#cfc6b4', '#4a4a66', n)); Ci(fx, fy, 13, mx('#9b8f7c', '#3a3a55', n)); Ci(fx, fy, 11, mx('#6ec6ff', '#2b5c8a', n)); Ci(fx, fy, 3, mx('#e9e2d2', '#6a6a88', n));
      for (k = 0; k < 6; k++) { var ph = ((motion ? T * 1.3 : 0) + k / 6) % 1, an = k * 1.047; Ci(fx + Math.cos(an) * ph * 8, fy - 9 + ph * ph * 14 - ph * 6 + Math.sin(an) * ph * 3, 1.2, 'rgba(220,240,255,' + (.9 - ph * .7) + ')'); }
      L.trees.forEach(function (t) { tree(t[0], t[1], t[2]); });
      if (focus < 0) LINKS.forEach(function (l, li) {
        var pts = lpath(l[0], l[1]), o = li % 2 ? 3 : -3; ctx.save(); ctx.setLineDash([2, 5]); ctx.lineCap = 'round'; ctx.strokeStyle = rgba(PBY[l[0]].col, .55); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1] + o);
        for (var q = 1; q < pts.length; q++) ctx.lineTo(pts[q][0] + o * (q === 1 || q === 2 ? 1 : 0), pts[q][1] + o); ctx.stroke(); ctx.restore();
        var pt = along(pts, motion ? ((T * .05 + li * .27) % 1) : .5), bb = motion ? Math.abs(Math.sin(T * 8 + li)) * 1.5 : 0; Ci(pt[0], pt[1] + o, 5.5, 'rgba(0,0,0,.18)'); Ci(pt[0], pt[1] - 4 - bb + o, 5.2, '#fff');
        if (l[2]) { ctx.font = '7px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(l[2], pt[0], pt[1] - 4 - bb + o); }
      });
      if (X) {
        var tx = L.sapin[0], ty = L.sapin[1]; R(tx - 1.5, ty - 4, 3, 5, '#5a3b2a'); poly([tx - 11, ty - 4, tx + 11, ty - 4, tx, ty - 20], mx('#2e8656', '#1f5444', n)); poly([tx - 9, ty - 14, tx + 9, ty - 14, tx, ty - 28], mx('#3f9d62', '#25604c', n)); poly([tx - 6, ty - 23, tx + 6, ty - 23, tx, ty - 34], mx('#4db272', '#2d6b57', n));
        [[-6, -8], [5, -10], [-3, -17], [4, -19], [0, -26], [-5, -12], [7, -6]].forEach(function (b, bi) { var on = !motion || Math.sin(T * 3 + bi * 1.7) > -.2; Ci(tx + b[0], ty + b[1], 1.3, on ? ['#ff6b6b', '#ffd84a', '#6ec6ff', '#fff'][bi % 4] : 'rgba(0,0,0,.25)'); });
        poly([tx, ty - 40, tx + 1.5, ty - 36.5, tx + 4, ty - 36, tx + 2, ty - 34, tx + 2.5, ty - 31, tx, ty - 32.5, tx - 2.5, ty - 31, tx - 2, ty - 34, tx - 4, ty - 36, tx - 1.5, ty - 36.5], '#ffd84a');
        P.forEach(function (pp) { var w = pp.w * .9, y0 = pp.y - pp.h * .62; for (var gi = 0; gi < 9; gi++) { var on = !motion || Math.sin(T * 2.4 + gi + pp.i) > -.3; if (n > .15 || !motion) Ci(pp.x - w / 2 + w * gi / 8, y0 + Math.sin(gi / 8 * Math.PI) * 5, 1.2, on ? ['#ff6b6b', '#ffd84a', '#7fe0b2', '#b69cff'][gi % 4] : 'rgba(0,0,0,.2)'); } });
      }
      cars.forEach(function (c, ci) {
        var lg = L.xr[1] - L.xr[0], row = L.rows[ci % L.rows.length] + 22;
        var x = L.xr[0] + ((motion ? T * c[1] : c[3] * 300) + c[3] * lg) % lg; if (c[1] < 0) x = L.xr[1] - ((motion ? -T * c[1] : c[3] * 300) + c[3] * lg) % lg;
        var y = row + (c[1] < 0 ? -5 : 5), dir = c[1] < 0 ? -1 : 1; if (L.vx.some(function (v) { return Math.abs(x - v) < 14; })) return;
        if (n > .3) { var hg = ctx.createRadialGradient(x + dir * 9, y, 1, x + dir * 16, y, 16); hg.addColorStop(0, 'rgba(255,240,180,' + (.55 * n) + ')'); hg.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(x + dir * 14, y, 16, 0, 6.283); ctx.fill(); }
        R(x - 8, y - 3.5, 16, 7, c[2], 2.5); R(x - 4 + dir, y - 2.5, 7, 5, mx('#cfe8ff', '#ffe9a8', n), 1.5); Ci(x + dir * 7.5, y - 2, 1, '#fff6c8'); Ci(x + dir * 7.5, y + 2, 1, '#fff6c8'); Ci(x - dir * 7.6, y, 1, '#ff5a5a');
      });
      P.forEach(function (p, i) {
        ctx.save(); ctx.translate(p.x, p.y);
        if (focus === i) { ctx.fillStyle = rgba(p.col, .28); ctx.beginPath(); ctx.ellipse(0, 6, p.w * .68, 16, 0, 0, 6.283); ctx.fill(); }
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 3, p.w * .58, 6, 0, 0, 6.283); ctx.fill();
        BD[p.id](p.lit);
        if (p.lit && motion) for (var k2 = 0; k2 < 3; k2++) { var ph2 = (T * .35 + k2 / 3 + i * .17) % 1; ctx.fillStyle = 'rgba(' + (night > .5 ? '200,205,235' : '255,255,255') + ',' + (.35 * (1 - ph2)) + ')'; ctx.beginPath(); ctx.arc(p.w * .28 + Math.sin(ph2 * 6 + k2) * 3, -p.h + 4 - ph2 * 26, 2.5 + ph2 * 5, 0, 6.283); ctx.fill(); }
        if (focus < 0 || focus === i) {
          var lw = p.full.length * 5.6 + 16, ly = -p.h - 14; R(-lw / 2, ly - 8, lw, 16, p.col, 8); txt(p.full, 0, ly, 9.5, '#14183a', 700);
          if (focus < 0 && p.num) { var nw = p.num.length * 4.6 + 12; R(-nw / 2, ly - 27, nw, 13, 'rgba(20,24,58,.82)', 6.5); txt(p.num, 0, ly - 20.5, 7.5, '#fff', 700); }
          if (p.members.length && focus < 0) { var on2 = p.members.filter(function (a) { return a.on; }).length, bx = lw / 2 + 9; Ci(bx, ly, 7.5, on2 ? '#fff' : '#8a90bd'); Ci(bx, ly, 6, on2 ? '#2fbf84' : '#59608a'); txt(String(on2), bx, ly + .5, 8, '#fff', 700); }
        }
        ctx.restore();
      });
      A.forEach(function (a, i) { a.x = a.on && motion ? a.hx + Math.sin(T * a.sp + a.ph) * a.amp : a.hx; a.y = a.fy; guy(a, i); });
      if (X) { ctx.fillStyle = 'rgba(255,255,255,.75)'; snow.forEach(function (f) { var y = ((f[1] + (motion ? T * 12 * f[2] : 0)) % 740) - 40, x = f[0] * L.ww / 410 + Math.sin((motion ? T : 0) * .8 + f[3]) * 6; ctx.beginPath(); ctx.arc(x, y, f[2] * .9, 0, 6.283); ctx.fill(); }); }
      if (n > .02) flies.forEach(function (f) { var x = f[0] * L.ww / 410 + Math.sin(T * f[3] + f[2]) * 12, y = f[1] + Math.cos(T * f[3] * 1.3 + f[2]) * 8; Ci(x, y, 1.6, 'rgba(255,240,150,' + (.4 + .4 * Math.sin(T * 2 + f[2])) * n + ')'); });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var vg = ctx.createRadialGradient(W / 2, H * .48, Math.min(W, H) * .35, W / 2, H * .5, Math.max(W, H) * .75); vg.addColorStop(0, 'rgba(10,12,40,0)'); vg.addColorStop(1, 'rgba(10,12,40,' + (.18 + .22 * night) + ')'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
    function taille() {
      var r = cv.parentNode ? cv.parentNode.getBoundingClientRect() : { width: 0, height: 0 };
      if (!r.width || !r.height) return false;
      if (Math.round(r.width) !== W || Math.round(r.height) !== H) {
        W = Math.round(r.width); H = Math.round(r.height); dpr = Math.min(window.devicePixelRatio || 1, 2);
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; snap = true;
        var nl = W / H > 1.15 ? DISPO.large : DISPO.haut; if (nl !== L) { L = nl; placerBatiments(); }
      }
      return true;
    }
    var dernierFixe = -1e9;
    function image(ts) {
      requestAnimationFrame(image);
      if (!cv.parentNode || !document.body.contains(cv)) return;
      if (petit) {   // en petit : une image fixe, redessinée toutes les 30 s
        if (!taille()) return;
        if (!snap && ts - dernierFixe < 30000) return;
        dernierFixe = ts; snap = false; night = nuitCible();
        var m = motion; motion = false; cible(); CAM.x = CT.x; CAM.y = CT.y; CAM.s = CT.s; draw(); motion = m;
        return;
      }
      var dt = Math.min((ts - last) / 1000 || .016, .1); last = ts; T += dt;
      if (!taille()) return;
      night += (nuitCible() - night) * (1 - Math.exp(-dt * 1.6));
      cible();
      if (snap || !motion) { CAM.x = CT.x; CAM.y = CT.y; CAM.s = CT.s; snap = false; }
      else { var k = 1 - Math.exp(-dt * 5); CAM.x += (CT.x - CAM.x) * k; CAM.y += (CT.y - CAM.y) * k; CAM.s += (CT.s - CAM.s) * k; }
      draw();
    }
    function toucher(ev) {
      if (petit) { env.agrandir && env.agrandir(); return; }
      var r = cv.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
      var x = (px - W / 2) / CAM.s + CAM.x, y = (py - H / 2) / CAM.s + CAM.y, mr = 22 / CAM.s, best = null, bd = 1e9;
      A.forEach(function (a) { var d = Math.sqrt(Math.pow(x - a.x, 2) + Math.pow(y - a.y + 10, 2)); if (d <= Math.max(12, mr) && d < bd) { bd = d; best = a; } });
      if (!best) for (var i = P.length - 1; i >= 0; i--) { var p = P[i]; if (x >= p.x - p.w / 2 && x <= p.x + p.w / 2 && y >= p.y - p.h - 22 && y <= p.y + 30) { best = p; break; } }
      if (!best) { focus = -1; selA = null; return; }
      if (best.members) { focus = best.i; selA = null; env.ouvrir && env.ouvrir('village', best.id); }
      else { focus = best.proj.i; selA = best; env.ouvrir && env.ouvrir('agent', best.id); }
    }
    cv.addEventListener('click', toucher);
    function lancer() { donnees(); placerBatiments(); }
    lancer();
    if (!window.VILLAGE) {
      var sc = document.createElement('script'); sc.src = 'village.js?v=' + Date.now();
      sc.onload = function () { lancer(); snap = true; env.change && env.change(); }; sc.onerror = function () {};
      document.body.appendChild(sc);
    }
    requestAnimationFrame(image);
    return {
      env: env, canvas: cv,
      placer: function (hote, enPetit) { if (cv.parentNode !== hote) hote.appendChild(cv); if (petit !== enPetit) { petit = enPetit; focus = -1; selA = null; } snap = true; },
      fermer: function () { selA = null; },
      dezoomer: function () { focus = -1; selA = null; },
      projet: function (id) { return PBY[id]; },
      agent: function (id) { for (var i = 0; i < A.length; i++) if (A[i].id === id) return A[i]; return null; },
      aDesDonnees: function () { return !!window.VILLAGE; }
    };
  })();

  /* ------------------------------------------------------------------
     Affichage de la vue Maison
     ------------------------------------------------------------------ */
  function dessiner() {
    dessinerEntete();
    if (vue === 'maison') {
      dessinerSlots();
      dessinerAutos();
      dessinerMeteo();
      dessinerMedicaments();
      dessinerEau();
      dessinerPas();
      dessinerSport();
      dessinerRevisions();
      dessinerLecture();
      serrerColonne();
    }
    if (sheetOuverte && !glisse && !(document.activeElement && document.activeElement.tagName === 'INPUT')) rafraichirSheet();
  }

  function dessinerEntete() {
    var d = new Date();
    var jours = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    var mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    $('date').textContent = jours[d.getDay()] + ' ' + d.getDate() + ' ' + mois[d.getMonth()] + ' · ' + deux(d.getHours()) + ':' + deux(d.getMinutes());
    var h = d.getHours();
    $('hello').textContent = (h >= 18 || h < 5 ? 'Bonsoir ' : 'Bonjour ') + (C.prenom || '');

    // Pastille « Tout est calme »
    if (connexion !== 'ok') { $('calm').innerHTML = ''; return; }
    var ouvertes = [];
    Object.keys(etats).forEach(function (id) {
      if (id.indexOf('binary_sensor.') !== 0) return;
      var e = etats[id];
      if (CLASSES_OUVERTURE.indexOf(attr(e, 'device_class')) >= 0 && e.state === 'on') ouvertes.push(attr(e, 'friendly_name') || id);
    });
    var t = etat('temperature');
    var detail = (app.porte && app.porte.id ? (etat('porte').state === 'on' ? 'porte ouverte' : 'porte fermée') : '') +
                 (t ? (app.porte && app.porte.id ? ' · ' : '') + nombre(t.state) + '° dedans' : '');
    // Pastille de verrouillage : « verrouillée » (point rouge) seulement si une vraie serrure connectée dit « verrouillée »
    var serrures = Object.keys(etats).filter(function (id) { return id.indexOf('lock.') === 0; });
    var verrou = serrures.length && serrures.every(function (id) { return etats[id].state === 'locked'; }) && !ouvertes.length;
    var cal = $('calm'), temp = t ? nombre(t.state) + '° dedans' : '';
    cal.className = 'calm' + (verrou ? ' verrou' : ' ouverte');
    cal.innerHTML = '<span class="pt"></span><b>' + (verrou ? 'La maison est verrouillée' : 'La maison est ouverte') + '</b>' + (temp ? '<span class="d">' + esc(temp) + '</span>' : '');
  }

  function deux(n) { return (n < 10 ? '0' : '') + n; }

  function dessinerSlots() {
    var g = $('slot-grand'), p = $('slot-petit');
    g.className = 'card big';
    g.innerHTML = '<div class="lbl">Mon studio</div><div class="zone"><div class="plan">' + dessinPlan(false) + '</div></div>';
    if (!p.getAttribute('data-fait')) {
      p.setAttribute('data-fait', '1');
      p.className = 'card petit vpetit';
      p.setAttribute('data-vue', 'village');
      p.innerHTML = '<div class="village" id="vhost-petit"></div><div class="vchip">Mon village d’agents IA</div><div class="btn-swap">Entrer ' + ic('chev', 14) + '</div>';
    }
    if (vue === 'maison') Village.placer($('vhost-petit'), true);
  }

  function dessinerTuiles() {
    var h = '';
    Object.keys(app).forEach(function (k) {
      var a = app[k], c = a.conf;
      var cls = 'tile ' + c.type + (actif(k) ? ' on' : '') + (a.id ? '' : ' absent');
      h += '<button class="' + cls + '" data-act="tuile" data-cle="' + k + '"><span class="ti" data-act="icone" data-cle="' + k + '">' + ic(icone(c.type), 22) + '</span>' +
           '<div><div class="tn">' + esc(c.nom) + '</div><div class="ts">' + esc(descr(k)) + '</div></div></button>';
    });
    $('tiles').innerHTML = h;
  }

  /* ---------- Météo (façon app Météo d'Apple : maintenant + 12 prochaines heures, jour/nuit) ---------- */
  var METEO = {
    'sunny': 'Ensoleillé', 'clear-night': 'Nuit claire', 'partlycloudy': 'Éclaircies',
    'cloudy': 'Nuageux', 'rainy': 'Pluie', 'pouring': 'Averses', 'snowy': 'Neige',
    'snowy-rainy': 'Neige et pluie', 'fog': 'Brouillard', 'windy': 'Venteux',
    'windy-variant': 'Venteux', 'lightning': 'Orage', 'lightning-rainy': 'Orage', 'hail': 'Grêle', 'exceptional': 'Alerte météo'
  };
  var posMaison = null;
  if (C.meteo_position && C.meteo_position.latitude != null) posMaison = C.meteo_position;
  else setTimeout(function () { api('/config').then(function (c) { if (c && c.latitude != null) { posMaison = c; dessinerMeteo(); } }).catch(function () {}); }, 1500);
  // Lever / coucher du soleil (calcul approché, à quelques minutes près)
  function soleil(d, lat, lon) {
    var debut = Date.UTC(d.getFullYear(), 0, 0), n = Math.floor((d.getTime() - debut) / 86400000);
    var decl = -23.44 * Math.cos(2 * Math.PI / 365 * (n + 10)) * Math.PI / 180, phi = lat * Math.PI / 180;
    var b = 2 * Math.PI * (n - 81) / 364, eqt = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
    var x = (Math.sin(-0.833 * Math.PI / 180) - Math.sin(phi) * Math.sin(decl)) / (Math.cos(phi) * Math.cos(decl));
    if (x > 1) return { nuitPolaire: true }; if (x < -1) return { jourPolaire: true };
    var w = Math.acos(x) * 180 / Math.PI / 15, midi = 12 - lon / 15 - eqt / 60;
    var minuit = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return { lever: minuit + (midi - w) * 3600000, coucher: minuit + (midi + w) * 3600000 };
  }
  function estNuit(d, f) {
    if (f && f.is_day != null) return !f.is_day;
    var sun = etats['sun.sun'], t = d.getTime();
    if (sun && sun.attributes && sun.attributes.next_rising && sun.attributes.next_setting) {
      var lv = Date.parse(sun.attributes.next_rising), co = Date.parse(sun.attributes.next_setting);
      if (Math.abs(t - Date.now()) < 120000) return sun.state === 'below_horizon';
      if (co < lv) return t >= co && t < lv;            // il fait jour maintenant
      return t < lv || t >= co;                          // il fait nuit maintenant
    }
    if (posMaison) { var s0 = soleil(d, posMaison.latitude, posMaison.longitude); if (s0.nuitPolaire) return true; if (s0.jourPolaire) return false; return t < s0.lever || t >= s0.coucher; }
    var hh = d.getHours(); return hh < 8 || hh >= 18;
  }
  function libelleMeteo(c, nuit) {
    if (nuit && (c === 'sunny' || c === 'clear-night')) return 'Nuit claire';
    if (nuit && c === 'partlycloudy') return 'Quelques nuages';
    if (!nuit && c === 'clear-night') return 'Ensoleillé';
    return METEO[c] || c;
  }
  // Petites icônes dessinées (mêmes partout, comme sur iPhone)
  function icoMeteo(c, nuit, t) {
    t = t || 22;
    var nuage = '<path d="M9.5 26h14a5.6 5.6 0 0 0 .7-11.15A7.6 7.6 0 0 0 9.8 16.4 4.85 4.85 0 0 0 9.5 26z" fill="#e5e5ea"/>';
    var nuageG = '<path d="M9.5 24h14a5.6 5.6 0 0 0 .7-11.15A7.6 7.6 0 0 0 9.8 14.4 4.85 4.85 0 0 0 9.5 24z" fill="#c7c7cc"/>';
    var soleilS = function (cx, cy, r) { var g = ''; for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4; g += '<line x1="' + (cx + Math.cos(a) * (r + 2.5)).toFixed(1) + '" y1="' + (cy + Math.sin(a) * (r + 2.5)).toFixed(1) + '" x2="' + (cx + Math.cos(a) * (r + 5)).toFixed(1) + '" y2="' + (cy + Math.sin(a) * (r + 5)).toFixed(1) + '" stroke="#ffd60a" stroke-width="2.2" stroke-linecap="round"/>'; } return g + '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#ffd60a"/>'; };
    var lune = function (cx, cy, r) { return '<path d="M' + (cx + r * .35) + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx + r) + ' ' + (cy + r * .45) + 'A' + (r * .82) + ' ' + (r * .82) + ' 0 0 1 ' + (cx + r * .35) + ' ' + (cy - r) + 'z" fill="#f2f2f7"/>'; };
    var g;
    if (c === 'sunny' || c === 'clear-night') g = nuit ? lune(15, 16, 9) : soleilS(16, 16, 6.5);
    else if (c === 'partlycloudy') g = (nuit ? lune(11, 11, 6.5) : soleilS(11, 11, 4.6)) + nuage;
    else if (c === 'cloudy' || c === 'windy' || c === 'windy-variant' || c === 'exceptional') g = '<g transform="translate(-3 -3) scale(.8)">' + nuageG + '</g>' + nuage;
    else if (c === 'fog') g = '<g fill="none" stroke="#c7c7cc" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h20M4 17h22M7 22h18M10 27h12"/></g>';
    else if (c === 'snowy' || c === 'snowy-rainy') g = nuageG + '<g fill="#fff"><circle cx="11" cy="28" r="1.7"/><circle cx="17" cy="29" r="1.7"/><circle cx="23" cy="28" r="1.7"/></g>';
    else if (/lightning/.test(c)) g = nuageG + '<path d="M17 21l-4 6h4l-2 5 6-7h-4l2-4z" fill="#ffd60a"/>';
    else if (c === 'hail') g = nuageG + '<g fill="#e5e5ea"><circle cx="12" cy="28" r="2"/><circle cx="20" cy="29" r="2"/></g>';
    else g = nuageG + '<g stroke="#64d2ff" stroke-width="2.3" stroke-linecap="round"><path d="M11.5 26.5l-1.3 3.5M17 26.5l-1.3 3.5M22.5 26.5l-1.3 3.5"/></g>';   // pluie
    return '<svg class="wxi" width="' + t + '" height="' + t + '" viewBox="0 0 32 32">' + g + '</svg>';
  }
  function pluvieux(f) {
    var c = f.condition || '';
    return /rain|pouring|lightning|hail|snowy/.test(c) || (f.precipitation_probability != null ? f.precipitation_probability >= 50 : (f.precipitation || 0) >= 0.3);
  }
  function dessinerMeteo() {
    var el = $('meteo'); if (!el) return;
    var e = meteoId ? etats[meteoId] : meteoExt;
    if (e && (e.state === 'unavailable' || e.state === 'unknown')) e = meteoExt;
    if (!e) { el.innerHTML = '<div class="vide">Météo en cours de chargement…</div>'; if (meteoId && !meteoExtHeure) chargerMeteoExt(); return; }
    el.className = 'card wx2';
    var maint = new Date(), nuitNow = e.is_day != null ? !e.is_day : estNuit(maint);
    var tmp = attr(e, 'temperature'), resume = '', cases = '', temps = [], pluieH = null;
    if (previsions && previsions.length) {
      var heureCourante = new Date(maint); heureCourante.setMinutes(0, 0, 0);
      var liste = previsions.filter(function (f) { return new Date(f.datetime).getTime() >= heureCourante.getTime(); });
      // Prévisions toutes les heures sur 12 h (si la source donne un pas plus large, on prend ce qu'elle donne)
      liste = liste.filter(function (f) { return new Date(f.datetime).getTime() < heureCourante.getTime() + 12.5 * 3600000; }).slice(0, 12);
      liste.forEach(function (f, i) {
        var d = new Date(f.datetime), nuit = estNuit(d, f), tf = (i === 0 && tmp != null) ? tmp : f.temperature;
        temps.push(f.temperature);
        if (pluieH === null && i > 0 && pluvieux(f)) pluieH = d.getHours();
        var pp = f.precipitation_probability != null ? f.precipitation_probability : null;
        var pTxt = pp != null ? (pp >= 20 ? Math.round(pp / 10) * 10 + '%' : '') : ((f.precipitation || 0) >= 0.2 ? String(Math.round(f.precipitation * 10) / 10).replace('.', ',') + ' mm' : '');
        cases += '<div class="hh' + (i === 0 ? ' now' : '') + '"><span class="hh-h">' + (i === 0 ? 'Maint.' : d.getHours() + 'h') + '</span>' +
          '<span class="hh-i">' + icoMeteo(f.condition, nuit, 22) + '</span><span class="hh-p">' + (pTxt || '&nbsp;') + '</span><b>' + Math.round(tf) + '°</b></div>';
      });
    }
    if (pluvieux({ condition: e.state })) resume = '<span class="pluie">Il pleut en ce moment</span>';
    else if (pluieH !== null) resume = '<span class="pluie">Pluie prévue vers ' + pluieH + ' h</span>';
    else if (cases) resume = 'Pas de pluie d’ici 12 h';
    var mm = temps.length ? '<div class="wx-mm"><span>Max <b>' + Math.round(Math.max.apply(null, temps)) + '°</b></span><span>Min <b>' + Math.round(Math.min.apply(null, temps)) + '°</b></span></div>' : '';
    el.innerHTML = '<div class="wx-haut"><span class="wx-ic">' + icoMeteo(e.state, nuitNow, 40) + '</span><span class="wx-t">' + (tmp != null ? Math.round(tmp) + '°' : '') + '</span>' +
      '<div class="wx-d"><b>' + esc(libelleMeteo(e.state, nuitNow)) + '</b><span>' + (resume || 'Dehors') + '</span></div>' + mm + '</div>' +
      (cases ? '<div class="wx-h">' + cases + '</div>' : '');
  }

  /* ---------- Ambiances ---------- */
  function dessinerAmbiances() {
    var h = '';
    (C.ambiances || []).forEach(function (a, i) {
      h += '<button class="ambb" data-act="ambiance" data-i="' + i + '"><span class="ic" style="background:' + a.couleur + '33;color:' + a.couleur + '">' + trait(a.icone, 22) + '</span><span class="n">' + esc(a.nom) + '</span></button>';
    });
    $('ambiances').innerHTML = h;
  }

  // Tout ce qui fait bouger le volet demande un 2e appui (évite les ouvertures par erreur)
  // Double appui : 'partout' (ambiances + automatisations + volet), 'volet' (seulement ce qui bouge le volet) ou 'jamais'
  var DOUBLE = C.double_appui || 'partout';
  var aConfirmer = null;
  function confirme(cle, texte) {
    if (aConfirmer && aConfirmer.cle === cle && Date.now() - aConfirmer.t < 4000) { aConfirmer = null; return true; }
    aConfirmer = { cle: cle, t: Date.now() };
    toast(texte);
    return false;
  }
  function bougeVolet(a) { var act = (a && a.actions) || {}; return Object.keys(act).some(function (k) { var ap = C.appareils[k]; return ap && ap.type === 'volet'; }); }

  function lancerAmbiance(a, sansVolet) {
    if (a.script && etats[a.script]) return service('script', 'turn_on', { entity_id: a.script }).then(function () { toast('Ambiance « ' + a.nom + ' »'); });
    var promesses = [];
    var act = a.actions || {};
    Object.keys(act).forEach(function (k) {
      var ap = app[k]; if (!ap || !ap.id) return;
      var v = act[k];
      if (ap.conf.type === 'volet' && sansVolet) return;
      if (ap.conf.type === 'volet') {
        if (v === 'ouvrir') promesses.push(service('cover', 'open_cover', { entity_id: ap.id }));
        else if (v === 'fermer') promesses.push(service('cover', 'close_cover', { entity_id: ap.id }));
        else if (typeof v === 'number') promesses.push(service('cover', 'set_cover_position', { entity_id: ap.id, position: v }));
      } else if (ap.conf.type === 'lumiere') {
        if (!v.allume) promesses.push(service('light', 'turn_off', { entity_id: ap.id }));
        else promesses.push(allumer(ap.id, v.luminosite, v.couleur));
      }
    });
    return Promise.all(promesses).then(function () { toast('Ambiance « ' + a.nom + ' »'); }, function () {});
  }

  function modes(id) { return attr(etats[id], 'supported_color_modes') || []; }
  function gradable(id) { var m = modes(id); return m.length > 0 && !(m.length === 1 && m[0] === 'onoff'); }
  function coloree(id) { var m = modes(id); return m.indexOf('hs') >= 0 || m.indexOf('rgb') >= 0 || m.indexOf('rgbw') >= 0 || m.indexOf('rgbww') >= 0 || m.indexOf('xy') >= 0; }
  function allumer(id, lum, couleur) {
    var d = { entity_id: id };
    if (lum != null && gradable(id)) d.brightness_pct = lum;
    if (couleur && coloree(id)) d.rgb_color = couleur;
    return service('light', 'turn_on', d);
  }

  /* ---------- Pomodoro ---------- */
  var PO = C.pomodoro || { travail: 25, pause: 5, tours: 4 };
  var pomo = lireLocal('maison_pomo') || { actif: false };
  function lireLocal(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function ecrireLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function pomoDemarrer() {
    pomo = { actif: true, phase: 'travail', tour: 1, fin: Date.now() + PO.travail * 60000, pause: null };
    ecrireLocal('maison_pomo', pomo);
    if (PO.ambiance_au_debut) {
      (C.ambiances || []).forEach(function (a) { if (a.nom === PO.ambiance_au_debut) lancerAmbiance(a, true); });
    }
    bip(1);
    dessinerPomodoro();
  }
  function pomoPause() {
    if (!pomo.actif) return;
    if (pomo.pause) { pomo.fin = Date.now() + pomo.pause; pomo.pause = null; }
    else { pomo.pause = Math.max(0, pomo.fin - Date.now()); }
    ecrireLocal('maison_pomo', pomo); dessinerPomodoro();
  }
  function pomoArreter() { pomo = { actif: false }; ecrireLocal('maison_pomo', pomo); dessinerPomodoro(); }
  function pomoTic() {
    if (!pomo.actif || pomo.pause) return;
    if (Date.now() >= pomo.fin) {
      if (pomo.phase === 'travail') {
        if (pomo.tour >= PO.tours) { bip(3); toast('Bravo, séance terminée ! 🎉'); pomoArreter(); return; }
        pomo.phase = 'pause'; pomo.fin = Date.now() + PO.pause * 60000; bip(2); toast('C’est l’heure de la pause');
      } else {
        pomo.phase = 'travail'; pomo.tour++; pomo.fin = Date.now() + PO.travail * 60000; bip(1); toast('On s’y remet');
      }
      ecrireLocal('maison_pomo', pomo);
    }
    dessinerPomodoro();
  }
  function dessinerPomodoro() {
    var el = $('pomodoro'); if (!el) return;
    var R = 15, L = 2 * Math.PI * R, reste, total, couleur = '#bf5af2';
    if (pomo.actif) {
      reste = pomo.pause != null ? pomo.pause : Math.max(0, pomo.fin - Date.now());
      total = (pomo.phase === 'travail' ? PO.travail : PO.pause) * 60000;
      if (pomo.phase === 'pause') couleur = '#30d158';
    } else { reste = PO.travail * 60000; total = reste; }
    var frac = total ? reste / total : 0, min = Math.floor(reste / 60000), sec = Math.floor((reste % 60000) / 1000);
    var anneau = '<span class="li-ic pomo-ic"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="' + R + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="3.5"/><circle cx="18" cy="18" r="' + R + '" fill="none" stroke="' + couleur + '" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="' + L + '" stroke-dashoffset="' + (L * (1 - frac)) + '" transform="rotate(-90 18 18)"/></svg><b>🍅</b></span>';
    var titre, sous, btns;
    if (!pomo.actif) { titre = 'Pomodoro'; sous = PO.travail + ' min de concentration'; btns = '<button class="ok-btn violet" data-act="pomo-go">Démarrer</button>'; }
    else {
      titre = (pomo.phase === 'travail' ? 'Concentration ' : 'Pause ') + deux(min) + ':' + deux(sec);
      sous = pomo.pause != null ? 'En pause · tour ' + pomo.tour + ' / ' + PO.tours : (pomo.phase === 'travail' ? 'Tour ' + pomo.tour + ' / ' + PO.tours : 'Lève-toi, bois un verre d’eau');
      btns = '<button class="chip" data-act="pomo-pause">' + (pomo.pause != null ? 'Reprendre' : 'Pause') + '</button><button class="chip gris" data-act="pomo-stop">Arrêter</button>';
    }
    el.innerHTML = '<div class="ligne">' + anneau + '<div class="li-corps"><div class="li-t">' + titre + '</div><div class="li-s">' + sous + '</div></div><div class="li-btns">' + btns + '</div></div>';
  }


  var audio = null;
  function bip(fois) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      for (var i = 0; i < fois; i++) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        var t = audio.currentTime + i * 0.35;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.start(t); o.stop(t + 0.32);
      }
    } catch (e) {}
  }

  /* ---------- Fête (petits confettis) ---------- */
  function fete(el) {
    var r = el.getBoundingClientRect(), cols = ['#64d2ff', '#30d158', '#ffd60a', '#ff375f', '#bf5af2', '#ff9f0a'];
    for (var i = 0; i < 36; i++) {
      var c = document.createElement('span'); c.className = 'confetti';
      c.style.left = (r.left + r.width * Math.random()) + 'px'; c.style.top = (r.top + r.height / 2) + 'px';
      c.style.background = cols[i % cols.length];
      c.style.setProperty('--dx', (Math.random() * 240 - 120) + 'px'); c.style.setProperty('--dy', (-80 - Math.random() * 160) + 'px');
      c.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg'); c.style.animationDelay = (Math.random() * .15) + 's';
      document.body.appendChild(c);
      (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 1900); })(c);
    }
    el.classList.add('bravo'); setTimeout(function () { el.classList.remove('bravo'); }, 1200);
  }
  function jour() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function litres(ml) { return String(Math.round(ml / 100) / 10).replace('.', ','); }

  /* ---------- Une ligne « à faire » : même forme partout (bouton « C'est fait ») ---------- */
  function ligneTache(o) {
    return '<div class="ligne tache' + (o.fait ? ' fait' : '') + '"><span class="li-ic" style="background:' + o.fond + '">' + o.ic + '</span>' +
      '<div class="li-corps"><div class="li-t">' + esc(o.titre) + '</div>' + (o.sous ? '<div class="li-s' + (o.urgent && !o.fait ? ' urgent' : '') + '">' + esc(o.sous) + '</div>' : '') + '</div>' +
      (o.fait ? '<button class="fait-btn" data-act="' + o.act + '" data-v="0"' + (o.data || '') + ' aria-label="Annuler">' + ic('check', 15) + 'Fait</button>'
              : '<button class="ok-btn" data-act="' + o.act + '" data-v="1"' + (o.data || '') + '>C’est fait</button>') + '</div>';
  }

  /* ---------- Eau bue, en litres (remise à zéro chaque jour, gardée sur la tablette) ---------- */
  function eauListe() { return lireLocal('maison_eau_ml_' + jour()) || []; }
  function dessinerEau() {
    var el = $('eau'); if (!el) return;
    var obj = C.eau_objectif_ml || 2000, l = eauListe(), ml = l.reduce(function (a, b) { return a + b; }, 0), pc = Math.min(100, Math.round(ml / obj * 100)), fait = ml >= obj;
    el.className = 'bloc' + (fait ? ' fait' : '');
    el.innerHTML = '<div class="ligne"><span class="li-ic" style="background:rgba(100,210,255,.16)">💧</span><div class="li-corps">' +
      '<div class="li-haut"><span class="li-t">' + (fait ? 'Eau · objectif atteint 🎉' : 'Eau') + '</span><span class="li-val"><b>' + litres(ml) + '</b> / ' + litres(obj) + ' L</span></div>' +
      '<div class="mini-jauge eau-j"><i style="width:' + pc + '%"></i></div>' +
      '<div class="chips"><button class="chip" data-act="eau-plus" data-ml="250">+ Verre</button><button class="chip" data-act="eau-plus" data-ml="500">+ 0,5 L</button><button class="chip gris" data-act="eau-autre">Autre</button></div></div></div>';
  }
  function ajouterEau(ml) {
    if (!(ml > 0) || ml > 5000) { toast('Indique une quantité en mL, par exemple 330'); return; }
    var obj = C.eau_objectif_ml || 2000, l = eauListe(), avant = l.reduce(function (a, b) { return a + b; }, 0);
    l.push(ml); ecrireLocal('maison_eau_ml_' + jour(), l);
    var apres = avant + ml; dessinerEau();
    if (avant < obj && apres >= obj) { toast('Objectif atteint, bravo ! 🎉💧'); fete($('eau')); bip(2); }
    else if (avant < obj / 2 && apres >= obj / 2) toast('À mi-chemin, continue 💪');
    else toast('+' + (ml >= 1000 ? litres(ml) + ' L' : ml + ' mL') + ' 💧');
  }

  /* ---------- Lecture : pages du livre perso (remise à zéro chaque jour, gardée sur la tablette) ---------- */
  function pagesListe() { return lireLocal('maison_pages_' + jour()) || []; }
  function pagesLues() { return pagesListe().reduce(function (a, b) { return a + b; }, 0); }
  function dessinerLecture() {
    var el = $('lecture'); if (!el) return;
    var obj = C.lecture_objectif_pages || 10, n = pagesLues(), pc = Math.min(100, Math.round(n / obj * 100)), fait = n >= obj;
    el.className = 'bloc' + (fait ? ' fait' : '');
    el.innerHTML = '<div class="ligne"><span class="li-ic" style="background:rgba(255,204,128,.16)">📖</span><div class="li-corps">' +
      '<div class="li-haut"><span class="li-t">Mon livre</span><span class="li-val"><b>' + n + '</b> / ' + obj + ' pages' + (fait ? ' 🎉' : '') + '</span></div>' +
      '<div class="mini-jauge livre-j"><i style="width:' + pc + '%"></i></div></div>' +
      '<div class="li-btns"><button class="chip" data-act="page-plus" data-n="1" aria-label="Ajouter 1 page">+1</button><button class="chip" data-act="page-plus" data-n="5" aria-label="Ajouter 5 pages">+5</button><button class="chip gris" data-act="page-autre">Autre</button></div></div>';
  }
  function ajouterPages(n) {
    if (!(n > 0) || n > 1000) { toast('Indique un nombre de pages, par exemple 12'); return; }
    var obj = C.lecture_objectif_pages || 10, l = pagesListe(), avant = pagesLues();
    l.push(n); ecrireLocal('maison_pages_' + jour(), l);
    dessinerLecture();
    if (avant < obj && avant + n >= obj) { toast('Tes ' + obj + ' pages sont lues, bravo ! 📖🎉'); fete($('p-livre')); bip(2); }
    else toast('+' + n + (n > 1 ? ' pages' : ' page') + ' 📖');
  }
  function pagesLibre() { var v = parseInt(($('pages-libre') || {}).value, 10); if (v > 0 && v <= 1000) fermerSheet(); ajouterPages(v); }

  /* Colonne de droite : lignes un peu plus serrées seulement si tout ne tient pas à l'écran (page sans défilement) */
  var cleSerre = '';
  function serrerColonne() {
    var c = document.querySelector('.col-d'); if (!c) return;
    var cle = window.innerWidth + 'x' + window.innerHeight + '/' + c.querySelectorAll('.ligne').length;
    if (cle === cleSerre) return; cleSerre = cle;
    c.classList.remove('serre');
    if (c.clientHeight && c.scrollHeight > c.clientHeight + 1) c.classList.add('serre');
  }

  /* ---------- Pas (capteur de l'app Home Assistant de l'iPhone) ---------- */
  var pasFete = lireLocal('maison_pas_fete_' + jour());
  function pasId() {
    var p = C.pas_entite || 'auto';
    if (p !== 'auto') return etats[p] ? p : null;
    var ids = Object.keys(etats).filter(function (id) { var e = etats[id]; return id.indexOf('sensor.') === 0 && (/_steps$/.test(id) || /_pas$/.test(id) || attr(e, 'unit_of_measurement') === 'steps' || attr(e, 'unit_of_measurement') === 'pas'); });
    return ids[0] || null;
  }
  function dessinerPas() {
    var el = $('pas'); if (!el) return;
    var obj = C.pas_objectif || 10000, id = pasId(), e = id ? etats[id] : null, n = e ? parseInt(e.state, 10) : NaN, ok = e && !isNaN(n);
    var pc = ok ? Math.min(100, Math.round(n / obj * 100)) : 0, fait = ok && n >= obj;
    el.className = 'bloc' + (fait ? ' fait' : '');
    el.innerHTML = '<div class="ligne"><span class="li-ic" style="background:rgba(255,159,10,.16)">👟</span><div class="li-corps">' +
      '<div class="li-haut"><span class="li-t">' + (fait ? 'Pas · objectif atteint 🎉' : 'Pas') + '</span><span class="li-val">' + (ok ? '<b>' + n.toLocaleString('fr-FR') + '</b> / ' : '') + obj.toLocaleString('fr-FR') + '</span></div>' +
      '<div class="mini-jauge pas-j"><i style="width:' + pc + '%"></i></div>' +
      (ok ? '' : '<div class="li-s">À activer dans l’app HA de l’iPhone</div>') + '</div></div>';
    if (fait && !pasFete) { pasFete = true; ecrireLocal('maison_pas_fete_' + jour(), true); toast('10 000 pas, bravo ! 👟🎉'); fete(el); }
  }

  /* ---------- Séance de sport du jour ---------- */
  function dessinerSport() {
    var el = $('sport'); if (!el) return;
    if (C.sport === false) { el.innerHTML = ''; return; }
    var fait = !!lireLocal('maison_sport_' + jour());
    el.innerHTML = ligneTache({ ic: '🏃', fond: 'rgba(48,209,88,.16)', titre: 'Séance de sport', sous: '', fait: fait, act: 'sport' });
  }

  /* ---------- Révisions : objectifs du jour, même forme ---------- */
  function objectifs() {
    var r = C.revisions, anciens = ['Faire mes ancrages|Revoir un cours|Faire une série de QCM', 'Ancrages|Revoir un cours|Série de QCM'];
    if (!r || anciens.indexOf(r.join('|')) >= 0) r = ['Faire mes ancrages', 'Suivre mon programme de révision du jour'];   // ancienne liste d'exemple → sa liste à elle
    var base = r.map(function (t) { return { t: t, perso: false }; });
    return base.concat((lireLocal('maison_revi_perso') || []).map(function (t) { return { t: t, perso: true }; }));
  }
  function icoObjectif(t) { return /ancrage/i.test(t) ? '⚓' : /qcm/i.test(t) ? '✅' : /programme|planning/i.test(t) ? '🗓️' : /cours|fiche/i.test(t) ? '📖' : /flash|carte/i.test(t) ? '🧠' : '📝'; }
  function dessinerRevisions() {
    var el = $('revisions'); if (!el) return;
    var l = objectifs(), coche = lireLocal('maison_revi_' + jour()) || {}, n = l.filter(function (o) { return coche[o.t]; }).length;
    var cpt = $('revi-compte'); if (cpt) cpt.textContent = l.length ? n + ' / ' + l.length + (n === l.length ? ' 🎉' : '') : '';
    el.innerHTML = l.map(function (o, i) {
      return ligneTache({ ic: icoObjectif(o.t), fond: 'rgba(191,90,242,.16)', titre: o.t, sous: '', fait: !!coche[o.t], act: 'revi', data: ' data-i="' + i + '"' });
    }).join('');
  }
  function eauLibre() { var v0 = parseInt(($('eau-libre') || {}).value, 10); if (v0 > 0) { fermerSheet(); ajouterEau(v0); } else toast('Indique une quantité en mL'); }
  function ajouterObjectif() {
    var c = $('revi-champ'), v = c ? c.value.trim() : ''; if (!v) return;
    var p = lireLocal('maison_revi_perso') || []; if (p.indexOf(v) < 0) p.push(v); ecrireLocal('maison_revi_perso', p);
    dessinerRevisions(); rafraichirSheet(); toast('Objectif ajouté ✨');
  }

  /* ---------- Médicaments ---------- */
  function cleJour() { var d = new Date(); return 'maison_med_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function prises() {
    var l = lireLocal('maison_prises');
    if (!l) {
      l = (C.medicaments || []).map(function (m) { return { nom: m.nom, heure: m.heure }; });
      if (!l.some(function (m) { return nomCourt(m.nom) === 'Midi'; })) l.push({ nom: 'Médicaments du midi', heure: '12:30', off: true });   // prête, à activer si besoin
    }
    return l;
  }
  function nomCourt(n) { return /matin/i.test(n) ? 'Matin' : /midi/i.test(n) ? 'Midi' : /soir/i.test(n) ? 'Soir' : /coucher|nuit/i.test(n) ? 'Coucher' : n; }
  function heureCourte(h) { var p = String(h || '').split(':'); return parseInt(p[0], 10) + ' h' + (p[1] && p[1] !== '00' ? ' ' + p[1] : ''); }
  function dessinerMedicaments() {
    var el = $('medicaments'); if (!el) return;
    var liste = prises().filter(function (m) { return !m.off; }).sort(function (a, b) { return a.heure < b.heure ? -1 : 1; });
    var pris = lireLocal(cleJour()) || {}, mt = new Date(), minutes = mt.getHours() * 60 + mt.getMinutes();
    el.innerHTML = liste.map(function (m) {
      var hm = String(m.heure).split(':'), mn = parseInt(hm[0], 10) * 60 + parseInt(hm[1] || '0', 10), du = minutes >= mn && !pris[m.nom];
      return ligneTache({ ic: '💊', fond: 'rgba(255,55,95,.14)', titre: 'Médicaments · ' + nomCourt(m.nom), sous: du ? 'À prendre (' + heureCourte(m.heure) + ')' : heureCourte(m.heure), urgent: du, fait: !!pris[m.nom], act: 'med', data: ' data-nom="' + esc(m.nom) + '"' });
    }).join('');
  }


  /* ------------------------------------------------------------------
     Vue Automatisations
     ------------------------------------------------------------------ */
  var lanceRecemment = {};
  function iconeAuto(nom) {
    var n = nom.toLowerCase();
    if (/ouvr/.test(n) && /volet/.test(n)) return ic('up', 26);
    if (/ferm/.test(n) && /volet/.test(n)) return ic('down', 26);
    if (/volet/.test(n)) return ic('blind', 24);
    if (/nuit|dodo|coucher/.test(n)) return ic('moon', 24);
    if (/matin|réveil|reveil|lever/.test(n)) return ic('sun', 24);
    if (/lumi|ruban|lampe|éclair/.test(n)) return ic('bulb', 24);
    if (/porte|départ|depart|arriv/.test(n)) return ic('door', 24);
    return ic('bolt', 24);
  }
  function ilYa(iso) {
    if (!iso) return 'Jamais lancée';
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'Lancée à l’instant';
    if (s < 3600) return 'Lancée il y a ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'Lancée il y a ' + Math.round(s / 3600) + ' h';
    var j = Math.round(s / 86400); return 'Lancée il y a ' + j + ' jour' + (j > 1 ? 's' : '');
  }
  function dessinerAutos() {
    var el = $('autos');
    if (connexion !== 'ok') { el.innerHTML = '<div class="vide-autos">Dès que la page sera reliée à Home Assistant, tes automatisations apparaîtront ici.</div>'; return; }
    var cachees = C.automatisations_masquees || [];
    var scriptsAmb = (C.ambiances || []).map(function (a) { return a.script; });
    var autos = [], scripts = [];
    Object.keys(etats).forEach(function (id) {
      if (cachees.indexOf(id) >= 0) return;
      if (id.indexOf('automation.') === 0) autos.push(etats[id]);
      else if (id.indexOf('script.') === 0 && scriptsAmb.indexOf(id) < 0) scripts.push(etats[id]);
    });
    var tri = function (a, b) { return (attr(a, 'friendly_name') || '').localeCompare(attr(b, 'friendly_name') || '', 'fr'); };
    autos.sort(tri); scripts.sort(tri);
    function carte(e) {
      var nom = attr(e, 'friendly_name') || e.entity_id;
      var off = e.state === 'off';
      var lance = lanceRecemment[e.entity_id] && Date.now() - lanceRecemment[e.entity_id] < 2500;
      var sous = off ? 'Désactivée' : (e.entity_id.indexOf('script.') === 0 ? 'Toucher pour lancer' : ilYa(attr(e, 'last_triggered')));
      return '<button class="auto' + (off ? ' off' : '') + (lance ? ' lance' : '') + '" data-act="auto" data-id="' + esc(e.entity_id) + '">' +
        '<span class="ic">' + iconeAuto(nom) + '</span><div><div class="n">' + esc(nom) + '</div><div class="s">' + (lance ? 'C’est parti !' : esc(sous)) + '</div></div>' +
        '<span class="go">' + ic(lance ? 'check' : 'play', 22) + '</span></button>';
    }
    var h = '<div class="lbl">Mes automatisations</div>';
    h += autos.length ? '<div class="agrid">' + autos.map(carte).join('') + '</div>' : '<div class="vide-autos">Aucune automatisation pour l’instant.</div>';
    if (scripts.length) h += '<div class="lbl" style="margin-top:12px">Mes scripts</div><div class="agrid">' + scripts.map(carte).join('') + '</div>';
    el.innerHTML = h;
  }

  function lancerAuto(id) {
    var dom = id.split('.')[0];
    var p = dom === 'automation' ? service('automation', 'trigger', { entity_id: id, skip_condition: true }) : service(dom, 'turn_on', { entity_id: id });
    p.then(function () {
      lanceRecemment[id] = Date.now();
      toast('« ' + (attr(etats[id], 'friendly_name') || id) + ' » lancée');
      dessiner();
      setTimeout(dessiner, 2600);
    }, function () {});
  }

  /* ------------------------------------------------------------------
     Fenêtres de réglage (lumière, volet, réglages)
     ------------------------------------------------------------------ */
  function ouvrirSheet(type, cle) { sheetOuverte = { type: type, cle: cle }; $('voile').className = 'voile'; $('sheet').className = 'sheet'; rafraichirSheet(); }
  function fermerSheet() { if (typeof Village !== 'undefined') Village.fermer(); sheetOuverte = null; $('voile').className = 'voile cache'; $('sheet').className = 'sheet cache'; }

  var COULEURS = [[255, 170, 90], [255, 244, 229], [255, 120, 50], [255, 55, 95], [191, 90, 242], [90, 80, 255], [100, 210, 255], [48, 209, 88]];

  function rafraichirSheet() {
    var s = sheetOuverte; if (!s) return;
    var el = $('sheet'), h = '<button class="ferme" data-act="fermer">' + ic('close', 18) + '</button>';
    if (s.type === 'appareil') {
      var a = app[s.cle], e = etat(s.cle);
      h += '<h3>' + esc(a.conf.nom) + '</h3><div class="sous">' + esc(descr(s.cle)) + '</div>';
      if (!e) {
        h += '<div class="aide">Cet appareil n’est pas encore relié. Quand il sera ajouté dans Home Assistant, il apparaîtra ici tout seul.</div>';
      } else if (a.conf.type === 'volet') {
        h += '<div class="rang"><button class="gros" data-act="volet" data-v="open_cover">' + ic('up', 30) + 'Ouvrir</button>' +
             '<button class="gros" data-act="volet" data-v="stop_cover">' + ic('stop', 24) + 'Stop</button>' +
             '<button class="gros" data-act="volet" data-v="close_cover">' + ic('down', 30) + 'Fermer</button></div>';
        if (attr(e, 'current_position') != null && (attr(e, 'supported_features') & 4)) {
          h += '<label>Position : <span id="val-pos">' + attr(e, 'current_position') + '</span> %</label><input type="range" class="curseur" min="0" max="100" step="5" value="' + attr(e, 'current_position') + '" data-act="position">';
        }
      } else if (a.conf.type === 'lumiere') {
        h += '<div class="rang"><button class="gros' + (estAllume(e) ? ' on' : '') + '" data-act="basculer">' + ic('bulb', 28) + (estAllume(e) ? 'Éteindre' : 'Allumer') + '</button></div>';
        if (gradable(a.id)) {
          var b = attr(e, 'brightness'); var pc = b != null ? Math.round(b / 2.55) : 0;
          h += '<label>Luminosité : <span id="val-lum">' + pc + '</span> %</label><input type="range" class="curseur" min="1" max="100" value="' + (pc || 50) + '" data-act="luminosite">';
        } else {
          h += '<div class="aide">Cette lumière s’allume ou s’éteint seulement. Pour l’intensité, utilise ton variateur mural.</div>';
        }
        if (coloree(a.id)) {
          h += '<label>Couleur</label><div class="couleurs" style="margin-top:8px">' + COULEURS.map(function (c, i) {
            return '<button class="pastille" style="background:rgb(' + c.join(',') + ')" data-act="couleur" data-i="' + i + '"></button>';
          }).join('') + '</div>';
        }
      } else {
        h += '<div class="aide">' + esc(a.conf.nom) + ' : ' + esc(descr(s.cle)) + '</div>';
      }
    } else if (s.type === 'village') {
      var pv = Village.projet(s.cle) || {}, mem = pv.members || [], nOn = mem.filter(function (a) { return a.on; }).length;
      h += '<h3 style="color:' + pv.col + '">' + esc(pv.full) + '</h3><div class="sous">' + (mem.length ? mem.length + (mem.length > 1 ? ' agents · ' : ' agent · ') + nOn + (nOn > 1 ? ' actifs' : ' actif') : 'Aucun agent') + (pv.num ? ' · ' + esc(pv.num) : '') + '</div>';
      if (pv.sum) h += '<div class="aide">' + esc(pv.sum) + '</div>';
      if (!Village.aDesDonnees()) h += '<div class="aide">Ajoute le fichier village.js dans Home Assistant pour voir tes vrais agents.</div>';
      h += mem.slice().sort(function (a, b) { return b.on - a.on; }).map(function (a) {
        return '<button class="vrow' + (a.on ? '' : ' off') + '" data-act="vagent" data-id="' + esc(a.id) + '"><span class="vd" style="background:' + (a.on ? pv.col : 'transparent') + '"></span><span class="vt"><b>' + esc((a.ico ? a.ico + ' ' : '') + a.full) + '</b><small>' + esc(a.on ? a.quand : 'désactivé') + '</small></span></button>';
      }).join('');
      if (pv.liens && pv.liens.length) h += '<div class="rang" style="margin-top:12px">' + pv.liens.map(function (l) { return '<a class="b b-gris vlien" href="' + esc(l[1]) + '" target="_blank" rel="noopener">' + esc(l[0]) + '</a>'; }).join('') + '</div>';
    } else if (s.type === 'agent') {
      var ag = Village.agent(s.cle) || {}, pj = ag.proj || {};
      h += '<h3>' + esc((ag.ico ? ag.ico + ' ' : '') + (ag.full || '')) + '</h3><div class="sous"><span class="vpill' + (ag.on ? ' on' : '') + '">' + (ag.on ? 'Actif' : 'Désactivé') + '</span> ' + esc(pj.full || '') + '</div>';
      if (ag.sum) h += '<div class="aide">' + esc(ag.sum) + '</div>';
      h += '<div class="liste-ent"><div><span>Quand</span><span>' + esc(ag.quand || '-') + '</span></div><div><span>Dernier passage</span><span>' + esc(ag.dernier || '-') + '</span></div><div><span>Prochain</span><span>' + esc(ag.prochain || '-') + '</span></div></div>';
      h += '<div class="rang" style="margin-top:12px"><button class="b b-gris" data-act="vprojet" data-id="' + esc(ag.p || '') + '">‹ ' + esc(pj.full || 'Retour') + '</button></div>';
    } else if (s.type === 'eau') {
      h += '<h3>💧 Ajouter de l’eau</h3><div class="sous">Quantité bue, en millilitres</div>';
      h += '<div class="rang"><input class="champ" id="eau-libre" type="number" inputmode="numeric" min="0" step="50" placeholder="Par exemple 330"><button class="b b-violet" data-act="eau-libre">Ajouter</button></div>';
      h += '<div class="rang">' + [330, 750, 1000].map(function (v) { return '<button class="b b-gris" data-act="eau-plus" data-ml="' + v + '">' + (v >= 1000 ? '1 L' : v + ' mL') + '</button>'; }).join('') + '</div>';
      if (eauListe().length) h += '<div class="rang"><button class="b b-gris" data-act="eau-moins">↺ Annuler le dernier ajout (' + eauListe()[eauListe().length - 1] + ' mL)</button></div>';
    } else if (s.type === 'lecture') {
      var lpg = pagesListe();
      h += '<h3>📖 Mon livre</h3><div class="sous">Combien de pages viens-tu de lire ?</div>';
      h += '<div class="rang"><input class="champ" id="pages-libre" type="number" inputmode="numeric" min="1" max="1000" step="1" placeholder="Par exemple 12"><button class="b b-violet" data-act="page-libre">Ajouter</button></div>';
      if (lpg.length) h += '<div class="rang"><button class="b b-gris" data-act="page-moins">↺ Annuler le dernier ajout (' + lpg[lpg.length - 1] + (lpg[lpg.length - 1] > 1 ? ' pages' : ' page') + ')</button></div>';
    } else if (s.type === 'prises') {
      h += '<h3>💊 Mes prises de médicaments</h3><div class="sous">Active seulement celles de la période. Les autres sont cachées de la page.</div>';
      var lp = prises().slice().sort(function (a, b) { return a.heure < b.heure ? -1 : 1; });
      h += lp.length ? lp.map(function (m) { return '<div class="obj-l"><span>' + esc(nomCourt(m.nom)) + ' <small>· ' + heureCourte(m.heure) + '</small></span>' + '<span>' + (/^(Matin|Midi|Soir)$/.test(nomCourt(m.nom)) ? '' : '<button class="chip gris" data-act="prise-suppr" data-nom="' + esc(m.nom) + '">Retirer</button> ') + '<button class="interr' + (m.off ? '' : ' on') + '" data-act="prise-onoff" data-nom="' + esc(m.nom) + '" aria-label="' + (m.off ? 'Activer' : 'Désactiver') + '"><i></i></button></span></div>'; }).join('') : '<div class="obj-l"><small>Aucune prise en ce moment</small></div>';
      var manquent = [['Médicaments du matin', '08:00', 'Matin'], ['Médicaments du midi', '12:00', 'Midi'], ['Médicaments du soir', '20:00', 'Soir'], ['Médicaments au coucher', '22:30', 'Coucher']].filter(function (q) { return !lp.some(function (m) { return nomCourt(m.nom) === q[2]; }); });
      if (manquent.length) h += '<div class="rang" style="margin-top:14px">' + manquent.map(function (q) { return '<button class="b b-gris" data-act="prise-ajout" data-nom="' + q[0] + '" data-h="' + q[1] + '">+ ' + q[2] + '</button>'; }).join('') + '</div>';
      h += '<div class="rang"><input class="champ" id="prise-nom" type="text" maxlength="30" placeholder="Autre (ex. Vitamine D)"><input class="champ" id="prise-heure" type="time" value="09:00" style="flex:.6"><button class="b b-violet" data-act="prise-ajout" style="flex:.6">Ajouter</button></div>';
    } else if (s.type === 'objectifs') {
      h += '<h3>📚 Mes objectifs de révision</h3><div class="sous">Ils reviennent chaque jour, à valider avec « C’est fait »</div>';
      h += objectifs().map(function (o, i) { return '<div class="obj-l"><span>' + icoObjectif(o.t) + ' ' + esc(o.t) + '</span>' + (o.perso ? '<button class="chip gris" data-act="revi-suppr" data-i="' + i + '">Retirer</button>' : '<small>de base</small>') + '</div>'; }).join('');
      h += '<div class="rang" style="margin-top:12px"><input class="champ" id="revi-champ" type="text" maxlength="40" placeholder="Nouvel objectif"><button class="b b-violet" data-act="revi-ajout">Ajouter</button></div>';
    } else if (s.type === 'reglages') {
      h += '<h3>Réglages</h3><div class="sous">' + (jeton() ? 'Reliée avec une clé' : (sessionHA() ? 'Reliée automatiquement par ta connexion Home Assistant' : 'Pas encore reliée')) + '</div>';
      h += '<label>Clé d’accès (facultatif)</label><input class="champ" id="champ-jeton" type="password" placeholder="Colle ta clé ici" value="' + (jeton() ? '••••••••••••' : '') + '">';
      h += '<div class="aide">Crée-la dans Home Assistant : ton profil (rond en bas à gauche) › onglet Sécurité › Jetons d’accès longue durée › Créer un jeton. Utile seulement si la connexion automatique ne marche pas. Elle reste uniquement sur cette tablette.</div>';
      h += '<div class="rang"><button class="b b-violet" data-act="jeton-ok">Enregistrer</button><button class="b b-gris" data-act="jeton-effacer">Effacer la clé</button></div>';
      h += '<label>Appareils trouvés</label><div class="liste-ent">';
      Object.keys(app).forEach(function (k) {
        h += '<div><span>' + esc(app[k].conf.nom) + '</span>' + (app[k].id ? '<code class="ok">' + esc(app[k].id) + '</code>' : '<span class="ko">pas encore trouvé</span>') + '</div>';
      });
      h += '<div><span>Météo</span>' + (meteoId ? '<code class="ok">' + esc(meteoId) + '</code>' : '<span class="ko">pas encore trouvée</span>') + '</div>';
      h += '</div>';
    }
    el.innerHTML = h;
  }

  /* ------------------------------------------------------------------
     Toucher / clics
     ------------------------------------------------------------------ */
  var elToast = $('toast'), tToast = null;
  function toast(t) { elToast.textContent = t; elToast.className = 'toast vu'; clearTimeout(tToast); tToast = setTimeout(function () { elToast.className = 'toast'; }, 2200); }

  function basculer(k) {
    var a = app[k]; if (!a || !a.id) { ouvrirSheet('appareil', k); return; }
    var e = etats[a.id];
    if (a.conf.type === 'lumiere') {
      e.state = e.state === 'on' ? 'off' : 'on'; // réaction immédiate à l'écran
      dessiner();
      service('light', e.state === 'on' ? 'turn_on' : 'turn_off', { entity_id: a.id }).catch(function () {});
    } else ouvrirSheet('appareil', k);
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    while (t && t !== document && !(t.getAttribute && (t.getAttribute('data-act') || t.getAttribute('data-vue')))) t = t.parentNode;
    if (!t || t === document) return;
    var act = t.getAttribute('data-act'), cle = t.getAttribute('data-cle');
    if (t.getAttribute('data-vue')) { changerVue(t.getAttribute('data-vue')); return; }
    switch (act) {
      case 'icone': ev.stopPropagation(); basculer(cle); break;
      case 'tuile': ouvrirSheet('appareil', cle); break;
      case 'marqueur': basculer(cle); break;
      case 'swap': villageGrand = !villageGrand; dessinerSlots(); break;
      case 'ambiance':
        var a = C.ambiances[parseInt(t.getAttribute('data-i'), 10)];
        if ((DOUBLE === 'partout' || (DOUBLE === 'volet' && bougeVolet(a))) && !confirme('amb' + a.nom, 'Touche encore « ' + a.nom + ' » pour lancer' + (bougeVolet(a) ? ' (le volet va bouger)' : ''))) break;
        t.className += ' go'; setTimeout(function () { t.className = t.className.replace(' go', ''); }, 300);
        lancerAmbiance(a); break;
      case 'auto':
        var ida = t.getAttribute('data-id'), noma = ((attr(etats[ida], 'friendly_name') || '') + ' ' + ida).toLowerCase();
        if ((DOUBLE === 'partout' || (DOUBLE === 'volet' && /volet|store|cover/.test(noma))) && !confirme('auto' + ida, 'Touche encore pour lancer')) break;
        lancerAuto(ida); break;
      case 'pomo-go': pomoDemarrer(); break;
      case 'pomo-pause': pomoPause(); break;
      case 'pomo-stop': pomoArreter(); break;
      case 'eau-plus': if (sheetOuverte && sheetOuverte.type === 'eau') fermerSheet(); ajouterEau(parseInt(t.getAttribute('data-ml'), 10)); break;
      case 'eau-autre': ouvrirSheet('eau'); setTimeout(function () { var c = $('eau-libre'); if (c) c.focus(); }, 60); break;
      case 'eau-libre': eauLibre(); break;
      case 'eau-moins': var le = eauListe(); le.pop(); ecrireLocal('maison_eau_ml_' + jour(), le); dessinerEau(); fermerSheet(); toast('Dernier ajout annulé'); break;
      case 'page-plus': ajouterPages(parseInt(t.getAttribute('data-n'), 10)); break;
      case 'page-autre': ouvrirSheet('lecture'); setTimeout(function () { var c = $('pages-libre'); if (c) c.focus(); }, 60); break;
      case 'page-libre': pagesLibre(); break;
      case 'page-moins': var lg = pagesListe(); lg.pop(); ecrireLocal('maison_pages_' + jour(), lg); dessinerLecture(); fermerSheet(); toast('Dernier ajout annulé'); break;
      case 'sport':
        if (t.getAttribute('data-v') === '1') { ecrireLocal('maison_sport_' + jour(), Date.now()); dessinerSport(); toast('Séance faite, trop fort·e ! 💪🎉'); fete($('sport')); bip(2); }
        else { ecrireLocal('maison_sport_' + jour(), false); dessinerSport(); }
        break;
      case 'revi':
        var ob = objectifs()[parseInt(t.getAttribute('data-i'), 10)], cj = lireLocal('maison_revi_' + jour()) || {};
        if (!ob) break; cj[ob.t] = t.getAttribute('data-v') === '1'; ecrireLocal('maison_revi_' + jour(), cj);
        dessinerRevisions();
        if (cj[ob.t]) { if (objectifs().every(function (o) { return cj[o.t]; })) { toast('Tous tes objectifs sont faits, bravo ! 🎉'); fete($('p-revi')); bip(2); } else { toast('Bien joué ✨'); fete($('revisions')); } }
        break;
      case 'revi-gerer': ouvrirSheet('objectifs'); break;
      case 'connexion': allerConnexion(); break;
      case 'sante-gerer': ouvrirSheet('prises'); break;
      case 'prise-onoff':
        var lo = prises(), no = t.getAttribute('data-nom'); lo.forEach(function (x) { if (x.nom === no) x.off = !x.off; }); ecrireLocal('maison_prises', lo); dessinerMedicaments(); rafraichirSheet(); break;
      case 'prise-suppr':
        var lp = prises(), np = t.getAttribute('data-nom'); ecrireLocal('maison_prises', lp.filter(function (x) { return x.nom !== np; })); dessinerMedicaments(); rafraichirSheet(); break;
      case 'prise-ajout':
        var nn = t.getAttribute('data-nom'), hh = t.getAttribute('data-h'), lp2 = prises();
        if (!nn) { nn = (($('prise-nom') || {}).value || '').trim(); hh = ($('prise-heure') || {}).value || ''; }
        if (!nn || !/^\d{1,2}:\d{2}$/.test(hh)) { toast('Indique un nom et une heure'); break; }
        if (lp2.some(function (x) { return x.nom === nn; })) { toast('Cette prise existe déjà'); break; }
        lp2.push({ nom: nn, heure: hh }); ecrireLocal('maison_prises', lp2); dessinerMedicaments(); rafraichirSheet(); toast('Prise ajoutée 💊'); break;
      case 'revi-ajout': ajouterObjectif(); break;
      case 'revi-suppr':
        var os = objectifs()[parseInt(t.getAttribute('data-i'), 10)], pp = lireLocal('maison_revi_perso') || [];
        if (os) { ecrireLocal('maison_revi_perso', pp.filter(function (x) { return x !== os.t; })); dessinerRevisions(); rafraichirSheet(); }
        break;
      case 'med':
        var pm = lireLocal(cleJour()) || {}, nm = t.getAttribute('data-nom');
        if (t.getAttribute('data-v') === '1') { pm[nm] = Date.now(); ecrireLocal(cleJour(), pm); dessinerMedicaments(); toast('C’est noté 👍'); fete($('medicaments')); }
        else { delete pm[nm]; ecrireLocal(cleJour(), pm); dessinerMedicaments(); }
        break;
      case 'fermer': fermerSheet(); break;
      case 'vagent': ouvrirSheet('agent', t.getAttribute('data-id')); break;
      case 'vprojet': ouvrirSheet('village', t.getAttribute('data-id')); break;
      case 'volet':
        if (DOUBLE !== 'jamais' && t.getAttribute('data-v') !== 'stop_cover' && !confirme('volet' + t.getAttribute('data-v'), 'Touche encore pour ' + (t.getAttribute('data-v') === 'open_cover' ? 'ouvrir' : 'fermer') + ' le volet')) break;
        service('cover', t.getAttribute('data-v'), { entity_id: app[sheetOuverte.cle].id }).catch(function () {}); break;
      case 'basculer': basculer(sheetOuverte.cle); break;
      case 'couleur':
        var c = COULEURS[parseInt(t.getAttribute('data-i'), 10)];
        service('light', 'turn_on', { entity_id: app[sheetOuverte.cle].id, rgb_color: c }).catch(function () {}); break;
      case 'jeton-ok':
        var v = $('champ-jeton').value.trim();
        if (v && v.indexOf('•') < 0) { try { localStorage.setItem(CLE_JETON, v); } catch (e) {} toast('Clé enregistrée'); }
        fermerSheet(); charger(); break;
      case 'jeton-effacer': try { localStorage.removeItem(CLE_JETON); } catch (e) {} toast('Clé effacée'); fermerSheet(); charger(); break;
    }
  });
  $('voile').addEventListener('click', fermerSheet);
  $('gear').addEventListener('click', function () { ouvrirSheet('reglages'); });

  // Curseurs : on envoie la valeur quand on relâche
  document.addEventListener('input', function (ev) {
    var t = ev.target, act = t.getAttribute('data-act');
    glisse = true;
    if (act === 'luminosite') $('val-lum').textContent = t.value;
    if (act === 'position') $('val-pos').textContent = t.value;
  });
  document.addEventListener('keydown', function (ev) { if (ev.target && ev.target.id === 'eau-libre' && ev.key === 'Enter') eauLibre(); if (ev.target && ev.target.id === 'pages-libre' && ev.key === 'Enter') pagesLibre(); if (ev.target && ev.target.id === 'revi-champ' && ev.key === 'Enter') ajouterObjectif(); });
  document.addEventListener('change', function (ev) {
    var t = ev.target, act = t.getAttribute('data-act');
    glisse = false;
    if (!sheetOuverte) return;
    var id = app[sheetOuverte.cle].id;
    if (act === 'luminosite') service('light', 'turn_on', { entity_id: id, brightness_pct: parseInt(t.value, 10) }).catch(function () {});
    if (act === 'position') service('cover', 'set_cover_position', { entity_id: id, position: parseInt(t.value, 10) }).catch(function () {});
  });

  // Téléphone : la page village prend toute la hauteur libre entre l'en-tête et la barre du bas
  function ajusterVillageTel() {
    var vp = document.querySelector('#vue-village .vpage'); if (!vp) return;
    if (window.innerWidth > 600) { vp.style.height = ''; return; }
    try { window.scrollTo(0, 0); } catch (e) {}
    var haut = $('vue-village').getBoundingClientRect().top + (window.scrollY || 0);
    vp.style.height = Math.max(320, window.innerHeight - haut - 92) + 'px';
  }
  window.addEventListener('resize', function () { if (vue === 'village') { ajusterVillageTel(); } });
  function changerVue(v) {
    vue = v;
    $('vue-maison').className = 'vue' + (v === 'maison' ? '' : ' cache');
    $('vue-village').className = 'vue' + (v === 'village' ? '' : ' cache');
    $('tab-maison').className = 'tab' + (v === 'maison' ? ' actif' : '');
    $('tab-village').className = 'tab' + (v === 'village' ? ' actif' : '');
    if (v === 'village') { ajusterVillageTel(); Village.dezoomer(); Village.placer($('vhost-grand'), false); } else Village.placer($('vhost-petit'), true);
    dessiner();
  }

  /* ------------------------------------------------------------------
     Démarrage
     ------------------------------------------------------------------ */
  $('gear').innerHTML = ic('gear', 26);
  $('tab-maison').innerHTML = ic('home', 22) + 'Maison';
  $('tab-village').innerHTML = ic('village', 22) + 'Mon village<span class="tl">\u00a0d’agents IA</span>';
  Village.env.soleil = function () { var e = etats['sun.sun']; return e ? e.state : null; };
  Village.env.ouvrir = function (type, id) { ouvrirSheet(type, id); };
  Village.env.agrandir = function () { changerVue('village'); };
  resoudre();
  dessinerAmbiances();
  dessinerPomodoro();
  dessiner();
  charger();
  setInterval(charger, Math.max(2, C.rafraichissement_secondes || 3) * 1000);
  setInterval(pomoTic, 1000);
  setInterval(dessinerEntete, 20000);
  setInterval(function () { if (vue === 'maison') dessinerMedicaments(); }, 60000);
})();
