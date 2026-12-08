/* DoseDupla — dados estáticos do protótipo: catálogo, requisitos, telas e dados de demonstração. */
window.DD_DATA = (function () {
  'use strict';

  // Catálogo limitado de medicamentos (RN05). "aliases" ajudam a reconhecer nomes digitados.
  const MEDS = [
    { key: 'losartana', name: 'Losartana', cls: 'Anti-hipertensivo' },
    { key: 'enalapril', name: 'Enalapril', cls: 'Anti-hipertensivo' },
    { key: 'anlodipino', name: 'Anlodipino', cls: 'Anti-hipertensivo' },
    { key: 'hidroclorotiazida', name: 'Hidroclorotiazida', cls: 'Diurético' },
    { key: 'espironolactona', name: 'Espironolactona', cls: 'Diurético' },
    { key: 'metformina', name: 'Metformina', cls: 'Antidiabético' },
    { key: 'glibenclamida', name: 'Glibenclamida', cls: 'Antidiabético' },
    { key: 'acido acetilsalicilico', name: 'AAS (ácido acetilsalicílico)', cls: 'Antiagregante', aliases: ['aas'] },
    { key: 'clopidogrel', name: 'Clopidogrel', cls: 'Antiagregante' },
    { key: 'varfarina', name: 'Varfarina', cls: 'Anticoagulante' },
    { key: 'sinvastatina', name: 'Sinvastatina', cls: 'Hipolipemiante' },
    { key: 'omeprazol', name: 'Omeprazol', cls: 'Protetor gástrico' },
    { key: 'levotiroxina', name: 'Levotiroxina', cls: 'Hormônio tireoidiano' },
    { key: 'carbonato de calcio', name: 'Carbonato de cálcio', cls: 'Suplemento' },
    { key: 'ibuprofeno', name: 'Ibuprofeno', cls: 'Anti-inflamatório' },
    { key: 'paracetamol', name: 'Paracetamol', cls: 'Analgésico' },
    { key: 'dipirona', name: 'Dipirona', cls: 'Analgésico' },
    { key: 'tramadol', name: 'Tramadol', cls: 'Analgésico opioide' },
    { key: 'fluoxetina', name: 'Fluoxetina', cls: 'Antidepressivo' },
    { key: 'sertralina', name: 'Sertralina', cls: 'Antidepressivo' },
    { key: 'claritromicina', name: 'Claritromicina', cls: 'Antibiótico' },
    { key: 'fluconazol', name: 'Fluconazol', cls: 'Antifúngico' },
    { key: 'amiodarona', name: 'Amiodarona', cls: 'Antiarrítmico' }
  ];

  // Combinações conhecidas pelo catálogo. Texto informativo; não substitui avaliação médica.
  const INTERACTIONS = [
    { a: 'varfarina', b: 'acido acetilsalicilico', sev: 'grave', desc: 'Aumenta o risco de sangramentos.', rec: 'Use a combinação apenas com orientação médica e acompanhamento.' },
    { a: 'varfarina', b: 'ibuprofeno', sev: 'grave', desc: 'Aumenta o risco de sangramentos, inclusive gastrointestinais.', rec: 'Evite anti-inflamatórios sem orientação médica.' },
    { a: 'varfarina', b: 'amiodarona', sev: 'grave', desc: 'A amiodarona pode potencializar o efeito anticoagulante.', rec: 'Exige ajuste de dose e controle do INR pelo médico.' },
    { a: 'varfarina', b: 'paracetamol', sev: 'moderada', desc: 'O uso regular de paracetamol pode elevar o INR.', rec: 'Informe o médico se usar paracetamol por vários dias.' },
    { a: 'acido acetilsalicilico', b: 'ibuprofeno', sev: 'moderada', desc: 'Pode reduzir o efeito antiagregante do AAS e aumentar a irritação gástrica.', rec: 'Converse com o médico sobre o intervalo entre as doses.' },
    { a: 'losartana', b: 'ibuprofeno', sev: 'moderada', desc: 'Anti-inflamatórios podem reduzir o efeito anti-hipertensivo e afetar a função renal.', rec: 'Monitore a pressão arterial e evite uso prolongado.' },
    { a: 'enalapril', b: 'ibuprofeno', sev: 'moderada', desc: 'Anti-inflamatórios podem reduzir o efeito anti-hipertensivo e afetar a função renal.', rec: 'Monitore a pressão arterial e evite uso prolongado.' },
    { a: 'losartana', b: 'espironolactona', sev: 'moderada', desc: 'Risco de aumento do potássio no sangue (hipercalemia).', rec: 'Exames periódicos de potássio costumam ser solicitados.' },
    { a: 'enalapril', b: 'espironolactona', sev: 'moderada', desc: 'Risco de aumento do potássio no sangue (hipercalemia).', rec: 'Exames periódicos de potássio costumam ser solicitados.' },
    { a: 'losartana', b: 'enalapril', sev: 'grave', desc: 'Duplo bloqueio do sistema renina-angiotensina: risco de hipotensão, hipercalemia e lesão renal.', rec: 'Combinação geralmente evitada. Confirme com o médico.' },
    { a: 'sinvastatina', b: 'claritromicina', sev: 'grave', desc: 'Aumenta muito o nível de sinvastatina, com risco de lesão muscular.', rec: 'Procure o médico antes de iniciar o antibiótico.' },
    { a: 'sinvastatina', b: 'anlodipino', sev: 'moderada', desc: 'O anlodipino eleva o nível de sinvastatina; doses altas aumentam o risco muscular.', rec: 'O médico pode limitar a dose de sinvastatina.' },
    { a: 'sinvastatina', b: 'amiodarona', sev: 'moderada', desc: 'Aumenta o risco de dor e lesão muscular.', rec: 'O médico pode limitar a dose de sinvastatina.' },
    { a: 'clopidogrel', b: 'omeprazol', sev: 'moderada', desc: 'O omeprazol pode reduzir a ativação do clopidogrel.', rec: 'Pergunte ao médico sobre outro protetor gástrico.' },
    { a: 'tramadol', b: 'fluoxetina', sev: 'grave', desc: 'Risco de síndrome serotoninérgica e de convulsões.', rec: 'Use apenas com orientação médica.' },
    { a: 'tramadol', b: 'sertralina', sev: 'grave', desc: 'Risco de síndrome serotoninérgica e de convulsões.', rec: 'Use apenas com orientação médica.' },
    { a: 'levotiroxina', b: 'carbonato de calcio', sev: 'leve', desc: 'O cálcio reduz a absorção da levotiroxina.', rec: 'Separe as tomadas em pelo menos 4 horas.' },
    { a: 'levotiroxina', b: 'omeprazol', sev: 'leve', desc: 'Pode reduzir a absorção da levotiroxina.', rec: 'Informe o médico em caso de sintomas de tireoide.' },
    { a: 'glibenclamida', b: 'fluconazol', sev: 'moderada', desc: 'Pode aumentar o risco de hipoglicemia.', rec: 'Monitore a glicemia durante o tratamento.' },
    { a: 'metformina', b: 'hidroclorotiazida', sev: 'leve', desc: 'Diuréticos tiazídicos podem elevar a glicemia.', rec: 'Mantenha o controle glicêmico habitual.' }
  ];

  const REQS = {
    RF01: 'Permitir o cadastro de pacientes',
    RF02: 'Permitir o cadastro de cuidadores',
    RF03: 'Permitir cadastrar, editar e excluir medicamentos',
    RF04: 'Permitir definir horários para cada medicamento',
    RF05: 'Exibir os medicamentos programados para o dia',
    RF06: 'Registrar a confirmação de uma dose tomada',
    RF07: 'Identificar doses atrasadas',
    RF08: 'Permitir vincular pacientes e cuidadores por código',
    RF09: 'Exibir interações conhecidas entre medicamentos cadastrados',
    RF10: 'Exibir o histórico de doses tomadas e não tomadas',
    RF11: 'Permitir cadastrar, editar e excluir receitas médicas',
    RF12: 'Permitir ao paciente definir a permissão do vínculo (consultar ou gerenciar)',
    RF13: 'Permitir ao cuidador gestor gerenciar medicamentos e registrar doses em nome do paciente',
    RF14: 'Permitir ao cuidador cadastrar um paciente assistido',
    RNF01: 'Executar em dispositivos Android compatíveis',
    RNF02: 'Manter as informações após o fechamento do aplicativo',
    RNF03: 'Textos legíveis e navegação compreensível',
    RNF04: 'Mecanismos adequados de proteção dos dados pessoais',
    RN01: 'Cada medicamento pertence a um paciente',
    RN02: 'Cada medicamento pode ter um ou mais horários',
    RN03: 'Dose sem confirmação e com horário ultrapassado é atrasada',
    RN04: 'Um paciente não vincula duas vezes o mesmo cuidador',
    RN05: 'Alertas correspondem às combinações do catálogo',
    RN06: 'Só o paciente ou o cuidador com permissão de gerenciar altera o tratamento',
    RN07: 'Receita com validade ultrapassada é vencida',
    HU01: 'Cadastro de paciente',
    HU02: 'Cadastro de medicamento',
    HU03: 'Confirmação de dose',
    HU04: 'Acompanhamento pelo cuidador',
    HU05: 'Consulta de interações',
    HU06: 'Histórico de doses',
    HU07: 'Receitas médicas',
    HU08: 'Gestão do tratamento pelo cuidador',
    HU09: 'Paciente assistido'
  };

  // Registro de telas: fonte única para o painel, a matriz de rastreabilidade e o fluxo.
  const SCREENS = [
    { id: 'T01', name: 'Boas-vindas', role: 'Entrada', desc: 'Escolha de um perfil salvo no aparelho ou criação de um novo.', refs: ['RF01', 'RF02', 'RNF02'] },
    { id: 'T02', name: 'Cadastro de perfil', role: 'Entrada', desc: 'Cadastro de paciente ou cuidador com validação dos campos obrigatórios.', refs: ['HU01', 'RF01', 'RF02'] },
    { id: 'T03', name: 'Hoje', role: 'Paciente', desc: 'Doses do dia por período, progresso, próxima dose, confirmação e destaque de atrasos.', refs: ['HU03', 'RF05', 'RF06', 'RF07', 'RN03'] },
    { id: 'T04', name: 'Medicamentos', role: 'Paciente / Cuidador', desc: 'Lista dos medicamentos do paciente com horários e acesso à edição. O cuidador gestor também acessa.', refs: ['HU02', 'HU08', 'RF03', 'RF13', 'RN01', 'RN06'] },
    { id: 'T05', name: 'Cadastro de medicamento', role: 'Paciente / Cuidador', desc: 'Inclusão, edição e exclusão de medicamento com um ou mais horários, pelo paciente ou pelo cuidador gestor.', refs: ['HU02', 'HU08', 'RF03', 'RF04', 'RF13', 'RN01', 'RN02', 'RN05', 'RN06'] },
    { id: 'T06', name: 'Interações', role: 'Paciente', desc: 'Combinações do catálogo encontradas entre os medicamentos cadastrados e consulta avulsa.', refs: ['HU05', 'RF09', 'RN05'] },
    { id: 'T07', name: 'Meus cuidadores', role: 'Paciente', desc: 'Código de vínculo, cuidadores vinculados e permissão de cada um: consultar ou gerenciar.', refs: ['RF08', 'RF12', 'RN04', 'RN06'] },
    { id: 'T08', name: 'Perfil e acessibilidade', role: 'Paciente / Cuidador', desc: 'Dados do perfil, tamanho do texto, acesso ao histórico e às receitas e troca de perfil.', refs: ['RNF03', 'RNF04'] },
    { id: 'T09', name: 'Painel do cuidador', role: 'Cuidador', desc: 'Pacientes vinculados com resumo do dia, permissão de cada vínculo e alerta de doses atrasadas.', refs: ['HU04', 'RF07', 'RF12'] },
    { id: 'T10', name: 'Vincular paciente', role: 'Cuidador', desc: 'Vínculo com um paciente a partir do código, sem duplicidade.', refs: ['RF08', 'RN04'] },
    { id: 'T11', name: 'Acompanhamento do paciente', role: 'Cuidador', desc: 'Doses do dia do paciente, com filtros. Com permissão de gerenciar, o cuidador registra doses em nome do paciente.', refs: ['HU04', 'HU08', 'RF05', 'RF06', 'RF07', 'RF13', 'RN03', 'RN06'] },
    { id: 'T12', name: 'Histórico de doses', role: 'Paciente / Cuidador', desc: 'Doses dos últimos 7 dias, tomadas e não tomadas, com adesão e quem registrou cada dose.', refs: ['HU06', 'RF10', 'RN03'] },
    { id: 'T13', name: 'Receitas médicas', role: 'Paciente / Cuidador', desc: 'Receitas do paciente com médico, medicamentos e validade, destacando as vencidas.', refs: ['HU07', 'RF11', 'RN07'] },
    { id: 'T14', name: 'Cadastro de receita', role: 'Paciente / Cuidador', desc: 'Inclusão, edição e exclusão de receita pelo paciente ou pelo cuidador gestor.', refs: ['HU07', 'RF11', 'RN06', 'RN07'] },
    { id: 'T15', name: 'Paciente assistido', role: 'Cuidador', desc: 'Cadastro, pelo cuidador, de um paciente que precisa de ajuda para usar o aplicativo, já vinculado com permissão de gerenciar.', refs: ['HU09', 'RF01', 'RF14', 'RN06'] }
  ];

  const FLOW = [
    ['T01', 'T02', 'Toca em "Criar perfil"'],
    ['T01', 'T03', 'Escolhe um perfil de paciente'],
    ['T01', 'T09', 'Escolhe um perfil de cuidador'],
    ['T02', 'T03', 'Conclui cadastro como paciente'],
    ['T02', 'T09', 'Conclui cadastro como cuidador'],
    ['T03', 'T05', 'Toca em "Adicionar" sem medicamentos'],
    ['T03', 'T06', 'Toca no aviso de interações'],
    ['T04', 'T05', 'Toca em "+" ou em um medicamento'],
    ['T05', 'T04', 'Salva ou exclui o medicamento'],
    ['T05', 'T06', 'Vê a interação detectada ao salvar'],
    ['T09', 'T11', 'Toca em um paciente'],
    ['T09', 'T10', 'Toca em "Vincular paciente"'],
    ['T10', 'T11', 'Vínculo realizado'],
    ['T08', 'T01', 'Toca em "Trocar de perfil"'],
    ['T08', 'T12', 'Toca em "Histórico de doses"'],
    ['T08', 'T13', 'Toca em "Receitas médicas"'],
    ['T13', 'T14', 'Toca em "Nova receita" ou em uma receita'],
    ['T14', 'T13', 'Salva ou exclui a receita'],
    ['T07', 'T07', 'Define a permissão do cuidador: consultar ou gerenciar'],
    ['T11', 'T04', 'Toca em "Medicamentos" (permissão de gerenciar)'],
    ['T11', 'T12', 'Toca em "Histórico"'],
    ['T11', 'T13', 'Toca em "Receitas"'],
    ['T09', 'T15', 'Toca em "Cadastrar paciente assistido"'],
    ['T15', 'T11', 'Conclui o cadastro do paciente assistido'],
    ['Barra', 'T03 · T04 · T06 · T07 · T08', 'Navegação inferior do paciente'],
    ['Barra', 'T09 · T10 · T08', 'Navegação inferior do cuidador']
  ];

  // Roteiro de validação (E3). Os resultados são preenchidos pela equipe durante a sessão real.
  const TASKS = [
    { id: 'V1', text: 'Crie um perfil de paciente com seu nome e data de nascimento.', refs: 'HU01 · T02', ok: 'Perfil criado e tela Hoje exibida.' },
    { id: 'V2', text: 'Cadastre "Losartana 50 mg" para tomar às 08:00 e às 20:00.', refs: 'HU02 · T05', ok: 'Medicamento aparece na lista com os dois horários.' },
    { id: 'V3', text: 'Marque como tomada a dose que já passou do horário.', refs: 'HU03 · T03', ok: 'Dose aparece como tomada, com horário registrado.' },
    { id: 'V4', text: 'Diga quantas doses estão atrasadas hoje.', refs: 'RF07 · T03', ok: 'Participante identifica o número correto sem ajuda.' },
    { id: 'V5', text: 'Como cuidador, vincule a paciente usando o código dela.', refs: 'RF08 · T10', ok: 'Paciente aparece no painel do cuidador.' },
    { id: 'V6', text: 'Como cuidador, encontre as doses atrasadas da paciente.', refs: 'HU04 · T11', ok: 'Participante abre o filtro de atrasadas.' },
    { id: 'V7', text: 'Verifique se algum medicamento da paciente combina mal com outro.', refs: 'HU05 · T06', ok: 'Participante lê a gravidade e a recomendação.' },
    { id: 'V8', text: 'Diga quantas doses você deixou de tomar nos últimos 7 dias.', refs: 'HU06 · T12', ok: 'Participante encontra o histórico e informa o número correto.' },
    { id: 'V9', text: 'Cadastre uma receita da Losartana válida por 6 meses.', refs: 'HU07 · T14', ok: 'Receita aparece na lista como válida, com o medicamento.' },
    { id: 'V10', text: 'Como paciente, permita que sua cuidadora gerencie o tratamento.', refs: 'RF12 · T07', ok: 'Permissão da cuidadora muda para Gerenciar.' },
    { id: 'V11', text: 'Como cuidador, registre a dose atrasada da paciente.', refs: 'HU08 · T11', ok: 'Dose aparece como tomada, registrada pelo cuidador.' },
    { id: 'V12', text: 'Como cuidador, cadastre um paciente que precisa de ajuda para usar o app.', refs: 'HU09 · T15', ok: 'Paciente aparece no painel do cuidador, marcado como assistido.' }
  ];

  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // Dados de exemplo. Doses anteriores ao horário atual já vêm confirmadas, exceto as marcadas como "missed".
  function seed() {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const users = [
      { id: 'u1', role: 'paciente', name: 'Maria Oliveira', birth: '1957-03-14', phone: '(49) 99812-4410', code: 'DD-7KQ4M' },
      { id: 'u2', role: 'paciente', name: 'José Santos', birth: '1953-09-02', phone: '', code: 'DD-3HX9P' },
      { id: 'u3', role: 'cuidador', name: 'Ana Oliveira', birth: '1986-06-21', phone: '(49) 98877-0132', code: '' }
    ];
    const meds = [
      { id: 'm1', patientId: 'u1', name: 'Levotiroxina', dose: '50 mcg', form: 'Comprimido', times: ['06:00'], notes: 'Em jejum, 30 min antes do café.' },
      { id: 'm2', patientId: 'u1', name: 'Metformina', dose: '850 mg', form: 'Comprimido', times: ['07:00', '19:00'], notes: 'Junto com as refeições.' },
      { id: 'm3', patientId: 'u1', name: 'Losartana', dose: '50 mg', form: 'Comprimido', times: ['08:00', '20:00'], notes: '' },
      { id: 'm4', patientId: 'u1', name: 'AAS', dose: '100 mg', form: 'Comprimido', times: ['12:00'], notes: 'Após o almoço.' },
      { id: 'm5', patientId: 'u1', name: 'Ibuprofeno', dose: '400 mg', form: 'Comprimido', times: ['06:00', '14:00', '22:00'], notes: 'Por 5 dias, para dor no joelho.' },
      { id: 'm6', patientId: 'u1', name: 'Sinvastatina', dose: '20 mg', form: 'Comprimido', times: ['21:00'], notes: '' },
      { id: 'm7', patientId: 'u2', name: 'Omeprazol', dose: '20 mg', form: 'Cápsula', times: ['07:00'], notes: 'Em jejum.' },
      { id: 'm8', patientId: 'u2', name: 'Anlodipino', dose: '5 mg', form: 'Comprimido', times: ['08:00'], notes: '' },
      { id: 'm9', patientId: 'u2', name: 'Varfarina', dose: '5 mg', form: 'Comprimido', times: ['18:00'], notes: 'Controle de INR mensal.' },
      { id: 'm10', patientId: 'u2', name: 'Sinvastatina', dose: '20 mg', form: 'Comprimido', times: ['21:00'], notes: '' }
    ];
    const missed = { 'm3@08:00': 1, 'm5@14:00': 1, 'm8@08:00': 1 };
    const date = ymd(now);
    const dayOff = function (k) { const d = new Date(now); d.setDate(d.getDate() + k); return ymd(d); };
    meds.forEach(function (m) { m.since = dayOff(-30); });
    const logs = [];
    let n = 0;
    // Hoje e os 6 dias anteriores; nos dias passados algumas doses ficam sem registro para o histórico.
    for (let k = 0; k < 7; k++) {
      const day = dayOff(-k);
      meds.forEach(function (m) {
        m.times.forEach(function (t) {
          const tm = +t.slice(0, 2) * 60 + +t.slice(3);
          const skip = k === 0 ? (tm >= nowMin || missed[m.id + '@' + t]) : (n * 7 + k) % 11 === 0;
          n++;
          if (skip) return;
          const taken = k === 0 ? Math.min(tm + 3 + (n * 7) % 14, nowMin) : Math.min(tm + 3 + (n * 7) % 14, 1439);
          // A cuidadora registra a Metformina da Maria (gestão pelo cuidador).
          logs.push({ id: 'l' + n, medId: m.id, patientId: m.patientId, date: day, time: t, takenAt: day + 'T' + pad(Math.floor(taken / 60)) + ':' + pad(taken % 60), by: m.id === 'm2' ? 'u3' : m.patientId });
        });
      });
    }
    const rx = [
      { id: 'r1', patientId: 'u1', doctor: 'Dra. Carla Menezes', crm: 'CRM-SC 12345', issued: dayOff(-40), validUntil: dayOff(140), medIds: ['m2', 'm3'], notes: 'Uso contínuo. Retorno em 6 meses.' },
      { id: 'r2', patientId: 'u1', doctor: 'Dr. Paulo Reis', crm: 'CRM-SC 23456', issued: dayOff(-172), validUntil: dayOff(8), medIds: ['m6'], notes: '' },
      { id: 'r3', patientId: 'u2', doctor: 'Dra. Helena Duarte', crm: 'CRM-SC 34567', issued: dayOff(-185), validUntil: dayOff(-5), medIds: ['m9'], notes: 'Controle de INR mensal.' }
    ];
    return {
      v: 2,
      users: users,
      meds: meds,
      logs: logs,
      rx: rx,
      // perm: 'consultar' (só vê) ou 'gerenciar' (altera o tratamento e registra doses).
      links: [{ patientId: 'u1', caregiverId: 'u3', since: date, perm: 'gerenciar' }, { patientId: 'u2', caregiverId: 'u3', since: date, perm: 'consultar' }],
      sessionId: null,
      fontScale: 1,
      seq: 100
    };
  }

  return { MEDS: MEDS, INTERACTIONS: INTERACTIONS, REQS: REQS, SCREENS: SCREENS, FLOW: FLOW, TASKS: TASKS, seed: seed, ymd: ymd, pad: pad };
})();
