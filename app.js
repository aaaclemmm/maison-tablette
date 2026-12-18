/* Tableau de bord Maison — version 20261218-210515 (construite automatiquement, ne pas modifier ici) */
(function () {
  if (window.__maisonLancee) return;      // déjà lancée (en ligne ou secours)
  window.__maisonLancee = true;
  var VERSION = "20261218-210515";
  if (!document.getElementById('vue-maison')) document.body.insertAdjacentHTML('afterbegin', "<header class=\"hdr\">\n  <div>\n    <div class=\"date\" id=\"date\"></div>\n    <div class=\"hello\" id=\"hello\">Bonjour</div>\n  </div>\n  <div class=\"hdr-right\">\n    <div class=\"calm\" id=\"calm\"></div>\n    <button class=\"gear\" id=\"gear\" aria-label=\"R\u00e9glages\"></button>\n  </div>\n</header>\n\n<main id=\"vue-maison\" class=\"vue\">\n  <section class=\"col-g\">\n    <div class=\"card big\" id=\"slot-grand\"></div>\n    <div class=\"tiles\" id=\"tiles\"></div>\n  </section>\n  <section class=\"col-d\">\n    <div class=\"card petit\" id=\"slot-petit\"></div>\n    <div class=\"card wx\" id=\"meteo\"></div>\n    <div class=\"card pomo\" id=\"pomodoro\"></div>\n    <div class=\"lbl\">Ambiances</div>\n    <div class=\"amb\" id=\"ambiances\"></div>\n    <div id=\"medicaments\"></div>\n  </section>\n</main>\n\n<main id=\"vue-autos\" class=\"vue cache\">\n  <div class=\"autos-wrap\" id=\"autos\"></div>\n</main>\n\n<nav class=\"tabbar\">\n  <button class=\"tab actif\" data-vue=\"maison\" id=\"tab-maison\"></button>\n  <button class=\"tab\" data-vue=\"autos\" id=\"tab-autos\"></button>\n</nav>\n\n<div class=\"voile cache\" id=\"voile\"></div>\n<div class=\"sheet cache\" id=\"sheet\"></div>\n<div class=\"toast\" id=\"toast\"></div>");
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
  var BASE = (C.adresse_home_assistant || '').replace(/\/+$/, '');
  var CLE_JETON = 'maison_jeton';
  var $ = function (id) { return document.getElementById(id); };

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
  function acces(forcer) {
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
    if (code === 'sans-jeton') bandeau('Connecte-toi une fois à Home Assistant dans ce navigateur (adresse :8123), puis reviens ici.');
    else if (code === 'refuse') bandeau('Home Assistant refuse la clé. Colle une nouvelle clé dans la roue ⚙.');
    else if (code === 'reseau') bandeau('Home Assistant ne répond pas. Vérifie que le Raspberry Pi est allumé.');
    else bandeau('Petit souci avec Home Assistant (erreur ' + (e.status || '?') + ').');
    dessiner();
  }

  var elBandeau = null;
  function bandeau(texte) {
    if (!texte) { if (elBandeau) { elBandeau.parentNode.removeChild(elBandeau); elBandeau = null; } return; }
    if (!elBandeau) { elBandeau = document.createElement('div'); elBandeau.className = 'bandeau'; document.body.appendChild(elBandeau); }
    elBandeau.textContent = texte;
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
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + cfg.latitude + '&longitude=' + cfg.longitude +
        '&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day&forecast_days=2&timezone=auto';
      return fetch(url).then(function (r) { if (!r.ok) throw 0; return r.json(); });
    }).then(function (d) {
      var cur = d.current || {}, h = d.hourly || {};
      meteoExt = { state: codeMeteo(cur.weather_code, cur.is_day), attributes: { temperature: cur.temperature_2m } };
      var liste = [];
      for (var i = 0; h.time && i < h.time.length; i++) {
        liste.push({ datetime: h.time[i], temperature: h.temperature_2m[i], precipitation_probability: h.precipitation_probability[i], condition: codeMeteo(h.weather_code[i], h.is_day[i]) });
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
  function dessinPlan(mini) {
    var W = 535, H = 480, s = '';
    s += '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">';
    s += '<rect x="160" y="14" width="215" height="50" rx="6" fill="#1f3a2c"/>';
    if (!mini) s += '<text x="267" y="44" text-anchor="middle" font-size="13" fill="#8e8e93">Terrasse</text>';
    s += '<rect x="10" y="70" width="515" height="400" rx="10" fill="#22262e" stroke="#3b4150" stroke-width="8"/>';
    s += '<line x1="170" y1="70" x2="365" y2="70" stroke="#5e9be0" stroke-width="8"/>';
    s += '<line x1="10" y1="390" x2="10" y2="455" stroke="#22262e" stroke-width="10"/>';
    s += '<path d="M10 390 A65 65 0 0 1 75 455" fill="none" stroke="#8e8e93" stroke-width="1.5" stroke-dasharray="4 4"/>';
    Object.keys(app).forEach(function (k) {
      var a = app[k], c = a.conf; if (c.x == null) return;
      var px = 10 + c.x * 5.15, py = 70 + c.y * 4;
      var on = actif(k), lum = c.type === 'lumiere';
      var fond = !a.id ? '#2c2c2e' : (on ? (c.type === 'volet' ? '#64d2ff' : (c.type === 'porte' ? '#ff9f0a' : '#ffcc33')) : '#2c2c2e');
      var coul = on ? '#3a2a00' : '#aeaeb2';
      s += '<g class="mk" data-act="marqueur" data-cle="' + k + '"' + (a.id ? '' : ' opacity=".35"') + '>';
      if (on && lum) s += '<circle cx="' + px + '" cy="' + py + '" r="44" fill="#ffcc33" opacity=".22"/>';
      s += '<circle cx="' + px + '" cy="' + py + '" r="26" fill="transparent"/>';
      s += '<circle cx="' + px + '" cy="' + py + '" r="22" fill="' + fond + '" stroke="#1c1c1e" stroke-width="2"/>';
      if (c.type === 'temperature' && etat(k) && !mini) {
        s += '<text x="' + px + '" y="' + (py + 5) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#f2f2f7">' + nombre(etat(k).state).split(',')[0] + '°</text>';
      } else {
        s += '<g transform="translate(' + (px - 12) + ',' + (py - 12) + ')"><path fill="' + coul + '" d="' + P[icone(c.type)] + '"/></g>';
      }
      s += '</g>';
    });
    return s + '</svg>';
  }

  function dessinVillage() {
    var soleil = etats['sun.sun'];
    var nuit = soleil ? soleil.state === 'below_horizon' : (new Date().getHours() < 8 || new Date().getHours() >= 18);
    var sky = nuit ? ['#0b1a3a', '#28406e'] : ['#8ecbff', '#dff1ff'];
    var h1 = nuit ? '#1f3b3a' : '#a6d48f', h2 = nuit ? '#173030' : '#86c06f';
    var mur = nuit ? '#c9b99a' : '#fffaf0', toit = nuit ? '#6b3b35' : '#d9675a', fen = nuit ? '#ffd66b' : '#8fb8de';
    var s = '<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMax slice">';
    s += '<defs><linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset="1" stop-color="' + sky[1] + '"/></linearGradient></defs>';
    s += '<rect width="400" height="220" fill="url(#ciel)"/>';
    if (nuit) {
      s += '<circle cx="330" cy="45" r="16" fill="#f4f1de"/><circle cx="338" cy="40" r="14" fill="#0b1a3a"/>';
      [[40, 30], [90, 55], [150, 22], [210, 48], [260, 18], [370, 70], [60, 80]].forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.4" fill="#fff" opacity=".8"/>'; });
    } else {
      s += '<circle cx="330" cy="48" r="20" fill="#ffd84d"/><g fill="#fff" opacity=".95"><ellipse cx="110" cy="50" rx="34" ry="12"/><ellipse cx="135" cy="42" rx="22" ry="12"/></g>';
    }
    s += '<path d="M0 150 Q100 110 200 140 T400 130 V220 H0z" fill="' + h1 + '"/>';
    [[60, 1], [130, .85], [250, 1.1], [320, .9]].forEach(function (m) {
      var x = m[0], k = m[1], bw = 46 * k, bh = 34 * k, y = 160 - bh;
      s += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + bh + '" fill="' + mur + '" rx="2"/>';
      s += '<polygon points="' + (x - 5) + ',' + y + ' ' + (x + bw / 2) + ',' + (y - 24 * k) + ' ' + (x + bw + 5) + ',' + y + '" fill="' + toit + '"/>';
      s += '<rect x="' + (x + 8 * k) + '" y="' + (y + 9 * k) + '" width="' + 10 * k + '" height="' + 10 * k + '" fill="' + fen + '" rx="1"/>';
      s += '<rect x="' + (x + bw - 18 * k) + '" y="' + (y + bh - 18 * k) + '" width="' + 10 * k + '" height="' + 18 * k + '" fill="' + toit + '" opacity=".8"/>';
    });
    s += '<rect x="188" y="100" width="40" height="60" fill="' + mur + '"/><polygon points="184,100 208,58 232,100" fill="' + toit + '"/>';
    s += '<rect x="203" y="40" width="10" height="20" fill="' + mur + '"/><polygon points="200,42 208,22 216,42" fill="' + toit + '"/><circle cx="208" cy="80" r="6" fill="' + fen + '"/>';
    [[30, 150], [115, 152], [300, 150], [380, 148]].forEach(function (p) {
      s += '<rect x="' + (p[0] - 2) + '" y="' + p[1] + '" width="4" height="14" fill="#6b4f3a"/><circle cx="' + p[0] + '" cy="' + (p[1] - 6) + '" r="13" fill="' + h2 + '"/><circle cx="' + (p[0] + 6) + '" cy="' + (p[1] - 2) + '" r="9" fill="' + h1 + '"/>';
    });
    s += '<path d="M0 175 Q120 150 220 172 T400 165 V220 H0z" fill="' + h2 + '"/>';
    s += '<path d="M190 220 Q205 190 215 172" stroke="' + mur + '" stroke-width="8" fill="none" opacity=".6"/>';
    // Les agents IA
    [[110, 186, '#64d2ff', 0], [170, 192, '#ff9f0a', 1], [245, 188, '#30d158', 2], [300, 194, '#bf5af2', 3], [355, 186, '#ff375f', 4]].forEach(function (b) {
      var x = b[0], y = b[1], c = b[2];
      s += '<g class="robot r' + b[3] + '"><rect x="' + (x - 7) + '" y="' + (y - 14) + '" width="14" height="12" rx="4" fill="' + c + '"/>';
      s += '<circle cx="' + (x - 3) + '" cy="' + (y - 8) + '" r="1.6" fill="#0b1a3a"/><circle cx="' + (x + 3) + '" cy="' + (y - 8) + '" r="1.6" fill="#0b1a3a"/>';
      s += '<line x1="' + x + '" y1="' + (y - 14) + '" x2="' + x + '" y2="' + (y - 19) + '" stroke="' + c + '" stroke-width="1.5"/><circle cx="' + x + '" cy="' + (y - 20) + '" r="1.8" fill="' + c + '"/>';
      s += '<rect x="' + (x - 5) + '" y="' + (y - 2) + '" width="10" height="7" rx="2" fill="' + c + '" opacity=".8"/></g>';
    });
    return s + '</svg>';
  }

  /* ------------------------------------------------------------------
     Affichage de la vue Maison
     ------------------------------------------------------------------ */
  function dessiner() {
    dessinerEntete();
    if (vue === 'maison') {
      dessinerSlots();
      dessinerTuiles();
      dessinerMeteo();
      dessinerMedicaments();
    } else {
      dessinerAutos();
    }
    if (sheetOuverte && !glisse) rafraichirSheet();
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
    var cal = $('calm');
    if (ouvertes.length) {
      cal.className = 'calm alerte';
      cal.innerHTML = '<span class="pt"></span><b>' + (ouvertes.length === 1 ? esc(ouvertes[0]) + ' ouverte' : ouvertes.length + ' ouvertures') + '</b>' + (t ? '<span class="d">' + nombre(t.state) + '° dedans</span>' : '');
    } else {
      cal.className = 'calm';
      cal.innerHTML = '<span class="pt"></span><b>Tout est calme</b>' + (detail ? '<span class="d">' + esc(detail) + '</span>' : '');
    }
  }
  function deux(n) { return (n < 10 ? '0' : '') + n; }

  function dessinerSlots() {
    var g = $('slot-grand'), p = $('slot-petit');
    var btn = '<button class="btn-swap" data-act="swap">' + ic('swap', 14) + (villageGrand ? 'Studio en grand' : 'Agrandir') + '</button>';
    if (!villageGrand) {
      g.className = 'card big';
      g.innerHTML = '<div class="lbl">Mon studio</div><div class="zone"><div class="plan">' + dessinPlan(false) + '</div></div>';
      p.className = 'card petit';
      p.innerHTML = '<div class="village">' + dessinVillage() + '</div><div class="vchip">Mon village d’agents IA</div>' + btn;
    } else {
      g.className = 'card big village-grand';
      g.innerHTML = '<div class="village">' + dessinVillage() + '</div><div class="vchip">Mon village d’agents IA</div>';
      p.className = 'card petit plan-mini';
      p.innerHTML = '<div class="lbl">Mon studio</div><div class="zone"><div class="plan">' + dessinPlan(true) + '</div></div>' + btn;
    }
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

  /* ---------- Météo ---------- */
  var METEO = {
    'sunny': ['☀️', 'Ensoleillé'], 'clear-night': ['🌙', 'Nuit claire'], 'partlycloudy': ['⛅', 'Éclaircies'],
    'cloudy': ['☁️', 'Nuageux'], 'rainy': ['🌧️', 'Pluie'], 'pouring': ['🌧️', 'Averses'], 'snowy': ['❄️', 'Neige'],
    'snowy-rainy': ['🌨️', 'Neige et pluie'], 'fog': ['🌫️', 'Brouillard'], 'windy': ['💨', 'Venteux'],
    'windy-variant': ['💨', 'Venteux'], 'lightning': ['⚡', 'Orage'], 'lightning-rainy': ['⛈️', 'Orage'], 'hail': ['🌨️', 'Grêle'], 'exceptional': ['⚠️', 'Exceptionnel']
  };
  function pluvieux(f) {
    var c = f.condition || '';
    return /rain|pouring|lightning|hail|snowy/.test(c) || (f.precipitation_probability != null ? f.precipitation_probability >= 50 : (f.precipitation || 0) >= 0.3);
  }
  function dessinerMeteo() {
    var el = $('meteo');
    var e = meteoId ? etats[meteoId] : meteoExt;
    if (e && (e.state === 'unavailable' || e.state === 'unknown')) e = meteoExt;
    if (!e) { el.innerHTML = '<div class="vide">Météo en cours de chargement…</div>'; if (meteoId && !meteoExtHeure) chargerMeteoExt(); return; }
    var m = METEO[e.state] || ['🌡️', e.state];
    var tmp = attr(e, 'temperature');
    var nuitMaintenant = e.state === 'clear-night';
    var resume = 'Pas de pluie prévue';
    var heures = '';
    if (previsions && previsions.length) {
      var maintenant = Date.now(), pluieH = null, n = 0;
      for (var i = 0; i < previsions.length && i < 14; i++) {
        var f = previsions[i], d = new Date(f.datetime);
        if (d.getTime() < maintenant - 3600000) continue;
        if (pluieH === null && pluvieux(f) && d.getTime() - maintenant < 12 * 3600000) pluieH = d.getHours();
        if (n < 6 && (n === 0 || i % 2 === 0)) {
          var mm = METEO[f.condition] || ['·', ''];
          var p = f.precipitation_probability != null ? (f.precipitation_probability >= 20 ? f.precipitation_probability + ' %' : '') :
                  ((f.precipitation || 0) >= 0.1 ? String(Math.round(f.precipitation * 10) / 10).replace('.', ',') + ' mm' : '');
          heures += '<div class="h">' + d.getHours() + 'h<i>' + mm[0] + '</i><b>' + Math.round(f.temperature) + '°</b><span class="p">' + (p || '&nbsp;') + '</span></div>';
          n++;
        }
      }
      if (pluvieux({ condition: e.state })) resume = '<span class="pluie">Il pleut</span>';
      else if (pluieH !== null) resume = '<span class="pluie">Pluie vers ' + pluieH + ' h</span>';
    } else if (pluvieux({ condition: e.state })) resume = '<span class="pluie">Il pleut</span>';
    el.innerHTML = '<div class="wxnow"><span class="e">' + m[0] + '</span><span class="t">' + (tmp != null ? Math.round(tmp) + '°' : '') + '</span>' +
      '<div class="s">Dehors<br>' + resume + '</div></div><div class="hours">' + (heures || '<span class="vide">' + esc(m[1]) + '</span>') + '</div>';
    void nuitMaintenant;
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
    var el = $('pomodoro');
    var R = 36, L = 2 * Math.PI * R;
    var reste, total, couleur = '#5e5ce6';
    if (pomo.actif) {
      reste = pomo.pause != null ? pomo.pause : Math.max(0, pomo.fin - Date.now());
      total = (pomo.phase === 'travail' ? PO.travail : PO.pause) * 60000;
      if (pomo.phase === 'pause') couleur = '#30d158';
    } else { reste = PO.travail * 60000; total = reste; }
    var frac = total ? reste / total : 0;
    var min = Math.floor(reste / 60000), sec = Math.floor((reste % 60000) / 1000);
    var anneau = '<div class="anneau"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="' + R + '" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="7"/>' +
      '<circle cx="42" cy="42" r="' + R + '" fill="none" stroke="' + couleur + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + L + '" stroke-dashoffset="' + (L * (1 - frac)) + '"/></svg>' +
      '<div class="tps">' + deux(min) + ':' + deux(sec) + '</div></div>';
    var titre, sous, btns;
    if (!pomo.actif) {
      titre = 'Prêt à te concentrer ?'; sous = PO.travail + ' min de travail, ' + PO.pause + ' min de pause, ' + PO.tours + ' fois';
      btns = '<button class="b b-violet" data-act="pomo-go">' + 'Démarrer</button>';
    } else {
      titre = (pomo.phase === 'travail' ? 'Concentration' : 'Pause') + ' · ' + pomo.tour + ' / ' + PO.tours;
      sous = pomo.pause != null ? 'En pause' : (pomo.phase === 'travail' ? 'Ambiance « ' + (PO.ambiance_au_debut || 'Travail') + ' » activée' : 'Lève-toi, bois un verre d’eau');
      btns = '<button class="b b-violet" data-act="pomo-pause">' + (pomo.pause != null ? 'Reprendre' : 'Pause') + '</button><button class="b b-gris" data-act="pomo-stop">Arrêter</button>';
    }
    el.innerHTML = anneau + '<div class="txt"><div class="lbl" style="margin:0">Pomodoro</div><div class="t1">' + titre + '</div><div class="t2">' + sous + '</div></div><div class="btns">' + btns + '</div>';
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

  /* ---------- Médicaments ---------- */
  function cleJour() { var d = new Date(); return 'maison_med_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function dessinerMedicaments() {
    var el = $('medicaments');
    var liste = C.medicaments || [];
    if (!liste.length) { el.innerHTML = ''; return; }
    if (lireLocal('maison_med_cache')) {
      // Rappel réduit : un petit bouton 💊 pour le réafficher
      var pr = lireLocal(cleJour()) || {}, mt = new Date(), mi = mt.getHours() * 60 + mt.getMinutes(), du = false;
      liste.forEach(function (m) { var q = m.heure.split(':'); if (!pr[m.nom] && mi >= parseInt(q[0], 10) * 60 + parseInt(q[1] || '0', 10)) du = true; });
      el.innerHTML = '<button class="med-mini' + (du ? ' du' : '') + '" data-act="med-montrer"><span>💊</span>Médicaments</button>';
      return;
    }
    var pris = lireLocal(cleJour()) || {};
    var maintenant = new Date(), minutes = maintenant.getHours() * 60 + maintenant.getMinutes();
    var prochain = null;
    for (var i = 0; i < liste.length; i++) { if (!pris[liste[i].nom]) { prochain = liste[i]; break; } }
    var x = '<button class="x" data-act="med-cacher" aria-label="Cacher">' + ic('close', 16) + '</button>';
    if (!prochain) {
      el.innerHTML = '<div class="card med fait"><span class="pil">' + ic('check', 20) + '</span><div class="txt"><div class="t1">Médicaments</div><div class="t2">Tout est pris aujourd’hui</div></div>' + x + '</div>';
      return;
    }
    var hm = prochain.heure.split(':'), mn = parseInt(hm[0], 10) * 60 + parseInt(hm[1] || '0', 10);
    var sous = minutes >= mn ? '<div class="t2 urgent">À prendre maintenant (' + esc(prochain.heure) + ')</div>' : '<div class="t2">Vers ' + esc(prochain.heure) + '</div>';
    el.innerHTML = '<div class="card med"><span class="pil">' + ic('pill', 20) + '</span><div class="txt"><div class="t1">' + esc(prochain.nom) + '</div>' + sous + '</div>' +
      '<button class="b b-rose" data-act="med-pris" data-nom="' + esc(prochain.nom) + '">J’ai pris</button>' + x + '</div>';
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
    var h = '<h2>Mes automatisations</h2>';
    h += autos.length ? '<div class="agrid">' + autos.map(carte).join('') + '</div>' : '<div class="vide-autos">Aucune automatisation pour l’instant.</div>';
    if (scripts.length) h += '<h2>Mes scripts</h2><div class="agrid">' + scripts.map(carte).join('') + '</div>';
    h += '<h2>Ambiances</h2><div class="agrid">' + (C.ambiances || []).map(function (a, i) {
      return '<button class="auto" data-act="ambiance" data-i="' + i + '"><span class="ic" style="background:' + a.couleur + '33;color:' + a.couleur + '">' + trait(a.icone, 24) + '</span><div><div class="n">' + esc(a.nom) + '</div><div class="s">Ambiance</div></div><span class="go">' + ic('play', 22) + '</span></button>';
    }).join('') + '</div>';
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
  function fermerSheet() { sheetOuverte = null; $('voile').className = 'voile cache'; $('sheet').className = 'sheet cache'; }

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
    } else if (s.type === 'reglages') {
      h += '<h3>Réglages</h3><div class="sous">' + (jeton() ? 'Reliée avec une clé' : (sessionHA() ? 'Reliée automatiquement par ta connexion Home Assistant' : 'Pas encore reliée')) + '</div>';
      h += '<label>Clé d’accès (facultatif)</label><input class="champ" id="champ-jeton" type="password" placeholder="Colle ta clé ici" value="' + (jeton() ? '••••••••••••' : '') + '">';
      h += '<div class="aide">Crée-la dans Home Assistant : ton profil (rond en bas à gauche) › onglet Sécurité › Jetons d’accès longue durée › Créer un jeton. Utile seulement si la connexion automatique ne marche pas. Elle reste uniquement sur cette tablette.</div>';
      h += '<div class="rang"><button class="b b-violet" data-act="jeton-ok">Enregistrer</button><button class="b b-gris" data-act="jeton-effacer">Effacer la clé</button></div>';
      if (lireLocal('maison_med_cache')) h += '<div class="rang"><button class="b b-gris" data-act="med-montrer">Réafficher le rappel de médicaments</button></div>';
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
        if (bougeVolet(a) && !confirme('amb' + a.nom, 'Touche encore « ' + a.nom + ' » pour lancer (le volet va bouger)')) break;
        t.className += ' go'; setTimeout(function () { t.className = t.className.replace(' go', ''); }, 300);
        lancerAmbiance(a); break;
      case 'auto':
        var ida = t.getAttribute('data-id'), noma = ((attr(etats[ida], 'friendly_name') || '') + ' ' + ida).toLowerCase();
        if (/volet|store|cover/.test(noma) && !confirme('auto' + ida, 'Touche encore pour lancer (le volet va bouger)')) break;
        lancerAuto(ida); break;
      case 'pomo-go': pomoDemarrer(); break;
      case 'pomo-pause': pomoPause(); break;
      case 'pomo-stop': pomoArreter(); break;
      case 'med-pris':
        var p = lireLocal(cleJour()) || {}; p[t.getAttribute('data-nom')] = Date.now(); ecrireLocal(cleJour(), p);
        toast('C’est noté 👍'); dessinerMedicaments(); break;
      case 'med-cacher': ecrireLocal('maison_med_cache', true); dessinerMedicaments();  break;
      case 'med-montrer': ecrireLocal('maison_med_cache', false); dessinerMedicaments(); rafraichirSheet(); break;
      case 'fermer': fermerSheet(); break;
      case 'volet':
        if (t.getAttribute('data-v') !== 'stop_cover' && !confirme('volet' + t.getAttribute('data-v'), 'Touche encore pour ' + (t.getAttribute('data-v') === 'open_cover' ? 'ouvrir' : 'fermer') + ' le volet')) break;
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
  document.addEventListener('change', function (ev) {
    var t = ev.target, act = t.getAttribute('data-act');
    glisse = false;
    if (!sheetOuverte) return;
    var id = app[sheetOuverte.cle].id;
    if (act === 'luminosite') service('light', 'turn_on', { entity_id: id, brightness_pct: parseInt(t.value, 10) }).catch(function () {});
    if (act === 'position') service('cover', 'set_cover_position', { entity_id: id, position: parseInt(t.value, 10) }).catch(function () {});
  });

  function changerVue(v) {
    vue = v;
    $('vue-maison').className = 'vue' + (v === 'maison' ? '' : ' cache');
    $('vue-autos').className = 'vue' + (v === 'autos' ? '' : ' cache');
    $('tab-maison').className = 'tab' + (v === 'maison' ? ' actif' : '');
    $('tab-autos').className = 'tab' + (v === 'autos' ? ' actif' : '');
    dessiner();
  }

  /* ------------------------------------------------------------------
     Démarrage
     ------------------------------------------------------------------ */
  $('gear').innerHTML = ic('gear', 26);
  $('tab-maison').innerHTML = ic('home', 22) + 'Maison';
  $('tab-autos').innerHTML = ic('list', 22) + 'Automatisations';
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
