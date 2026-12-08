/* DoseDupla — lógica do protótipo: estado, regras de negócio, telas do app e painéis de documentação. */
(function () {
  'use strict';

  const D = window.DD_DATA;
  const KEY = 'dosedupla.state.v1';
  const VKEY = 'dosedupla.validacao.v1';
  const UIKEY = 'dosedupla.ui.v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const SCREEN = Object.fromEntries(D.SCREENS.map(s => [s.id, s]));

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function read(k) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* armazenamento indisponível: segue em memória */ } }

  /* ================= Estado e persistência (RNF02) ================= */
  let S = read(KEY);
  if (S && S.v === 1) { // migra dados da v1 sem perder cadastros; o histórico começa hoje
    S.links.forEach(l => { l.perm = l.perm || 'consultar'; });
    S.meds.forEach(m => { m.since = m.since || D.ymd(new Date()); });
    S.rx = []; S.v = 2;
  }
  if (!S || S.v !== 2) S = D.seed();
  const save = () => write(KEY, S);
  const prefs = Object.assign({ view: 'proto', badge: true }, read(UIKEY) || {});
  const savePrefs = () => write(UIKEY, prefs);

  /* ================= Relógio (real ou simulado) ================= */
  let simMin = null;
  function now() { const d = new Date(); if (simMin != null) d.setHours(Math.floor(simMin / 60), simMin % 60, 0, 0); return d; }
  const nowMin = () => { const d = now(); return d.getHours() * 60 + d.getMinutes(); };
  const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const fmt = m => D.pad(Math.floor(m / 60)) + ':' + D.pad(m % 60);
  const today = () => D.ymd(now());
  function ago(min) { const h = Math.floor(min / 60), m = min % 60; return h ? (h + ' h' + (m ? ' ' + m + ' min' : '')) : m + ' min'; }
  function age(birth) { const b = new Date(birth + 'T12:00'), n = now(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a; }
  const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  const first = n => n.split(' ')[0];
  const br = ymd => ymd.split('-').reverse().join('/');
  function nextId(p) { S.seq = (S.seq || 100) + 1; return p + S.seq; }

  /* ================= Domínio ================= */
  const user = id => S.users.find(u => u.id === id);
  const me = () => user(S.sessionId);
  const medsOf = pid => S.meds.filter(m => m.patientId === pid);
  const patientsOf = cid => S.links.filter(l => l.caregiverId === cid).map(l => user(l.patientId)).filter(Boolean);
  const caregiversOf = pid => S.links.filter(l => l.patientId === pid).map(l => user(l.caregiverId)).filter(Boolean);
  const linkOf = (pid, cid) => S.links.find(l => l.patientId === pid && l.caregiverId === cid);
  // Paciente da tela: o próprio paciente logado ou o paciente aberto pelo cuidador (nav.p.pid).
  const target = () => { const u = me(); return !u ? null : u.role === 'paciente' ? u : user(nav.p.pid); };
  // RN06: altera o tratamento só o próprio paciente ou o cuidador com permissão de gerenciar.
  function canManage(pid) {
    const u = me();
    if (!u) return false;
    if (u.role === 'paciente') return u.id === pid;
    const l = linkOf(pid, u.id);
    return !!l && l.perm === 'gerenciar';
  }
  const canView = pid => { const u = me(); return !!u && (u.id === pid || !!linkOf(pid, u.id)); };
  const byText = log => log.by && log.by !== log.patientId && user(log.by) ? ' · por ' + esc(first(user(log.by).name)) : '';
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

  function catalogKey(name) {
    const n = norm(name);
    const hit = D.MEDS.find(c => n.startsWith(c.key) || (c.aliases || []).some(a => n === a || n.startsWith(a + ' ')));
    return hit ? hit.key : null;
  }
  const catalogName = k => (D.MEDS.find(c => c.key === k) || {}).name || k;

  // RN05: só alerta combinações presentes no catálogo.
  function findIx(ka, kb) {
    if (!ka || !kb || ka === kb) return null;
    return D.INTERACTIONS.find(x => (x.a === ka && x.b === kb) || (x.a === kb && x.b === ka)) || null;
  }
  const SEV = { grave: 0, moderada: 1, leve: 2 };
  const SEVL = { grave: 'Grave', moderada: 'Moderada', leve: 'Leve' };
  function interactionsOf(pid) {
    const ms = medsOf(pid), out = [];
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const ix = findIx(catalogKey(ms[i].name), catalogKey(ms[j].name));
      if (ix) out.push({ a: ms[i], b: ms[j], ix: ix });
    }
    return out.sort((x, y) => SEV[x.ix.sev] - SEV[y.ix.sev]);
  }

  // RF05 + RN03: doses do dia; sem confirmação e com horário ultrapassado = atrasada.
  function dosesOf(pid) {
    const date = today(), nm = nowMin(), nowIso = date + 'T' + fmt(nm);
    const list = [];
    medsOf(pid).forEach(m => m.times.forEach(t => {
      const log = S.logs.find(l => l.medId === m.id && l.date === date && l.time === t && l.takenAt <= nowIso);
      const tm = toMin(t);
      list.push({ med: m, time: t, min: tm, log: log, status: log ? 'taken' : (tm < nm ? 'late' : 'pending') });
    }));
    list.sort((a, b) => a.min - b.min || a.med.name.localeCompare(b.med.name));
    const nx = list.find(d => d.status === 'pending');
    if (nx) nx.next = true;
    return list;
  }
  function counts(list) {
    return {
      total: list.length,
      taken: list.filter(d => d.status === 'taken').length,
      late: list.filter(d => d.status === 'late').length,
      pending: list.filter(d => d.status === 'pending').length
    };
  }

  // RF10: doses dos últimos dias. Hoje entram só as que já passaram do horário.
  // shortcut: usa os horários atuais de cada medicamento também nos dias passados; guardar o histórico de horários se a agenda mudar com frequência.
  function historyOf(pid, days) {
    const nm = nowMin(), nowIso = today() + 'T' + fmt(nm), out = [];
    for (let i = 0; i < days; i++) {
      const d = now(); d.setDate(d.getDate() - i);
      const date = D.ymd(d), items = [];
      medsOf(pid).forEach(m => {
        if (m.since && m.since > date) return;
        m.times.forEach(t => {
          if (i === 0 && toMin(t) >= nm) return;
          const log = S.logs.find(l => l.medId === m.id && l.date === date && l.time === t && l.takenAt <= nowIso);
          items.push({ med: m, time: t, min: toMin(t), log: log });
        });
      });
      items.sort((a, b) => a.min - b.min || a.med.name.localeCompare(b.med.name));
      if (items.length) out.push({ i: i, d: d, items: items, taken: items.filter(x => x.log).length });
    }
    return out;
  }

  // RF11 + RN07: receita com validade ultrapassada é vencida.
  const rxOf = pid => S.rx.filter(r => r.patientId === pid).sort((a, b) => a.validUntil.localeCompare(b.validUntil));
  function rxStatus(r) {
    const days = Math.round((new Date(r.validUntil + 'T12:00') - new Date(today() + 'T12:00')) / 864e5);
    if (days < 0) return { cls: 'late', label: 'Vencida em ' + br(r.validUntil), expired: true };
    if (days <= 15) return { cls: 'moderada', label: days === 0 ? 'Vence hoje' : 'Vence em ' + days + ' dia' + (days > 1 ? 's' : '') };
    return { cls: 'ok', label: 'Válida até ' + br(r.validUntil) };
  }

  /* ================= Navegação ================= */
  let nav = { id: S.sessionId ? (me().role === 'paciente' ? 'T03' : 'T09') : 'T01', p: {} };
  let stack = [];
  const ui = { form: null, errs: {}, filter: 'all' };
  const homeId = () => { const u = me(); return !u ? 'T01' : u.role === 'paciente' ? 'T03' : 'T09'; };

  function go(id, p, opts) {
    opts = opts || {};
    if (opts.root) stack = []; else if (!opts.replace) stack.push(nav);
    nav = { id: id, p: p || {} };
    ui.form = null; ui.errs = {}; ui.filter = 'all';
    render();
    $('#app').scrollTop = 0;
  }
  function back() { nav = stack.pop() || { id: homeId(), p: {} }; ui.form = null; ui.errs = {}; render(); }

  /* ================= Ícones ================= */
  const I = {
    today: '<path d="M4 7h16M7 3v4m10-4v4M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 9 2 2 4-4"/>',
    pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7"/>',
    alert: '<path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6M9 17h4"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2"/>'
  };
  const icon = n => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + '</svg>';

  /* ================= Componentes ================= */
  function head(title, opts) {
    opts = opts || {};
    return '<div class="scr-head">' + (opts.back ? '<button class="back" data-act="back" aria-label="Voltar">←</button>' : '') +
      '<h1>' + esc(title) + '</h1>' + (opts.right || '') + '</div>';
  }
  function field(id, label, input, err, hint) {
    return '<div class="field' + (err ? ' invalid' : '') + '"><label for="' + id + '">' + label + '</label>' + input +
      (err ? '<span class="err" id="' + id + '-err">' + esc(err) + '</span>' : (hint ? '<span class="small muted">' + hint + '</span>' : '')) + '</div>';
  }
  function input(id, f, val, attrs) {
    return '<input id="' + id + '" data-f="' + f + '" value="' + esc(val) + '" ' + (attrs || '') + (ui.errs[f] ? ' aria-invalid="true" aria-describedby="' + id + '-err"' : '') + '>';
  }

  function doseRow(d, readonly) {
    const nm = nowMin();
    const cls = 'dose' + (d.status === 'late' ? ' late' : '') + (d.status === 'taken' ? ' taken' : '') + (d.next && !readonly ? ' next' : '');
    let state, action = '<span></span>';
    const data = ' data-med="' + d.med.id + '" data-time="' + d.time + '"';
    if (d.status === 'taken') {
      state = '<span class="state ok">Tomada às ' + d.log.takenAt.slice(11, 16) + byText(d.log) + '</span>';
      action = '<span class="check" aria-label="Tomada">✓</span>';
    } else if (d.status === 'late') {
      state = '<span class="state late">Atrasada há ' + ago(nm - d.min) + '</span>';
      if (!readonly) action = '<button class="take late" data-act="take"' + data + '>Tomar</button>';
    } else {
      state = '<span class="state">' + (d.next ? 'Próxima dose · em ' + ago(d.min - nm) : 'Pendente') + '</span>';
      if (!readonly) action = '<button class="take" data-act="take"' + data + '>Tomar</button>';
    }
    return '<div class="' + cls + '"><span class="t">' + d.time + '</span><div><span class="nm">' + esc(d.med.name) + '</span>' +
      '<span class="meta">' + esc(d.med.dose) + ' · ' + esc(d.med.form) + '</span><br>' + state + '</div>' + action + '</div>';
  }
  function doseGroups(list, readonly) {
    const P = [['Madrugada', 0, 300], ['Manhã', 300, 720], ['Tarde', 720, 1080], ['Noite', 1080, 1440]];
    return P.map(p => {
      const g = list.filter(d => d.min >= p[1] && d.min < p[2]);
      return g.length ? '<div class="period">' + p[0] + '</div>' + g.map(d => doseRow(d, readonly)).join('') : '';
    }).join('');
  }
  function ring(c) {
    const C = 2 * Math.PI * 40, off = c.total ? C * (1 - c.taken / c.total) : C;
    return '<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="' + c.taken + ' de ' + c.total + ' doses tomadas">' +
      '<circle class="track" cx="50" cy="50" r="40"/><circle class="val" cx="50" cy="50" r="40" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
      '<text x="50" y="58" text-anchor="middle">' + c.taken + '/' + c.total + '</text></svg>';
  }
  function ixCard(a, b, ix) {
    return '<article class="ix ' + ix.sev + '"><div class="chips"><span class="pill ' + ix.sev + '">' + SEVL[ix.sev] + '</span></div>' +
      '<div class="ix-pair">' + esc(a) + ' + ' + esc(b) + '</div><p>' + esc(ix.desc) + '</p><p class="muted"><strong>Recomendação:</strong> ' + esc(ix.rec) + '</p></article>';
  }
  const DISCLAIMER = '<p class="disclaimer">As informações vêm de um catálogo limitado de combinações conhecidas e não substituem a avaliação do médico ou do farmacêutico. Não interrompa nenhum tratamento por conta própria.</p>';

  /* ================= Telas ================= */
  const V = {};

  V.T01 = function () {
    const list = S.users.map(u => '<button class="profile" data-act="login" data-id="' + u.id + '">' +
      '<span class="avatar' + (u.role === 'cuidador' ? ' care' : '') + '">' + esc(initials(u.name)) + '</span>' +
      '<span class="grow"><strong>' + esc(u.name) + '</strong><span class="role-tag">' + (u.role === 'paciente' ? (u.assisted ? 'Paciente assistido' : 'Paciente') : 'Cuidador') + '</span></span><span aria-hidden="true">›</span></button>').join('');
    return '<div class="scr"><div class="hero"><span class="brand-mark" aria-hidden="true"><i></i><i></i></span>' +
      '<h1>Cada dose no horário, com quem cuida junto.</h1><p>Organize seus medicamentos, confirme cada dose e deixe seu cuidador acompanhar o tratamento.</p></div>' +
      '<div class="eyebrow">Perfis salvos neste aparelho</div><div class="list">' + (list || '<p class="muted">Nenhum perfil ainda.</p>') + '</div>' +
      '<button class="btn block" data-act="go" data-to="T02">Criar perfil</button>' +
      '<p class="small muted">Seus dados ficam guardados somente neste aparelho e continuam disponíveis depois que você fecha o aplicativo.</p></div>';
  };

  V.T02 = function () {
    const f = ui.form || (ui.form = { role: 'paciente', name: '', birth: '', phone: '' });
    const e = ui.errs;
    return '<div class="scr">' + head('Criar perfil', { back: true }) +
      '<div class="field"><span class="lbl" id="role-lbl">Como você vai usar o DoseDupla?</span><div class="seg" role="group" aria-labelledby="role-lbl">' +
      '<button data-act="role" data-v="paciente" aria-pressed="' + (f.role === 'paciente') + '">Sou paciente</button>' +
      '<button data-act="role" data-v="cuidador" aria-pressed="' + (f.role === 'cuidador') + '">Sou cuidador</button></div>' +
      '<span class="small muted">' + (f.role === 'paciente' ? 'Você cadastra seus medicamentos e confirma as doses.' : 'Você acompanha as doses de pacientes que compartilharem um código com você.') + '</span></div>' +
      field('f-name', 'Nome completo', input('f-name', 'name', f.name, 'autocomplete="name" placeholder="Ex.: Maria Oliveira"'), e.name) +
      field('f-birth', 'Data de nascimento', input('f-birth', 'birth', f.birth, 'type="date" max="' + today() + '"'), e.birth) +
      field('f-phone', 'Telefone <span class="muted">(opcional)</span>', input('f-phone', 'phone', f.phone, 'type="tel" inputmode="tel" placeholder="(49) 99999-9999"'), e.phone) +
      '<button class="btn block" data-act="register">Criar perfil</button></div>';
  };

  V.T03 = function () {
    const u = me(), list = dosesOf(u.id), c = counts(list), ix = interactionsOf(u.id);
    const date = now().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    let body = '';
    if (!list.length) {
      body = '<div class="empty"><strong>Nenhum medicamento cadastrado</strong><span>Cadastre seus medicamentos e horários para montar a agenda do dia.</span>' +
        '<button class="btn" data-act="go" data-to="T05">Adicionar medicamento</button></div>';
    } else {
      body = '<div class="panel-app summary">' + ring(c) + '<div><h2>' + (c.taken === c.total ? 'Tudo certo por hoje' : c.taken + ' de ' + c.total + ' doses tomadas') + '</h2>' +
        '<div class="stat-row">' + (c.late ? '<span class="pill late">' + c.late + ' atrasada' + (c.late > 1 ? 's' : '') + '</span>' : '<span class="pill ok">Sem atrasos</span>') +
        '<span class="pill">' + c.pending + ' pendente' + (c.pending !== 1 ? 's' : '') + '</span></div></div></div>' +
        (c.late ? '<div class="banner late">' + icon('alert') + '<div class="grow"><strong>' + c.late + (c.late > 1 ? ' doses passaram' : ' dose passou') + ' do horário</strong>Se já tomou, toque em Tomar para registrar.</div></div>' : '') +
        (ix.length ? '<button class="banner warn" data-act="go" data-to="T06">' + icon('pill') + '<span class="grow"><strong>' + ix.length + (ix.length > 1 ? ' interações' : ' interação') + ' para revisar</strong>Combinações do catálogo entre seus medicamentos.</span><span aria-hidden="true">›</span></button>' : '') +
        doseGroups(list, false);
    }
    return '<div class="scr"><div class="scr-head"><div style="flex:1"><div class="eyebrow">' + esc(date) + '</div><h1>Olá, ' + esc(first(u.name)) + '</h1></div>' +
      '<span class="avatar">' + esc(initials(u.name)) + '</span></div>' + body + '</div>';
  };

  // Linha "Paciente: Maria" nas telas que o cuidador abre em nome do paciente.
  const forWhom = p => me().role === 'cuidador' ? '<p class="small muted" style="margin:-.6em 0 0">Paciente: <strong>' + esc(p.name) + '</strong></p>' : '';

  V.T04 = function () {
    const p = target(), care = me().role === 'cuidador';
    const ms = medsOf(p.id).slice().sort((a, b) => a.name.localeCompare(b.name));
    const items = ms.map(m => '<button class="med" data-act="edit" data-id="' + m.id + '" data-search="' + esc(norm(m.name)) + '">' +
      '<span class="med-ico">' + icon('pill') + '</span><span class="grow"><strong>' + esc(m.name) + '</strong>' +
      '<span class="small muted">' + esc(m.dose) + ' · ' + esc(m.form) + '</span><span class="times">' + m.times.map(t => '<span>' + t + '</span>').join('') + '</span></span><span aria-hidden="true">›</span></button>').join('');
    return '<div class="scr">' + head('Medicamentos', { back: care, right: '<span class="pill">' + ms.length + '</span>' }) + forWhom(p) +
      (ms.length ? '<input class="search" id="med-search" type="search" placeholder="Buscar medicamento" aria-label="Buscar medicamento"><div class="list" id="med-list">' + items + '</div><p class="small muted" id="med-none" hidden>Nenhum medicamento com esse nome.</p>'
        : '<div class="empty"><strong>' + (care ? 'Lista vazia' : 'Sua lista está vazia') + '</strong><span>Toque em + para cadastrar o primeiro medicamento.</span></div>') +
      '<button class="fab" data-act="goP" data-to="T05" data-pid="' + p.id + '" aria-label="Adicionar medicamento">+</button></div>';
  };

  V.T05 = function () {
    const p = target();
    const editing = nav.p.id ? S.meds.find(m => m.id === nav.p.id && m.patientId === p.id) : null;
    const f = ui.form || (ui.form = editing ? { name: editing.name, dose: editing.dose, form: editing.form, times: editing.times.slice(), notes: editing.notes, newTime: '' }
      : { name: '', dose: '', form: 'Comprimido', times: [], notes: '', newTime: '08:00' });
    const e = ui.errs;
    const forms = ['Comprimido', 'Cápsula', 'Gotas', 'Xarope', 'Injeção', 'Pomada', 'Inalação'];
    return '<div class="scr">' + head(editing ? 'Editar medicamento' : 'Novo medicamento', { back: true }) + forWhom(p) +
      field('f-mname', 'Nome do medicamento', input('f-mname', 'name', f.name, 'list="dd-catalog" autocomplete="off" placeholder="Ex.: Losartana"'), e.name, 'Sugestões vêm do catálogo do aplicativo.') +
      '<datalist id="dd-catalog">' + D.MEDS.map(c => '<option value="' + esc(c.name) + '">').join('') + '</datalist>' +
      '<div class="row2">' + field('f-dose', 'Dosagem', input('f-dose', 'dose', f.dose, 'placeholder="Ex.: 50 mg"'), e.dose) +
      field('f-form', 'Forma', '<select id="f-form" data-f="form">' + forms.map(x => '<option' + (x === f.form ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>') + '</div>' +
      '<div class="field' + (e.times ? ' invalid' : '') + '"><span class="lbl">Horários</span>' +
      '<div class="times" aria-live="polite">' + (f.times.length ? f.times.map(t => '<span class="time-chip">' + t + '<button data-act="rmTime" data-v="' + t + '" aria-label="Remover horário ' + t + '">✕</button></span>').join('') : '<span class="small muted">Nenhum horário adicionado.</span>') + '</div>' +
      '<div class="add-time"><input id="f-newtime" type="time" data-f="newTime" value="' + esc(f.newTime) + '" aria-label="Novo horário"><button class="btn sm secondary" data-act="addTime">Adicionar</button></div>' +
      '<select id="f-freq" data-change="freq" aria-label="Preencher horários por frequência"><option value="">Preencher por frequência, a partir do horário acima…</option><option value="1">1 vez ao dia</option><option value="2">De 12 em 12 horas</option><option value="3">De 8 em 8 horas</option><option value="4">De 6 em 6 horas</option></select>' +
      (e.times ? '<span class="err">' + esc(e.times) + '</span>' : '') + '</div>' +
      field('f-notes', 'Observações <span class="muted">(opcional)</span>', '<textarea id="f-notes" data-f="notes" placeholder="Ex.: tomar após o almoço">' + esc(f.notes) + '</textarea>') +
      '<button class="btn block" data-act="saveMed">' + (editing ? 'Salvar alterações' : 'Salvar medicamento') + '</button>' +
      (editing ? '<button class="btn block danger" data-act="askDelete">Excluir medicamento</button>' : '') + '</div>';
  };

  V.T06 = function () {
    const u = me(), ms = medsOf(u.id), ix = interactionsOf(u.id);
    const f = ui.form || (ui.form = { ca: '', cb: '', result: null });
    const unknown = ms.filter(m => !catalogKey(m.name));
    const opts = sel => '<option value="">Selecione</option>' + D.MEDS.map(c => '<option value="' + c.key + '"' + (c.key === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
    let result = '';
    if (f.result === 'same') result = '<p class="err">Escolha dois medicamentos diferentes.</p>';
    else if (f.result === 'none') result = '<div class="banner info"><div class="grow"><strong>Nenhuma interação no catálogo</strong>Isso não garante que a combinação seja segura. Confirme com um profissional.</div></div>';
    else if (f.result) result = ixCard(catalogName(f.ca), catalogName(f.cb), f.result);
    return '<div class="scr">' + head('Interações') +
      '<p class="muted" style="margin:0">' + (ix.length ? 'Encontramos ' + ix.length + (ix.length > 1 ? ' combinações' : ' combinação') + ' entre os seus ' + ms.length + ' medicamentos.' : 'Verificamos os seus ' + ms.length + ' medicamentos.') + '</p>' +
      (ix.length ? '<div class="list">' + ix.map(x => ixCard(x.a.name, x.b.name, x.ix)).join('') + '</div>'
        : '<div class="banner info"><div class="grow"><strong>Nenhuma combinação do catálogo encontrada</strong>Seus medicamentos não formam pares conhecidos pelo aplicativo.</div></div>') +
      (unknown.length ? '<p class="small muted" style="margin:0">Fora do catálogo, sem verificação: ' + unknown.map(m => esc(m.name)).join(', ') + '.</p>' : '') +
      '<div class="panel-app" style="display:flex;flex-direction:column;gap:.7em"><h2 style="font-size:1.1em">Consultar uma combinação</h2>' +
      field('f-ca', 'Primeiro medicamento', '<select id="f-ca" data-f="ca">' + opts(f.ca) + '</select>') +
      field('f-cb', 'Segundo medicamento', '<select id="f-cb" data-f="cb">' + opts(f.cb) + '</select>') +
      '<button class="btn secondary" data-act="checkIx">Verificar combinação</button>' + result + '</div>' + DISCLAIMER + '</div>';
  };

  V.T07 = function () {
    const u = me(), cs = caregiversOf(u.id);
    return '<div class="scr">' + head('Cuidadores') +
      '<div class="code-card"><div class="small">Seu código de vínculo</div><div class="code" id="my-code">' + esc(u.code) + '</div>' +
      '<button class="btn sm" data-act="copyCode">Copiar código</button></div>' +
      '<p class="small muted" style="margin:0">Passe este código para quem acompanha seu tratamento. A pessoa digita o código no DoseDupla, no perfil de cuidador, e passa a acompanhar suas doses.</p>' +
      '<div class="eyebrow">Vinculados a você (' + cs.length + ')</div>' +
      (cs.length ? '<div class="list">' + cs.map(c => {
        const perm = linkOf(u.id, c.id).perm, pb = (v, l) => '<button data-act="perm" data-id="' + c.id + '" data-v="' + v + '" aria-pressed="' + (perm === v) + '">' + l + '</button>';
        return '<div class="profile care-row"><span class="avatar care">' + esc(initials(c.name)) + '</span><span class="grow"><strong>' + esc(c.name) + '</strong><span class="role-tag">Cuidador</span></span>' +
          '<button class="btn sm secondary" data-act="askUnlink" data-id="' + c.id + '">Remover</button>' +
          '<div class="perm"><span class="small muted" id="perm-' + c.id + '">Permissão</span><div class="seg" role="group" aria-labelledby="perm-' + c.id + '">' + pb('consultar', 'Consultar') + pb('gerenciar', 'Gerenciar') + '</div>' +
          '<span class="small muted">' + (perm === 'gerenciar' ? 'Pode alterar medicamentos e receitas e registrar doses por você.' : 'Vê doses, histórico e receitas, sem alterar nada.') + '</span></div></div>';
      }).join('') + '</div>'
        : '<div class="empty"><strong>Nenhum cuidador vinculado</strong><span>Quando alguém usar seu código, o nome aparece aqui.</span></div>') + '</div>';
  };

  V.T08 = function () {
    const u = me();
    const scale = [[1, 'Padrão'], [1.15, 'Grande'], [1.3, 'Extra']];
    return '<div class="scr">' + head('Perfil') +
      '<div class="profile"><span class="avatar' + (u.role === 'cuidador' ? ' care' : '') + '">' + esc(initials(u.name)) + '</span><span class="grow"><strong>' + esc(u.name) + '</strong><span class="role-tag">' + (u.role === 'paciente' ? 'Paciente' : 'Cuidador') + ' · ' + age(u.birth) + ' anos</span></span></div>' +
      '<div class="menu"><div class="menu-item"><span>Data de nascimento</span><strong>' + u.birth.split('-').reverse().join('/') + '</strong></div>' +
      '<div class="menu-item"><span>Telefone</span><strong>' + (u.phone ? esc(u.phone) : '<span class="muted">Não informado</span>') + '</strong></div>' +
      (u.role === 'paciente' ? '<div class="menu-item"><span>Código de vínculo</span><strong class="mono">' + esc(u.code) + '</strong></div>' : '') + '</div>' +
      '<div class="field"><span class="lbl" id="fs-lbl">Tamanho do texto</span><div class="seg" role="group" aria-labelledby="fs-lbl">' +
      scale.map(s => '<button data-act="font" data-v="' + s[0] + '" aria-pressed="' + (S.fontScale === s[0]) + '">' + s[1] + '</button>').join('') + '</div></div>' +
      (u.role === 'paciente' ? patientMenu(u) : '') +
      '<p class="disclaimer">Privacidade: os dados ficam somente neste aparelho. Cuidadores veem doses, histórico e receitas apenas dos pacientes que compartilharam o código, e só alteram o tratamento com permissão de gerenciar.</p>' +
      '<button class="btn block secondary" data-act="logout">Trocar de perfil</button></div>';
  };

  // Atalhos para histórico e receitas (substituem o antigo "Em breve").
  function patientMenu(p) {
    const h = historyOf(p.id, 7), tot = h.reduce((s, d) => s + d.items.length, 0), tk = h.reduce((s, d) => s + d.taken, 0);
    const rs = rxOf(p.id), exp = rs.filter(r => rxStatus(r).expired).length;
    const item = (to, ic, label, info) => '<button class="menu-item" data-act="goP" data-to="' + to + '" data-pid="' + p.id + '"><span class="mi-ico">' + icon(ic) + '</span><span class="grow">' + label + '</span><span class="small muted">' + info + '</span><span aria-hidden="true">›</span></button>';
    return '<div class="menu">' + item('T12', 'history', 'Histórico de doses', tot ? Math.round(100 * tk / tot) + '% em 7 dias' : 'Sem doses') +
      item('T13', 'doc', 'Receitas médicas', rs.length + (exp ? ' · ' + exp + ' vencida' + (exp > 1 ? 's' : '') : '')) + '</div>';
  }

  V.T09 = function () {
    const u = me(), ps = patientsOf(u.id);
    const data = ps.map(p => ({ p: p, list: dosesOf(p.id) })).map(x => Object.assign(x, { c: counts(x.list) }));
    const lateTotal = data.reduce((s, x) => s + x.c.late, 0);
    const cards = data.sort((a, b) => b.c.late - a.c.late).map(x => {
      const nx = x.list.find(d => d.next);
      return '<button class="patient' + (x.c.late ? ' alert' : '') + '" data-act="patient" data-id="' + x.p.id + '">' +
        '<span class="patient-top"><span class="avatar">' + esc(initials(x.p.name)) + '</span><span style="flex:1;min-width:0"><strong>' + esc(x.p.name) + '</strong><br><span class="small muted">' + age(x.p.birth) + ' anos · ' + medsOf(x.p.id).length + ' medicamentos</span></span><span aria-hidden="true">›</span></span>' +
        '<span class="bar" role="img" aria-label="' + x.c.taken + ' de ' + x.c.total + ' doses tomadas"><i style="width:' + (x.c.total ? Math.round(100 * x.c.taken / x.c.total) : 0) + '%"></i></span>' +
        '<span class="stat-row" style="margin:0">' + (x.c.late ? '<span class="pill late">' + x.c.late + ' atrasada' + (x.c.late > 1 ? 's' : '') + '</span>' : '<span class="pill ok">Sem atrasos</span>') +
        '<span class="pill">' + x.c.taken + '/' + x.c.total + ' tomadas</span>' + (nx ? '<span class="pill">Próxima ' + nx.time + '</span>' : '') +
        '<span class="pill leve">' + (linkOf(x.p.id, u.id).perm === 'gerenciar' ? 'Gerencia' : 'Só consulta') + '</span>' + (x.p.assisted ? '<span class="pill">Assistido</span>' : '') + '</span></button>';
    }).join('');
    return '<div class="scr"><div class="scr-head"><div style="flex:1"><div class="eyebrow">Painel do cuidador</div><h1>Olá, ' + esc(first(u.name)) + '</h1></div><span class="avatar care">' + esc(initials(u.name)) + '</span></div>' +
      (lateTotal ? '<div class="banner late">' + icon('alert') + '<div class="grow"><strong>' + lateTotal + (lateTotal > 1 ? ' doses atrasadas' : ' dose atrasada') + ' agora</strong>Toque no paciente para ver quais.</div></div>' : (ps.length ? '<div class="banner info"><div class="grow"><strong>Nenhuma dose atrasada</strong>Todos os pacientes estão em dia até agora.</div></div>' : '')) +
      '<div class="eyebrow">Pacientes que você acompanha (' + ps.length + ')</div>' +
      (ps.length ? '<div class="list">' + cards + '</div>' : '<div class="empty"><strong>Nenhum paciente vinculado</strong><span>Peça ao paciente o código de vínculo que aparece no app dele.</span></div>') +
      '<button class="btn block secondary" data-act="go" data-to="T10">' + icon('link').replace('<svg', '<svg width="18" height="18"') + 'Vincular paciente</button>' +
      '<button class="btn block secondary" data-act="go" data-to="T15">' + icon('user').replace('<svg', '<svg width="18" height="18"') + 'Cadastrar paciente assistido</button></div>';
  };

  V.T10 = function () {
    const f = ui.form || (ui.form = { code: '' });
    return '<div class="scr">' + head('Vincular paciente', { back: stack.length > 0 }) +
      '<p class="muted" style="margin:0">Digite o código que aparece na tela <strong>Cuidadores</strong> do aplicativo do paciente.</p>' +
      field('f-code', 'Código de vínculo', input('f-code', 'code', f.code, 'placeholder="DD-XXXXX" autocomplete="off" autocapitalize="characters" maxlength="8" style="font-family:var(--f-mono);font-size:1.3em;letter-spacing:.08em;text-transform:uppercase"'), ui.errs.code, 'Exemplo de demonstração: DD-7KQ4M ou DD-3HX9P.') +
      '<button class="btn block" data-act="link">Vincular</button>' +
      '<p class="disclaimer">Ao vincular, você passa a consultar as doses, o histórico e as receitas desse paciente. Para alterar o tratamento ou registrar doses, o paciente precisa liberar a permissão de gerenciar. Ele pode remover o vínculo a qualquer momento.</p></div>';
  };

  V.T11 = function () {
    const p = user(nav.p.id);
    if (!p) return V.T09();
    const list = dosesOf(p.id), c = counts(list), ix = interactionsOf(p.id);
    const link = linkOf(p.id, S.sessionId), manage = canManage(p.id);
    const q = (to, ic, l) => '<button class="btn sm secondary" data-act="goP" data-to="' + to + '" data-pid="' + p.id + '">' + icon(ic).replace('<svg', '<svg width="16" height="16"') + l + '</button>';
    const filt ={ all: list, late: list.filter(d => d.status === 'late'), pending: list.filter(d => d.status === 'pending'), taken: list.filter(d => d.status === 'taken') }[ui.filter];
    const fb = (k, l, n) => '<button data-act="filter" data-v="' + k + '" aria-pressed="' + (ui.filter === k) + '">' + l + ' ' + n + '</button>';
    return '<div class="scr">' + head(p.name, { back: true }) +
      '<p class="small muted" style="margin:-.6em 0 0">' + age(p.birth) + ' anos · vinculado desde ' + (link ? br(link.since) : '—') + ' · ' + (manage ? 'você gerencia' : 'somente consulta') + '</p>' +
      '<div class="quick">' + (manage ? q('T04', 'pill', 'Remédios') : '') + q('T12', 'history', 'Histórico') + q('T13', 'doc', 'Receitas') + '</div>' +
      (manage ? '' : '<div class="banner info"><div class="grow"><strong>Acesso para consulta</strong>Para registrar doses ou alterar o tratamento, peça ao paciente a permissão de gerenciar.</div></div>') +
      '<div class="panel-app summary">' + ring(c) + '<div><h2>' + c.taken + ' de ' + c.total + ' doses tomadas hoje</h2><div class="stat-row">' +
      (c.late ? '<span class="pill late">' + c.late + ' atrasada' + (c.late > 1 ? 's' : '') + '</span>' : '<span class="pill ok">Sem atrasos</span>') +
      (ix.length ? '<span class="pill moderada">' + ix.length + ' interaç' + (ix.length > 1 ? 'ões' : 'ão') + '</span>' : '') + '</div></div></div>' +
      '<div class="filters" role="group" aria-label="Filtrar doses">' + fb('all', 'Todas', c.total) + fb('late', 'Atrasadas', c.late) + fb('pending', 'Pendentes', c.pending) + fb('taken', 'Tomadas', c.taken) + '</div>' +
      (filt.length ? doseGroups(filt, !manage) : '<div class="empty"><strong>' + (ui.filter === 'late' ? 'Nenhuma dose atrasada' : 'Nada por aqui') + '</strong></div>') +
      (ix.length ? '<div class="eyebrow">Interações do catálogo</div>' + ix.map(x => ixCard(x.a.name, x.b.name, x.ix)).join('') + DISCLAIMER : '') + '</div>';
  };

  // RF10 — HU06
  V.T12 = function () {
    const p = target(), h = historyOf(p.id, 7), missedOnly = ui.filter === 'missed';
    const tot = h.reduce((s, d) => s + d.items.length, 0), tk = h.reduce((s, d) => s + d.taken, 0);
    const days = h.map(d => {
      const rows = d.items.filter(x => !missedOnly || !x.log);
      if (!rows.length) return '';
      const label = d.i === 0 ? 'Hoje' : d.i === 1 ? 'Ontem' : d.d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
      return '<details class="day"' + (d.i === 0 || missedOnly ? ' open' : '') + '><summary><strong class="grow">' + esc(label) + '</strong><span class="pill' + (d.taken === d.items.length ? ' ok' : ' late') + '">' + d.taken + '/' + d.items.length + '</span></summary>' +
        rows.map(x => '<div class="hrow' + (x.log ? '' : ' miss') + '"><span class="t">' + x.time + '</span><span class="grow"><strong>' + esc(x.med.name) + '</strong> <span class="small muted">' + esc(x.med.dose) + '</span></span>' +
          (x.log ? '<span class="state ok">Tomada ' + x.log.takenAt.slice(11, 16) + byText(x.log) + '</span>' : '<span class="state late">Não tomada</span>') + '</div>').join('') + '</details>';
    }).join('');
    const fb = (k, l) => '<button data-act="filter" data-v="' + k + '" aria-pressed="' + (ui.filter === k) + '">' + l + '</button>';
    return '<div class="scr">' + head('Histórico de doses', { back: true }) + forWhom(p) +
      (tot ? '<div class="panel-app summary">' + ring({ taken: tk, total: tot }) + '<div><h2>' + Math.round(100 * tk / tot) + '% das doses tomadas</h2><div class="stat-row"><span class="pill">Últimos 7 dias</span>' +
        (tot - tk ? '<span class="pill late">' + (tot - tk) + ' não tomada' + (tot - tk > 1 ? 's' : '') + '</span>' : '<span class="pill ok">Nenhuma falha</span>') + '</div></div></div>' +
        '<div class="filters" role="group" aria-label="Filtrar histórico">' + fb('all', 'Todas') + fb('missed', 'Não tomadas ' + (tot - tk)) + '</div>' +
        (days || '<div class="empty"><strong>Nenhuma dose esquecida</strong></div>')
        : '<div class="empty"><strong>Sem histórico ainda</strong><span>As doses aparecem aqui depois do horário previsto.</span></div>') +
      '<p class="small muted" style="margin:0">Doses de hoje entram no histórico depois que passa o horário previsto.</p></div>';
  };

  // RF11 — RN07 — HU07
  V.T13 = function () {
    const p = target(), rs = rxOf(p.id), manage = canManage(p.id);
    const exp = rs.filter(r => rxStatus(r).expired).length;
    const cards = rs.map(r => {
      const st = rxStatus(r), names = r.medIds.map(id => S.meds.find(m => m.id === id)).filter(Boolean).map(m => '<span>' + esc(m.name) + '</span>').join('');
      const inner = '<span class="med-ico">' + icon('doc') + '</span><span class="grow"><strong>' + esc(r.doctor) + '</strong><span class="small muted">' + (r.crm ? esc(r.crm) + ' · ' : '') + 'emitida em ' + br(r.issued) + '</span>' +
        '<span class="stat-row" style="margin:.3em 0 0"><span class="pill ' + st.cls + '">' + st.label + '</span></span>' + (names ? '<span class="times">' + names + '</span>' : '') +
        (r.notes ? '<span class="small muted" style="display:block;margin-top:.3em">' + esc(r.notes) + '</span>' : '') + '</span>';
      return manage ? '<button class="med" data-act="editRx" data-id="' + r.id + '">' + inner + '<span aria-hidden="true">›</span></button>' : '<div class="med">' + inner + '</div>';
    }).join('');
    return '<div class="scr">' + head('Receitas médicas', { back: true, right: '<span class="pill">' + rs.length + '</span>' }) + forWhom(p) +
      (exp ? '<div class="banner late">' + icon('alert') + '<div class="grow"><strong>' + exp + (exp > 1 ? ' receitas vencidas' : ' receita vencida') + '</strong>Procure o médico para renovar antes que o medicamento acabe.</div></div>' : '') +
      (rs.length ? '<div class="list">' + cards + '</div>' : '<div class="empty"><strong>Nenhuma receita cadastrada</strong><span>' + (manage ? 'Cadastre as receitas para acompanhar a validade.' : 'Quando houver receitas, elas aparecem aqui.') + '</span></div>') +
      (manage ? '<button class="btn block" data-act="goP" data-to="T14" data-pid="' + p.id + '">Nova receita</button>' : '') +
      '<p class="disclaimer">O DoseDupla ajuda a organizar as receitas, mas não substitui a receita original exigida pela farmácia.</p></div>';
  };

  V.T14 = function () {
    const p = target(), ms = medsOf(p.id);
    const editing = nav.p.id ? S.rx.find(r => r.id === nav.p.id && r.patientId === p.id) : null;
    const f = ui.form || (ui.form = editing ? { doctor: editing.doctor, crm: editing.crm, issued: editing.issued, validUntil: editing.validUntil, medIds: editing.medIds.slice(), notes: editing.notes }
      : { doctor: '', crm: '', issued: today(), validUntil: '', medIds: [], notes: '' });
    const e = ui.errs;
    return '<div class="scr">' + head(editing ? 'Editar receita' : 'Nova receita', { back: true }) + forWhom(p) +
      field('f-doctor', 'Médico(a)', input('f-doctor', 'doctor', f.doctor, 'placeholder="Ex.: Dra. Carla Menezes"'), e.doctor) +
      field('f-crm', 'CRM <span class="muted">(opcional)</span>', input('f-crm', 'crm', f.crm, 'placeholder="Ex.: CRM-SC 12345"')) +
      '<div class="row2">' + field('f-issued', 'Data da receita', input('f-issued', 'issued', f.issued, 'type="date" max="' + today() + '"'), e.issued) +
      field('f-valid', 'Válida até', input('f-valid', 'validUntil', f.validUntil, 'type="date"'), e.validUntil) + '</div>' +
      '<div class="field' + (e.medIds ? ' invalid' : '') + '"><span class="lbl">Medicamentos da receita</span>' +
      (ms.length ? '<div class="checks">' + ms.map(m => '<label class="check-row"><input type="checkbox" data-rxmed="' + m.id + '"' + (f.medIds.includes(m.id) ? ' checked' : '') + '><span>' + esc(m.name) + ' <span class="muted">' + esc(m.dose) + '</span></span></label>').join('') + '</div>'
        : '<span class="small muted">Nenhum medicamento cadastrado para este paciente.</span>') +
      (e.medIds ? '<span class="err">' + esc(e.medIds) + '</span>' : '') + '</div>' +
      field('f-rxnotes', 'Observações <span class="muted">(opcional)</span>', '<textarea id="f-rxnotes" data-f="notes" placeholder="Ex.: uso contínuo">' + esc(f.notes) + '</textarea>') +
      '<button class="btn block" data-act="saveRx">' + (editing ? 'Salvar alterações' : 'Salvar receita') + '</button>' +
      (editing ? '<button class="btn block danger" data-act="askDeleteRx">Excluir receita</button>' : '') + '</div>';
  };

  // RF14 — HU09: o cuidador cadastra quem precisa de ajuda para usar o app.
  V.T15 = function () {
    const f = ui.form || (ui.form = { name: '', birth: '', phone: '' });
    const e = ui.errs;
    return '<div class="scr">' + head('Paciente assistido', { back: true }) +
      '<p class="muted" style="margin:0">Cadastre quem precisa de ajuda para usar o aplicativo. Você fica vinculado com permissão de <strong>gerenciar</strong>: cadastra medicamentos e receitas e registra as doses por ele.</p>' +
      field('f-name', 'Nome completo do paciente', input('f-name', 'name', f.name, 'autocomplete="off" placeholder="Ex.: José Santos"'), e.name) +
      field('f-birth', 'Data de nascimento', input('f-birth', 'birth', f.birth, 'type="date" max="' + today() + '"'), e.birth) +
      field('f-phone', 'Telefone <span class="muted">(opcional)</span>', input('f-phone', 'phone', f.phone, 'type="tel" inputmode="tel" placeholder="(49) 99999-9999"'), e.phone) +
      '<button class="btn block" data-act="registerAssisted">Cadastrar paciente</button>' +
      '<p class="disclaimer">O perfil também aparece neste aparelho. Se o paciente quiser usar o app, ele entra no próprio perfil e pode mudar a permissão do vínculo.</p></div>';
  };

  function tabbar() {
    const u = me();
    if (!u || ['T02', 'T05', 'T14', 'T15'].includes(nav.id)) return '';
    let cur = nav.id;
    if (u.role === 'cuidador' && !['T09', 'T10', 'T08'].includes(cur)) cur = 'T09';
    if (u.role === 'paciente' && ['T12', 'T13'].includes(cur)) cur = 'T08';
    const tabs = u.role === 'paciente'
      ? [['T03', 'Hoje', 'today', counts(dosesOf(u.id)).late], ['T04', 'Remédios', 'pill'], ['T06', 'Interações', 'alert', interactionsOf(u.id).length], ['T07', 'Cuidadores', 'users'], ['T08', 'Perfil', 'user']]
      : [['T09', 'Pacientes', 'users', patientsOf(u.id).reduce((s, p) => s + counts(dosesOf(p.id)).late, 0)], ['T10', 'Vincular', 'link'], ['T08', 'Perfil', 'user']];
    return '<nav class="tabbar" aria-label="Navegação principal">' + tabs.map(t => '<button data-act="tab" data-to="' + t[0] + '"' + (cur === t[0] ? ' aria-current="page"' : '') + '>' +
      icon(t[2]) + t[1] + (t[3] ? '<span class="dot" aria-label="' + t[3] + ' pendências">' + t[3] + '</span>' : '') + '</button>').join('') + '</nav>';
  }

  /* ================= Render ================= */
  function guard() {
    const u = me(), sc = SCREEN[nav.id];
    if (sc.role === 'Paciente' && (!u || u.role !== 'paciente')) nav = { id: homeId(), p: {} };
    else if (sc.role === 'Cuidador' && (!u || u.role !== 'cuidador')) nav = { id: homeId(), p: {} };
    else if (nav.id === 'T08' && !u) nav = { id: 'T01', p: {} };
    else if ((nav.id === 'T01' || nav.id === 'T02') && u) S.sessionId = null;
    // RN06: telas que alteram o tratamento exigem permissão; as de consulta exigem vínculo.
    const t = target();
    if (['T04', 'T05', 'T14'].includes(nav.id) && !(t && canManage(t.id))) nav = { id: homeId(), p: {} };
    if (['T12', 'T13'].includes(nav.id) && !(t && canView(t.id))) nav = { id: homeId(), p: {} };
  }
  function render() {
    guard();
    document.documentElement.style.setProperty('--fs', S.fontScale || 1);
    $('#app').innerHTML = V[nav.id]() + tabbar();
    renderPanel();
    tickClock();
  }

  /* ================= Folha inferior e toast ================= */
  let sheetCtx = null;
  function openSheet(html, ctx) {
    sheetCtx = ctx || null;
    const el = $('#sheet');
    el.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="grab"></div>' + html + '</div>';
    el.hidden = false;
    const b = $('.sheet button', el); if (b) b.focus();
  }
  function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; sheetCtx = null; }

  let toastTimer;
  function toast(msg, undo) {
    const t = $('#toast');
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button data-act="undo">Desfazer</button>' : '');
    t.hidden = false;
    toast.undo = undo || null;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; toast.undo = null; }, 5000);
  }

  /* ================= Ações ================= */
  const A = {};
  A.back = () => back();
  A.go = el => go(el.dataset.to);
  A.goP = el => go(el.dataset.to, { pid: el.dataset.pid });
  A.editRx = el => go('T14', { pid: target().id, id: el.dataset.id });
  A.tab = el => go(el.dataset.to, {}, { root: true });
  A.login = el => { S.sessionId = el.dataset.id; save(); go(homeId(), {}, { root: true }); };
  A.logout = () => { S.sessionId = null; save(); go('T01', {}, { root: true }); };
  A.role = el => { ui.form.role = el.dataset.v; render(); };
  A.font = el => { S.fontScale = +el.dataset.v; save(); render(); };
  A.filter = el => { ui.filter = el.dataset.v; render(); };
  A.edit = el => go('T05', { id: el.dataset.id, pid: nav.p.pid });
  A.patient = el => go('T11', { id: el.dataset.id });

  // RF01 / RF02 — HU01
  // Valida nome, nascimento e telefone; devolve o nome normalizado ou null se houver erro.
  function checkPerson(f) {
    const e = {};
    const name = f.name.trim().replace(/\s+/g, ' ');
    if (name.length < 3 || name.split(' ').length < 2) e.name = 'Informe nome e sobrenome.';
    if (!f.birth) e.birth = 'Informe a data de nascimento.';
    else if (f.birth > today()) e.birth = 'A data não pode estar no futuro.';
    else if (age(f.birth) > 120) e.birth = 'Confira o ano de nascimento.';
    const digits = f.phone.replace(/\D/g, '');
    if (f.phone && (digits.length < 10 || digits.length > 11)) e.phone = 'Use DDD + número, com 10 ou 11 dígitos.';
    ui.errs = e;
    if (Object.keys(e).length) { render(); const bad = $('#app [aria-invalid="true"]'); if (bad) bad.focus(); return null; }
    return name;
  }
  A.register = () => {
    const f = ui.form, name = checkPerson(f);
    if (!name) return;
    const u = { id: nextId('u'), role: f.role, name: name, birth: f.birth, phone: f.phone.trim(), code: f.role === 'paciente' ? newCode() : '' };
    S.users.push(u); S.sessionId = u.id; save();
    go(homeId(), {}, { root: true });
    toast('Perfil criado. Bem-vindo, ' + first(name) + '!');
  };
  // RF14 — HU09: paciente assistido já nasce vinculado ao cuidador, com permissão de gerenciar.
  A.registerAssisted = () => {
    const f = ui.form, name = checkPerson(f);
    if (!name) return;
    const p = { id: nextId('u'), role: 'paciente', assisted: true, name: name, birth: f.birth, phone: f.phone.trim(), code: newCode() };
    S.users.push(p);
    S.links.push({ patientId: p.id, caregiverId: S.sessionId, since: today(), perm: 'gerenciar' });
    save();
    go('T11', { id: p.id }, { root: true }); stack = [{ id: 'T09', p: {} }];
    toast(first(name) + ' cadastrado. Agora cadastre os medicamentos.');
  };
  function newCode() {
    const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c;
    do { c = 'DD-' + Array.from({ length: 5 }, () => ch[Math.floor(Math.random() * ch.length)]).join(''); } while (S.users.some(u => u.code === c));
    return c;
  }

  // RF06 — HU03; RF13 — HU08: o cuidador gestor registra em nome do paciente.
  A.take = el => {
    const m = S.meds.find(x => x.id === el.dataset.med), t = el.dataset.time, nm = nowMin();
    if (!m || !canManage(m.patientId)) return;
    const late = toMin(t) < nm, p = user(m.patientId), care = me().role === 'cuidador';
    openSheet('<h2 id="sheet-title">' + (care ? 'Registrar dose de ' + esc(first(p.name)) : 'Confirmar dose') + '</h2><p><strong>' + esc(m.name) + ' ' + esc(m.dose) + '</strong> · ' + esc(m.form) + '</p>' +
      '<p class="muted">Horário previsto: ' + t + (late ? ' (atrasada há ' + ago(nm - toMin(t)) + ')' : '') + '. A tomada será registrada hoje às <strong>' + fmt(nm) + '</strong>' + (care ? ', em seu nome' : '') + '.</p>' +
      '<div class="sheet-actions"><button class="btn block" data-act="confirmTake">' + (care ? 'Confirmar que ' + esc(first(p.name)) + ' tomou' : 'Confirmar que tomei') + '</button><button class="btn block secondary" data-act="closeSheet">Cancelar</button></div>',
      { med: m, time: t });
  };
  A.confirmTake = () => {
    const c = sheetCtx, date = today();
    if (!canManage(c.med.patientId)) return closeSheet();
    const log = { id: nextId('l'), medId: c.med.id, patientId: c.med.patientId, date: date, time: c.time, takenAt: date + 'T' + fmt(nowMin()), by: S.sessionId };
    S.logs = S.logs.filter(l => !(l.medId === log.medId && l.date === date && l.time === log.time));
    S.logs.push(log); save(); closeSheet(); render();
    toast(c.med.name + ' registrado às ' + log.takenAt.slice(11), () => { S.logs = S.logs.filter(l => l.id !== log.id); save(); render(); });
  };
  A.closeSheet = () => closeSheet();
  A.undo = () => { const u = toast.undo; $('#toast').hidden = true; toast.undo = null; if (u) u(); };

  // RF03 / RF04 — RN01 / RN02 — HU02
  A.addTime = () => {
    const f = ui.form, t = f.newTime;
    if (!/^\d{2}:\d{2}$/.test(t)) { ui.errs.times = 'Escolha um horário válido.'; return render(); }
    if (f.times.includes(t)) { ui.errs.times = 'O horário ' + t + ' já foi adicionado.'; return render(); }
    f.times.push(t); f.times.sort(); delete ui.errs.times; render();
  };
  A.rmTime = el => { ui.form.times = ui.form.times.filter(t => t !== el.dataset.v); render(); };
  function fillFreq(n) {
    const f = ui.form, start = toMin(/^\d{2}:\d{2}$/.test(f.newTime) ? f.newTime : '08:00'), step = 1440 / n;
    f.times = Array.from({ length: n }, (_, i) => fmt((start + i * step) % 1440)).sort();
    delete ui.errs.times; render();
  }
  A.saveMed = () => {
    const f = ui.form, e = {}, u = target();
    if (!u || !canManage(u.id)) return;
    const name = f.name.trim().replace(/\s+/g, ' '), dose = f.dose.trim();
    if (name.length < 2) e.name = 'Informe o nome do medicamento.';
    if (!dose) e.dose = 'Informe a dosagem, por exemplo 50 mg.';
    if (!f.times.length) e.times = 'Adicione pelo menos um horário.';
    ui.errs = e;
    if (Object.keys(e).length) { render(); const bad = $('#app [aria-invalid="true"], #app .field.invalid'); if (bad) bad.scrollIntoView({ block: 'center' }); return; }
    const before = interactionsOf(u.id).map(x => x.ix);
    let m = nav.p.id ? S.meds.find(x => x.id === nav.p.id && x.patientId === u.id) : null;
    const isNew = !m;
    if (isNew) { m = { id: nextId('m'), patientId: u.id, since: today() }; S.meds.push(m); }
    const oldTimes = m.times || [];
    Object.assign(m, { name: name, dose: dose, form: f.form, times: f.times.slice(), notes: f.notes.trim() });
    // Horário removido deixa de ter registro no dia.
    S.logs = S.logs.filter(l => l.medId !== m.id || m.times.includes(l.time) || !oldTimes.includes(l.time));
    save();
    const fresh = interactionsOf(u.id).filter(x => (x.a.id === m.id || x.b.id === m.id) && !before.includes(x.ix));
    const own = me().role === 'paciente';
    toMedList();
    if (fresh.length) {
      openSheet('<h2 id="sheet-title">Atenção a uma combinação</h2><p class="muted">' + esc(m.name) + ' foi salvo. O catálogo do aplicativo conhece ' + (fresh.length > 1 ? 'estas combinações' : 'esta combinação') + ' com outro medicamento ' + (own ? 'seu' : 'de ' + esc(first(u.name))) + ':</p>' +
        fresh.map(x => ixCard(x.a.name, x.b.name, x.ix)).join('') + DISCLAIMER +
        '<div class="sheet-actions">' + (own ? '<button class="btn block" data-act="sheetGo" data-to="T06">Ver todas as interações</button>' : '') + '<button class="btn block secondary" data-act="closeSheet">Entendi</button></div>');
    } else toast(isNew ? name + ' cadastrado' : 'Alterações salvas');
  };
  // Volta para a lista de medicamentos: pela barra (paciente) ou pela pilha T09 → T11 → T04 (cuidador).
  function toMedList() {
    if (me().role === 'paciente') return go('T04', {}, { root: true });
    const pid = target().id;
    stack = [{ id: 'T09', p: {} }, { id: 'T11', p: { id: pid } }];
    go('T04', { pid: pid }, { replace: true });
  }
  A.sheetGo = el => { closeSheet(); go(el.dataset.to, {}, { root: true }); };
  A.askDelete = () => {
    const m = S.meds.find(x => x.id === nav.p.id);
    openSheet('<h2 id="sheet-title">Excluir ' + esc(m.name) + '?</h2><p class="muted">O medicamento, seus horários e o histórico de doses saem da agenda. Os cuidadores também deixam de ver essas doses.</p>' +
      '<div class="sheet-actions"><button class="btn block danger" data-act="confirmDelete">Excluir medicamento</button><button class="btn block secondary" data-act="closeSheet">Cancelar</button></div>');
  };
  A.confirmDelete = () => {
    const m = S.meds.find(x => x.id === nav.p.id);
    if (!m || !canManage(m.patientId)) return closeSheet();
    S.meds = S.meds.filter(x => x.id !== m.id);
    S.logs = S.logs.filter(l => l.medId !== m.id);
    S.rx.forEach(r => { r.medIds = r.medIds.filter(id => id !== m.id); });
    save(); closeSheet(); toMedList(); toast(m.name + ' excluído');
  };

  // RF11 — RN07 — HU07
  A.saveRx = () => {
    const f = ui.form, e = {}, p = target();
    if (!p || !canManage(p.id)) return;
    const doctor = f.doctor.trim().replace(/\s+/g, ' ');
    if (doctor.length < 3) e.doctor = 'Informe o nome do médico ou da médica.';
    if (!f.issued) e.issued = 'Informe a data da receita.';
    else if (f.issued > today()) e.issued = 'A data não pode estar no futuro.';
    if (!f.validUntil) e.validUntil = 'Informe até quando vale.';
    else if (f.issued && f.validUntil < f.issued) e.validUntil = 'A validade deve ser depois da data da receita.';
    if (medsOf(p.id).length && !f.medIds.length) e.medIds = 'Marque pelo menos um medicamento.';
    ui.errs = e;
    if (Object.keys(e).length) { render(); const bad = $('#app [aria-invalid="true"], #app .field.invalid'); if (bad) bad.scrollIntoView({ block: 'center' }); return; }
    let r = nav.p.id ? S.rx.find(x => x.id === nav.p.id && x.patientId === p.id) : null;
    const isNew = !r;
    if (isNew) { r = { id: nextId('r'), patientId: p.id }; S.rx.push(r); }
    Object.assign(r, { doctor: doctor, crm: f.crm.trim(), issued: f.issued, validUntil: f.validUntil, medIds: f.medIds.slice(), notes: f.notes.trim() });
    save(); back();
    toast(isNew ? 'Receita cadastrada' : 'Receita atualizada');
  };
  A.askDeleteRx = () => {
    const r = S.rx.find(x => x.id === nav.p.id);
    openSheet('<h2 id="sheet-title">Excluir receita?</h2><p class="muted">A receita de ' + esc(r.doctor) + ', emitida em ' + br(r.issued) + ', sai da lista.</p>' +
      '<div class="sheet-actions"><button class="btn block danger" data-act="confirmDeleteRx">Excluir receita</button><button class="btn block secondary" data-act="closeSheet">Cancelar</button></div>');
  };
  A.confirmDeleteRx = () => {
    const r = S.rx.find(x => x.id === nav.p.id);
    if (!r || !canManage(r.patientId)) return closeSheet();
    S.rx = S.rx.filter(x => x.id !== r.id);
    save(); closeSheet(); back(); toast('Receita excluída');
  };

  // RF09 — RN05 — HU05
  A.checkIx = () => {
    const f = ui.form;
    if (!f.ca || !f.cb) { f.result = null; return render(); }
    f.result = f.ca === f.cb ? 'same' : (findIx(f.ca, f.cb) || 'none');
    render();
  };

  // RF08 — RN04
  A.copyCode = () => {
    const code = me().code;
    const done = () => toast('Código ' + code + ' copiado');
    try {
      navigator.clipboard.writeText(code).then(done, () => { selectText($('#my-code')); toast('Código selecionado. Use Ctrl+C para copiar.'); });
    } catch (e) { selectText($('#my-code')); toast('Código selecionado. Use Ctrl+C para copiar.'); }
  };
  A.link = () => {
    const f = ui.form, u = me();
    let code = f.code.toUpperCase().replace(/\s/g, '');
    if (/^[A-Z0-9]{5}$/.test(code)) code = 'DD-' + code;
    f.code = code;
    const p = S.users.find(x => x.code && x.code === code);
    if (!/^DD-[A-Z0-9]{5}$/.test(code)) ui.errs = { code: 'O código tem o formato DD-XXXXX.' };
    else if (!p) ui.errs = { code: 'Nenhum paciente encontrado com esse código. Confira com o paciente.' };
    else if (S.links.some(l => l.patientId === p.id && l.caregiverId === u.id)) ui.errs = { code: 'Você já acompanha ' + p.name + '. O mesmo vínculo não pode ser criado duas vezes.' };
    else {
      S.links.push({ patientId: p.id, caregiverId: u.id, since: today(), perm: 'consultar' }); save();
      go('T11', { id: p.id }, { root: true }); stack = [{ id: 'T09', p: {} }];
      return toast('Agora você acompanha ' + p.name + ' (consulta)');
    }
    render();
  };
  A.askUnlink = el => {
    const c = user(el.dataset.id);
    openSheet('<h2 id="sheet-title">Remover ' + esc(c.name) + '?</h2><p class="muted">Essa pessoa deixa de ver seus medicamentos e doses. Para voltar, ela precisa do seu código de novo.</p>' +
      '<div class="sheet-actions"><button class="btn block danger" data-act="confirmUnlink">Remover vínculo</button><button class="btn block secondary" data-act="closeSheet">Cancelar</button></div>', { id: c.id });
  };
  // RF12: o paciente define se o cuidador só consulta ou também gerencia. Liberar gerência pede confirmação.
  A.perm = el => {
    const c = user(el.dataset.id), l = linkOf(S.sessionId, c.id);
    if (!l || l.perm === el.dataset.v) return;
    if (el.dataset.v === 'consultar') { l.perm = 'consultar'; save(); render(); return toast(first(c.name) + ' agora só consulta'); }
    openSheet('<h2 id="sheet-title">Permitir que ' + esc(first(c.name)) + ' gerencie?</h2><p class="muted">' + esc(c.name) + ' poderá cadastrar, editar e excluir seus medicamentos e receitas e registrar doses em seu nome. Você pode voltar para "Consultar" quando quiser.</p>' +
      '<div class="sheet-actions"><button class="btn block" data-act="confirmPerm">Permitir gerenciar</button><button class="btn block secondary" data-act="closeSheet">Cancelar</button></div>', { id: c.id });
  };
  A.confirmPerm = () => {
    const c = user(sheetCtx.id), l = linkOf(S.sessionId, c.id);
    if (l) l.perm = 'gerenciar';
    save(); closeSheet(); render(); toast(first(c.name) + ' agora pode gerenciar');
  };
  A.confirmUnlink = () => {
    const c = user(sheetCtx.id);
    S.links = S.links.filter(l => !(l.patientId === S.sessionId && l.caregiverId === c.id));
    save(); closeSheet(); render(); toast(c.name + ' foi removido');
  };

  function selectText(el) {
    if (!el) return;
    if (el.select) { el.focus(); el.select(); return; }
    const r = document.createRange(); r.selectNodeContents(el);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /* ================= Eventos do celular ================= */
  const phone = $('#phone');
  phone.addEventListener('click', e => {
    if (e.target.id === 'sheet') return closeSheet();
    const el = e.target.closest('[data-act]');
    if (el && A[el.dataset.act]) { e.preventDefault(); A[el.dataset.act](el); }
  });
  phone.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.f && ui.form) ui.form[el.dataset.f] = el.value;
    if (el.id === 'med-search') {
      const q = norm(el.value); let shown = 0;
      $$('#med-list .med').forEach(b => { const ok = b.dataset.search.includes(q); b.hidden = !ok; if (ok) shown++; });
      $('#med-none').hidden = shown > 0;
    }
  });
  phone.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.f && ui.form) ui.form[el.dataset.f] = el.value;
    if (el.dataset.change === 'freq' && el.value) fillFreq(+el.value);
    if (el.dataset.rxmed && ui.form) {
      const ids = ui.form.medIds.filter(id => id !== el.dataset.rxmed);
      ui.form.medIds = el.checked ? ids.concat(el.dataset.rxmed) : ids;
    }
  });
  phone.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
    if (e.key === 'Enter' && e.target.matches('#app input')) {
      e.preventDefault();
      const map = { T02: 'register', T10: 'link', T15: 'registerAssisted' };
      if (e.target.id === 'f-newtime') A.addTime();
      else if (map[nav.id]) A[map[nav.id]]();
    }
  });

  /* ================= Painel do protótipo ================= */
  function refChip(r) {
    const cls = r.startsWith('HU') ? 'hu' : r.startsWith('RF') ? 'rf' : '';
    return '<span class="ref ' + cls + '" title="' + esc(D.REQS[r] || '') + '">' + r + '</span>';
  }
  function renderPanel() {
    const sc = SCREEN[nav.id];
    $('#screen-info').innerHTML = '<div class="si-id">' + sc.id + ' · tela atual</div><h2 class="si-name">' + esc(sc.name) + '</h2>' +
      '<span class="si-role">' + sc.role + (me() ? ' · ' + esc(me().name) : '') + '</span><p class="si-desc">' + esc(sc.desc) + '</p>' +
      '<div class="chips">' + sc.refs.map(refChip).join('') + '</div>';
    const groups = ['Entrada', 'Paciente', 'Paciente / Cuidador', 'Cuidador'];
    $('#jump').innerHTML = groups.map(g => '<div class="jump-group">' + g + '</div>' + D.SCREENS.filter(s => s.role === g).map(s =>
      '<button data-jump="' + s.id + '"' + (s.id === nav.id ? ' aria-current="true"' : '') + '><b>' + s.id + '</b>' + esc(s.name) + '</button>').join('')).join('');
    const badge = $('#screen-badge');
    badge.textContent = sc.id + ' · ' + sc.name;
    if (prefs.badge) badge.removeAttribute('data-off'); else badge.setAttribute('data-off', '');
  }

  // Abre qualquer tela, escolhendo um perfil de demonstração compatível quando necessário.
  function jumpTo(id) {
    const sc = SCREEN[id];
    const pick = role => { const u = me(); if (!u || u.role !== role) { const x = S.users.find(v => v.role === role); if (!x) return false; S.sessionId = x.id; } return true; };
    closeSheet(); setView('proto');
    if (id === 'T01' || id === 'T02') { S.sessionId = null; save(); return go(id, {}, { root: true }); }
    if (sc.role === 'Paciente' && !pick('paciente')) return go('T02', {}, { root: true });
    if (sc.role === 'Cuidador' && !pick('cuidador')) return go('T02', {}, { root: true });
    if (id === 'T08' && !me()) pick('paciente');
    // Telas do tratamento: o cuidador abre as do primeiro paciente que ele pode ver/gerenciar; sem isso, entra um paciente.
    const PARENT = { T05: 'T04', T14: 'T13' };
    if (['T04', 'T05', 'T12', 'T13', 'T14'].includes(id)) {
      const u = me(), needManage = ['T04', 'T05', 'T14'].includes(id);
      const l = u && u.role === 'cuidador' && S.links.find(x => x.caregiverId === u.id && (!needManage || x.perm === 'gerenciar'));
      if (l) {
        stack = [{ id: 'T09', p: {} }, { id: 'T11', p: { id: l.patientId } }].concat(PARENT[id] ? [{ id: PARENT[id], p: { pid: l.patientId } }] : []);
        save(); nav = { id: id, p: { pid: l.patientId } }; ui.form = null; ui.errs = {}; ui.filter = 'all'; return render();
      }
      pick('paciente');
      save();
      stack = id === 'T05' ? [{ id: 'T04', p: {} }] : id === 'T04' ? [] : [{ id: 'T08', p: {} }].concat(id === 'T14' ? [{ id: 'T13', p: {} }] : []);
      nav = { id: id, p: {} }; ui.form = null; ui.errs = {}; ui.filter = 'all'; return render();
    }
    save();
    if (id === 'T11') {
      const p = patientsOf(S.sessionId)[0];
      if (!p) return go('T10', {}, { root: true });
      stack = [{ id: 'T09', p: {} }]; nav = { id: 'T11', p: { id: p.id } }; ui.form = null; ui.filter = 'all'; return render();
    }
    go(id, {}, { root: true });
  }
  document.addEventListener('click', e => {
    const j = e.target.closest('[data-jump]');
    if (j) { jumpTo(j.dataset.jump); if (window.innerWidth <= 960) $('#phone').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });

  // Relógio
  let lastMin = -1;
  function tickClock() {
    const m = nowMin();
    $('#phone-clock').textContent = fmt(m);
    $('#sim-out').textContent = fmt(m);
    if (simMin == null) $('#sim-range').value = m - m % 5;
    lastMin = m;
  }
  setInterval(() => {
    const m = nowMin();
    if (m === lastMin) return;
    const busy = !$('#sheet').hidden || ['T02', 'T05', 'T10', 'T14', 'T15'].includes(nav.id) || (document.activeElement && document.activeElement.closest('#app'));
    if (busy) tickClock(); else { const st = $('#app').scrollTop; render(); $('#app').scrollTop = st; }
  }, 10000);

  const simOn = $('#sim-on'), simRange = $('#sim-range'), simBox = $('#sim-box');
  function syncSimUI() { if (simMin == null) simBox.setAttribute('data-off', ''); else simBox.removeAttribute('data-off'); }
  simOn.addEventListener('change', () => { simMin = simOn.checked ? +simRange.value : null; syncSimUI(); render(); });
  simRange.addEventListener('input', () => { if (simMin != null) { simMin = +simRange.value; render(); } });
  syncSimUI();

  const badgeOn = $('#badge-on');
  badgeOn.checked = prefs.badge;
  badgeOn.addEventListener('change', () => { prefs.badge = badgeOn.checked; savePrefs(); renderPanel(); });

  const resetBtn = $('#reset-btn');
  let resetArmed = null;
  resetBtn.addEventListener('click', () => {
    if (!resetArmed) {
      resetBtn.textContent = 'Clique de novo para apagar os dados';
      resetBtn.classList.add('danger');
      resetArmed = setTimeout(() => { resetArmed = null; resetBtn.textContent = 'Restaurar dados de demonstração'; resetBtn.classList.remove('danger'); }, 4000);
      return;
    }
    clearTimeout(resetArmed); resetArmed = null;
    resetBtn.textContent = 'Restaurar dados de demonstração'; resetBtn.classList.remove('danger');
    S = D.seed(); save(); closeSheet(); go('T01', {}, { root: true }); toast('Dados de demonstração restaurados');
  });

  /* ================= Aba: telas e rastreabilidade ================= */
  const OBJECTIVES = [
    ['Organizar o tratamento', ['RF01', 'RF03', 'RF04'], ['HU01', 'HU02']],
    ['Controlar doses', ['RF05', 'RF06', 'RF07'], ['HU03']],
    ['Apoiar cuidadores', ['RF02', 'RF08', 'RF12', 'RF13', 'RF14'], ['HU04', 'HU08', 'HU09']],
    ['Informar sobre interações', ['RF09'], ['HU05']],
    ['Acompanhar a adesão', ['RF10'], ['HU06']],
    ['Organizar receitas', ['RF11'], ['HU07']]
  ];
  function screensFor(refs) { return D.SCREENS.filter(s => refs.some(r => s.refs.includes(r))).map(s => s.id); }
  const openBtn = id => '<button class="open-screen mono" data-jump="' + id + '">' + id + '</button>';

  function renderTrace() {
    const lanes = [['Entrada', ['T01', 'T02']], ['Paciente', ['T03', 'T04', 'T05', 'T06', 'T07', 'T08', 'T12', 'T13', 'T14']], ['Cuidador', ['T09', 'T10', 'T15', 'T11', 'T04', 'T05', 'T12', 'T13', 'T14', 'T08']]];
    const rows = Object.keys(D.REQS).filter(k => /^(RF|RNF0[234]|RN0|HU)/.test(k));
    $('#view-trace').innerHTML =
      '<div class="doc-head"><h1>Telas e rastreabilidade</h1><p>Identificação das telas do protótipo, fluxo de navegação e relação com histórias de usuário e requisitos da E2. Clique em um código de tela para abri-la no celular.</p></div>' +
      '<section><h2>Fluxo de navegação</h2><p class="sub">Telas agrupadas por perfil, na ordem em que aparecem no uso típico.</p><div class="flow">' +
      lanes.map(l => '<div class="flow-lane"><h3>' + l[0] + '</h3>' + l[1].map((id, i) => (i ? '<span class="arrow">↓</span>' : '') +
        '<button class="node" data-jump="' + id + '"><b>' + id + '</b>' + esc(SCREEN[id].name) + '</button>').join('') + '</div>').join('') + '</div></section>' +
      '<section><h2>Transições entre telas</h2><p class="sub">Ação do usuário que leva de uma tela a outra.</p><div class="table-wrap"><table><thead><tr><th>De</th><th>Para</th><th>Ação do usuário</th></tr></thead><tbody>' +
      D.FLOW.map(f => '<tr><td class="mono">' + f[0] + '</td><td class="mono">' + f[1] + '</td><td>' + esc(f[2]) + '</td></tr>').join('') + '</tbody></table></div></section>' +
      '<section><h2>Mapa de telas</h2><p class="sub">Cada tela com sua finalidade, histórias e requisitos atendidos.</p><div class="table-wrap"><table><thead><tr><th>Tela</th><th>Nome</th><th>Perfil</th><th>Finalidade</th><th>Histórias</th><th>Requisitos e regras</th></tr></thead><tbody>' +
      D.SCREENS.map(s => '<tr><td>' + openBtn(s.id) + '</td><td><strong>' + esc(s.name) + '</strong></td><td>' + s.role + '</td><td>' + esc(s.desc) + '</td><td class="mono">' + (s.refs.filter(r => r.startsWith('HU')).join(', ') || '—') + '</td><td class="mono">' + s.refs.filter(r => !r.startsWith('HU')).join(', ') + '</td></tr>').join('') +
      '</tbody></table></div></section>' +
      '<section><h2>Matriz objetivo, requisito, história e tela</h2><p class="sub">Continuação da matriz de rastreabilidade da E2, agora com as telas do protótipo.</p><div class="table-wrap"><table><thead><tr><th>Objetivo</th><th>Requisitos</th><th>Histórias</th><th>Telas</th></tr></thead><tbody>' +
      OBJECTIVES.map(o => '<tr><td><strong>' + o[0] + '</strong></td><td class="mono">' + o[1].join(', ') + '</td><td class="mono">' + o[2].join(', ') + '</td><td>' + screensFor(o[1].concat(o[2])).map(openBtn).join(' ') + '</td></tr>').join('') +
      '</tbody></table></div></section>' +
      '<section><h2>Cobertura por tela</h2><p class="sub">Cada linha deve ter pelo menos uma tela marcada. RNF01 é atendido pela implementação Android em React Native; o protótipo simula a tela de um aparelho.</p><div class="table-wrap"><table class="matrix"><thead><tr><th>Item</th>' +
      D.SCREENS.map(s => '<th>' + s.id + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr><td><span class="mono">' + r + '</span> ' + esc(D.REQS[r]) + '</td>' + D.SCREENS.map(s => '<td>' + (s.refs.includes(r) ? '<span class="hit" role="img" aria-label="atende"></span>' : '') + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div></section>';
  }

  /* ================= Aba: validação ================= */
  let VS = read(VKEY) || { meta: {}, tasks: {}, final: {}, decisions: [] };
  const saveV = () => write(VKEY, VS);
  const RES = ['', 'Concluiu sem ajuda', 'Concluiu com ajuda', 'Não concluiu'];
  const FINAL = [['easy', 'O que foi mais fácil?'], ['hard', 'O que foi mais difícil ou confuso?'], ['miss', 'O que você sentiu falta no aplicativo?']];

  function vInput(path, label, type, ph) {
    const id = 'v-' + path.replace('.', '-');
    const val = path.split('.').reduce((o, k) => (o || {})[k], VS) || '';
    return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" data-v="' + path + '" type="' + (type || 'text') + '" value="' + esc(val) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></div>';
  }
  function vArea(path, label, ph) {
    const id = 'v-' + path.replace(/\./g, '-');
    const val = path.split('.').reduce((o, k) => (o || {})[k], VS) || '';
    return '<div class="field"><label for="' + id + '">' + label + '</label><textarea id="' + id + '" data-v="' + path + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(val) + '</textarea></div>';
  }
  function renderValid() {
    $('#view-valid').innerHTML =
      '<div class="doc-head"><h1>Roteiro e registro de validação</h1><p>Use este roteiro em uma sessão com um paciente, cuidador ou usuário representativo. Os campos começam vazios: registre somente o que de fato aconteceu na sessão. O preenchimento fica salvo neste navegador.</p></div>' +
      '<section class="card"><h2>Objetivo e procedimento</h2><p class="sub">Verificar se pacientes e cuidadores concluem os fluxos centrais do DoseDupla sem ajuda. Duração estimada: 15 a 20 minutos.</p>' +
      '<ol style="margin:0;padding-left:20px;display:grid;gap:4px"><li>Apresente o aplicativo em uma frase, sem mostrar as telas.</li><li>Entregue uma tarefa por vez, sem indicar onde tocar.</li><li>Peça que o participante pense em voz alta enquanto usa o protótipo.</li><li>Anote o resultado e os comentários de cada tarefa.</li><li>Ao final, faça as perguntas abertas e registre as decisões da equipe.</li></ol></section>' +
      '<section><h2>Identificação da sessão</h2><p class="sub">Não registre dados pessoais do participante; descreva apenas o perfil.</p><div class="v-meta">' +
      vInput('meta.date', 'Data da sessão', 'date') + vInput('meta.profile', 'Perfil do participante', 'text', 'Ex.: cuidadora, 40 a 50 anos') +
      vInput('meta.facilitator', 'Facilitador(a)') + vInput('meta.observer', 'Observador(a)') + vInput('meta.device', 'Como o protótipo foi usado', 'text', 'Ex.: celular, link do protótipo') + '</div></section>' +
      '<section><h2>Tarefas</h2><p class="sub">Cada tarefa está ligada a uma história ou requisito e tem um critério objetivo de sucesso.</p><div class="list" style="gap:12px">' +
      D.TASKS.map(t => '<article class="task"><div><span class="tid">' + t.id + ' · ' + t.refs + '</span><h3>' + esc(t.text) + '</h3><p><strong>Sucesso:</strong> ' + esc(t.ok) + '</p></div><div style="display:grid;gap:8px">' +
        '<div class="field"><label for="v-r-' + t.id + '">Resultado</label><select id="v-r-' + t.id + '" data-v="tasks.' + t.id + '.res">' + RES.map(r => '<option' + (((VS.tasks[t.id] || {}).res || '') === r ? ' selected' : '') + ' value="' + r + '">' + (r || 'Não registrado') + '</option>').join('') + '</select></div>' +
        vArea('tasks.' + t.id + '.obs', 'Observações e falas', 'O que o participante fez ou disse') + '</div></article>').join('') + '</div></section>' +
      '<section><h2>Perguntas finais</h2><div class="v-meta" style="margin-top:12px">' + FINAL.map(q => vArea('final.' + q[0], q[1])).join('') + '</div></section>' +
      '<section><h2>Retornos e decisões da equipe</h2><p class="sub">A E3 exige pelo menos uma decisão registrada a partir da validação.</p><div class="decisions" id="decisions"></div>' +
      '<div class="doc-actions" style="margin-top:12px"><button class="btn secondary" id="add-decision" type="button">Adicionar decisão</button></div></section>' +
      '<section class="card"><h2>Exportar registro</h2><p class="sub">Gera o registro em Markdown para colar no relatório.</p><div class="doc-actions" style="margin-bottom:12px"><button class="btn" id="gen-export" type="button">Gerar texto</button><button class="btn secondary" id="copy-export" type="button">Copiar</button><button class="btn-ghost" id="clear-valid" type="button">Limpar registro</button><span class="note" id="export-note" role="status"></span></div>' +
      '<textarea class="export" id="export" readonly aria-label="Registro exportado"></textarea></section>';
    renderDecisions();
  }
  function renderDecisions() {
    const box = $('#decisions');
    box.innerHTML = VS.decisions.length ? VS.decisions.map((d, i) =>
      '<div class="decision"><div class="field"><label for="d-f-' + i + '">Retorno obtido</label><textarea id="d-f-' + i + '" data-d="' + i + '.feedback" rows="2">' + esc(d.feedback) + '</textarea></div>' +
      '<div class="field"><label for="d-d-' + i + '">Decisão da equipe</label><textarea id="d-d-' + i + '" data-d="' + i + '.decision" rows="2">' + esc(d.decision) + '</textarea></div>' +
      '<div class="field"><label for="d-r-' + i + '">Tela ou requisito</label><input id="d-r-' + i + '" data-d="' + i + '.ref" value="' + esc(d.ref) + '" placeholder="Ex.: T03, RF07"></div>' +
      '<button class="btn-ghost" data-rm="' + i + '" type="button" aria-label="Remover decisão ' + (i + 1) + '">Remover</button></div>').join('')
      : '<p class="note">Nenhuma decisão registrada ainda.</p>';
  }
  function buildExport() {
    const m = VS.meta, L = [];
    L.push('# Registro de validação — DoseDupla (E3)', '');
    L.push('- Data: ' + (m.date ? m.date.split('-').reverse().join('/') : '—'));
    L.push('- Participante: ' + (m.profile || '—'));
    L.push('- Facilitador(a): ' + (m.facilitator || '—') + ' · Observador(a): ' + (m.observer || '—'));
    L.push('- Forma de uso: ' + (m.device || '—'), '');
    L.push('## Tarefas', '', '| Tarefa | Referência | Resultado | Observações |', '|---|---|---|---|');
    D.TASKS.forEach(t => { const r = VS.tasks[t.id] || {}; L.push('| ' + t.id + ' — ' + t.text + ' | ' + t.refs + ' | ' + (r.res || 'Não registrado') + ' | ' + (r.obs || '').replace(/\n/g, ' ') + ' |'); });
    L.push('', '## Perguntas finais', '');
    FINAL.forEach(q => L.push('- **' + q[1] + '** ' + ((VS.final || {})[q[0]] || '—')));
    L.push('', '## Retornos e decisões', '', '| Retorno | Decisão | Tela/Requisito |', '|---|---|---|');
    if (VS.decisions.length) VS.decisions.forEach(d => L.push('| ' + (d.feedback || '').replace(/\n/g, ' ') + ' | ' + (d.decision || '').replace(/\n/g, ' ') + ' | ' + (d.ref || '') + ' |'));
    else L.push('| — | — | — |');
    return L.join('\n');
  }
  const vView = $('#view-valid');
  vView.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.v) {
      const p = el.dataset.v.split('.'); let o = VS;
      for (let i = 0; i < p.length - 1; i++) o = o[p[i]] = o[p[i]] || {};
      o[p[p.length - 1]] = el.value; saveV();
    } else if (el.dataset.d) {
      const p = el.dataset.d.split('.'); VS.decisions[+p[0]][p[1]] = el.value; saveV();
    }
  });
  let clearArmed = null;
  vView.addEventListener('click', e => {
    const t = e.target;
    if (t.id === 'add-decision') { VS.decisions.push({ feedback: '', decision: '', ref: '' }); saveV(); renderDecisions(); $('#d-f-' + (VS.decisions.length - 1)).focus(); }
    else if (t.dataset.rm != null) { VS.decisions.splice(+t.dataset.rm, 1); saveV(); renderDecisions(); }
    else if (t.id === 'gen-export') { $('#export').value = buildExport(); $('#export-note').textContent = 'Texto gerado.'; }
    else if (t.id === 'copy-export') {
      const ta = $('#export'); if (!ta.value) ta.value = buildExport();
      const fallback = () => { selectText(ta); $('#export-note').textContent = 'Texto selecionado. Use Ctrl+C para copiar.'; };
      try { navigator.clipboard.writeText(ta.value).then(() => { $('#export-note').textContent = 'Copiado para a área de transferência.'; }, fallback); } catch (err) { fallback(); }
    } else if (t.id === 'clear-valid') {
      if (!clearArmed) { t.textContent = 'Clique de novo para apagar'; t.classList.add('danger'); clearArmed = setTimeout(() => { clearArmed = null; t.textContent = 'Limpar registro'; t.classList.remove('danger'); }, 4000); return; }
      clearTimeout(clearArmed); clearArmed = null;
      VS = { meta: {}, tasks: {}, final: {}, decisions: [] }; saveV(); renderValid();
    }
  });

  /* ================= Abas ================= */
  function setView(v) {
    prefs.view = v; savePrefs();
    $$('.tabs [role="tab"]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === v)));
    ['proto', 'trace', 'valid'].forEach(k => { $('#view-' + k).hidden = k !== v; });
  }
  $$('.tabs [role="tab"]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));

  // Tema: claro por padrão; o botão alterna e a escolha fica salva no navegador.
  function applyTheme() {
    const dark = prefs.theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    $('#theme-btn').textContent = dark ? 'Tema claro' : 'Tema escuro';
  }
  $('#theme-btn').addEventListener('click', () => { prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); });
  applyTheme();

  renderTrace();
  renderValid();
  setView(['proto', 'trace', 'valid'].includes(prefs.view) ? prefs.view : 'proto');
  render();
})();
