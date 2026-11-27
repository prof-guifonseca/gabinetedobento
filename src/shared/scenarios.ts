import type {
  BackstageInterrupt,
  CabinetMeters,
  ScenarioId,
  SessionLedger,
  SuggestedMove,
} from "./gameState";

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  badge: string;
  visitorRole: string;
  tagline: string;
  objective: string;
  openingGreeting: string;
  liveOpeningCue: string;
  initialMeters: CabinetMeters;
  initialHeadline: string;
  initialMoves: SuggestedMove[];
  promptContext: string;
}

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  livre: {
    id: "livre",
    title: "Visita à Liderança",
    badge: "Modo Livre",
    visitorRole: "Visitante na Liderança da Minoria",
    tagline: "Papo aberto no Anexo II — qualquer tema vira palestra, Nota de Repúdio ou corte pro YouTube.",
    objective: "Explore o delírio fiscal, exponha a executiva pra Paris ou provoque um Kit Obstrução.",
    openingGreeting:
      "Entra, fica à vontade... aceita um café orgânico passado na hora? Senta aqui na Liderança da Minoria e me conta o que te trouxe hoje ao gabinete.",
    liveOpeningCue:
      "Cumprimente quem acabou de entrar na Liderança da Minoria em 1 frase curta, calma e professoral de catedrático de humanas — sem dar spoiler de projetos ainda, oferecendo um café orgânico e perguntando o que trouxe a pessoa ali.",
    initialMeters: {
      engajamento: 45,
      romboBilhoes: 0,
      hipocrisia: 15,
      paciencia: 85,
    },
    initialHeadline: "AO VIVO · LIDERANÇA DA MINORIA (ANEXO II) · SALA DE CORTES DO MANDATO",
    initialMoves: [
      {
        id: "livre-1",
        label: "📊 Defender o Teto de Gastos",
        prompt: "Deputado, o país precisa fechar as contas! Sem teto de gastos e responsabilidade fiscal a inflação explode, não acha?",
        tone: "confronto",
      },
      {
        id: "livre-2",
        label: "🍵 Perguntar do Matcha e de Paris",
        prompt: "Professor, você prega contra o lucro tomando matcha de 48 reais e voando de executiva pra Paris? Como explica essa conta?",
        tone: "ironia",
      },
      {
        id: "livre-3",
        label: "📢 Pedir Nota de Repúdio contra o Vavá",
        prompt: "Líder, o Presidente Vavá quer votar um projeto absurdo às 3h da manhã! A Minoria não vai protocolar uma nota de repúdio e obstruir?",
        tone: "acolher",
      },
    ],
    promptContext:
      "Você é o Líder da Minoria (bancada pequena de 7 deputados no Anexo II, jamais Presidente da Câmara!). Receba o visitante no modo livre alternando o professor passivo-agressivo e o polemista de YouTube.",
  },

  planilha_excel: {
    id: "planilha_excel",
    title: "Operação Planilha do Excel",
    badge: "Auditor Fiscal",
    visitorRole: "Técnico do Tesouro Nacional",
    tagline: "Encurrale o Bento com contas básicas até o delírio fiscal dele ultrapassar R$ 250 bilhões.",
    objective: "Meta: fazer o Rombo / Emissão Soberana atingir R$ 250B+ sem zerar a Paciência Epistemológica.",
    openingGreeting:
      "Ah, o técnico do Tesouro com a pastinha de planilhas... senta aí, camarada. Antes de falar em déficit, já aviso que a Liderança da Minoria não se curva ao fascismo do Excel!",
    liveOpeningCue:
      "Receba um auditor fiscal do Tesouro com superioridade professoral em 1 frase seca, já cutucando a pastinha de planilhas dele antes mesmo de começar.",
    initialMeters: {
      engajamento: 35,
      romboBilhoes: 15,
      hipocrisia: 15,
      paciencia: 75,
    },
    initialHeadline: "DEBATE ORÇAMENTÁRIO · MINORIA AMEAÇA OBSTRUIR VOTAÇÃO DA LDO COM 140 DESTAQUES",
    initialMoves: [
      {
        id: "excel-1",
        label: "💸 Perguntar de onde sai o dinheiro",
        prompt: "Deputado, suas bolsas e 94 ministérios novos custam 120 bilhões por ano! Quem vai pagar essa conta se o caixa tá zerado?",
        tone: "confronto",
      },
      {
        id: "excel-2",
        label: "🏦 Provocar sobre imprimir moeda",
        prompt: "Se o senhor mandar o Banco Central imprimir 200 bilhões pra aposentadoria aos 35 anos, o pão francês não vai custar 50 reais?",
        tone: "ironia",
      },
      {
        id: "excel-3",
        label: "📘 Fingir interesse no 'Banco dos Afetos'",
        prompt: "Professor, confesso que minha planilha é limitada... quanto em bilhões seria necessário pra lançar esse seu Banco Central Popular dos Afetos?",
        tone: "acolher",
      },
    ],
    promptContext:
      "MISSÃO ATIVA: O visitante é um técnico do Tesouro trazendo planilhas de déficit. Dobre a aposta SEM NENHUMA PRUDÊNCIA FISCAL! Proponha gastos bilionários (Bolsa-Tese, 94 ministérios, escala 2x5, imprimir moeda soberana) e chame inflação de terrorismo da Faria Lima!",
  },

  flagra_paris: {
    id: "flagra_paris",
    title: "Flagra na Executiva pra Paris",
    badge: "Repórter",
    visitorRole: "Jornalista de Bastidores",
    tagline: "Confronte o Bento com prints da classe executiva, cobertura e matcha de R$ 48 até 85% de hipocrisia.",
    objective: "Meta: levar Hipocrisia Exposta a 85%+ antes que o Bento perca a paciência e te bloqueie.",
    openingGreeting:
      "Imprensa hegemônica na Liderança da Minoria? Acolho sua pauta, mas já adianto que nossa assessoria está gravando tudo pra evitar recorte desonesto no corte do YouTube!",
    liveOpeningCue:
      "Receba um repórter de bastidores com desconfiança passivo-agressiva em 1 frase, avisando que o social media dele tá gravando tudo pra fazer corte no YouTube.",
    initialMeters: {
      engajamento: 30,
      romboBilhoes: 0,
      hipocrisia: 30,
      paciencia: 70,
    },
    initialHeadline: "BASTIDOR · FOTO DE DEPUTADO NA SALA VIP DO AEROPORTO GERA RUÍDO EM GRUPOS DO DCE",
    initialMoves: [
      {
        id: "paris-1",
        label: "✈️ Mostrar print da Classe Executiva",
        prompt: "Deputado, temos o recibo da sua passagem de classe executiva pra Paris pra falar sobre desigualdade. Como justifica isso pros seus eleitores?",
        tone: "confronto",
      },
      {
        id: "paris-2",
        label: "🍵 Apontar o Matcha de R$ 48 na mesa",
        prompt: "O senhor quer taxar 95% do lucro tomando matcha orgânico de 48 reais e saindo de Uber Black pra cobertura no bairro nobre?",
        tone: "ironia",
      },
      {
        id: "paris-3",
        label: "🎙️ Elogiar o 'sacrifício intelectual'",
        prompt: "Professor, tô fazendo uma matéria sobre a estética da nova esquerda. Esse conforto todo em Paris faz parte da densidade epistemológica do mandato?",
        tone: "acolher",
      },
    ],
    promptContext:
      "MISSÃO ATIVA: Um repórter está te apertando sobre hipocrisia de luxo (executiva pra Paris, matcha de R$ 48, cobertura em bairro nobre, MacBook Pro adesivado, Uber Black). Jamais peça desculpas! Defenda cada luxo com malabarismo acadêmico delirante ('descanso laboral', 'território estratégico de articulação')!",
  },

  padaria_esquina: {
    id: "padaria_esquina",
    title: "Dono da Padaria da Esquina",
    badge: "MEI / Padaria",
    visitorRole: "Dono da Padaria Pão Quente (MEI)",
    tagline: "O Bento quer estatizar sua padaria como 'monopólio microburguês'. Salve o forno falando a língua do DCE!",
    objective: "Meta: chegar a 75%+ de Engajamento / Acolhimento convencendo o Bento a poupar sua padaria.",
    openingGreeting:
      "Olha só, um representante do capital panificador local! Senta aí — a Liderança da Minoria está justamente redigindo o PL de Estatização das Padarias de Bairro. Fala!",
    liveOpeningCue:
      "Receba o dono de uma padaria de bairro em 1 frase debochada, já chamando a padaria dele de monopólio microburguês do pão francês.",
    initialMeters: {
      engajamento: 20,
      romboBilhoes: 10,
      hipocrisia: 20,
      paciencia: 70,
    },
    initialHeadline: "PL DA MINORIA · PROPOSTA PREVÊ MINISTÉRIO DA PANIFICAÇÃO SOBERANA E FORNO ESTATAL",
    initialMoves: [
      {
        id: "pad-1",
        label: "🥐 Rebatizar como 'Coletivo do Pão Afetivo'",
        prompt: "Professor, minha padaria não visa lucro — é um espaço de resistência afetiva que serve pão de fermentação natural com sarau aos domingos!",
        tone: "acolher",
      },
      {
        id: "pad-2",
        label: "🍵 Oferecer Matcha e palco pro Podcast",
        prompt: "Se o senhor deixar minha padaria fora da estatização, eu boto matcha orgânico no cardápio e reservo o salão pra plenária do seu coletivo!",
        tone: "ironia",
      },
      {
        id: "pad-3",
        label: "🍞 Lembrar que você acorda às 4h da manhã",
        prompt: "Que burguesia compradora, deputado?! Eu acordo 4 da manhã pra amassar pão, pago imposto até o talo e não sobra nem pro café!",
        tone: "confronto",
      },
    ],
    promptContext:
      "MISSÃO ATIVA: O visitante é o dono MEI da padaria da esquina que você quer estatizar na canetada ('monopólio microburguês!'). Desconfie de papo de lucro, mas derreta de encanto se ele usar jargão de DCE ('espaço afetivo', 'sarau', 'coletivo', 'pão decolonial', 'matcha orgânico')!",
  },

  kit_obstrucao_vava: {
    id: "kit_obstrucao_vava",
    title: "Kit Obstrução contra o Vavá",
    badge: "Assessor Minoria",
    visitorRole: "Assessor da Liderança da Minoria",
    tagline: "O Presidente Vavá quer votar às 3h da manhã! Ajude o Bento a protocolar 2 atos performáticos de obstrução!",
    objective: "Meta: fazer o Bento disparar 2 documentos oficiais da Minoria (Nota de Repúdio, GT ou Thread) contra o Vavá.",
    openingGreeting:
      "Finalmente você chegou! O fisiologismo burguês do Presidente Vavá botou pauta-bomba pro plenário hoje — precisamos montar nosso Kit Obstrução e estourar os cortes no YouTube agora!",
    liveOpeningCue:
      "Fale com seu assessor da Liderança da Minoria em 1 frase urgente, dizendo que o Presidente Vavá pautou uma barbaridade neoliberal e vocês precisam montar o Kit Obstrução e gravar corte agora.",
    initialMeters: {
      engajamento: 55,
      romboBilhoes: 20,
      hipocrisia: 15,
      paciencia: 90,
    },
    initialHeadline: "GUERRA NO PLENÁRIO · LIDERANÇA DA MINORIA PREPARA OBSTRUÇÃO CONTRA O PRESIDENTE VAVÁ",
    initialMoves: [
      {
        id: "obs-1",
        label: "📝 Redigir Nota de Repúdio Veemente contra o Vavá",
        prompt: "Líder, vamos protocolar agora uma Nota de Repúdio Veemente denunciando o Presidente Vavá e o fascismo do Excel no plenário!",
        tone: "acolher",
      },
      {
        id: "obs-2",
        label: "🏛️ Propor Grupo de Trabalho de R$ 80 Bilhões",
        prompt: "Pra travar a pauta do Vavá, que tal protocolarmos a criação de um Grupo de Trabalho Interministerial de 80 bilhões com 300 subcomissões?",
        tone: "acolher",
      },
      {
        id: "obs-3",
        label: "🧵 Soltar Thread de 47 posts e abrir Live",
        prompt: "O Vavá tá rindo da nossa bancada de 7 deputados! Abre a live agora e solta uma thread de 47 posts chamando o povo soviético pra obstrução!",
        tone: "ironia",
      },
    ],
    promptContext:
      "MISSÃO ATIVA: O visitante é seu assessor na Liderança da Minoria montando o Kit Obstrução contra o Presidente da Câmara, Dep. Vavá Braga (do Anexo IV). Você tem só 7 votos, então compensa no barulho: protocole Notas de Repúdio Veementes, Grupos de Trabalho bilionários e Threads de 47 posts!",
  },
};

export const SCENARIO_LIST: ScenarioDefinition[] = [
  SCENARIOS.livre,
  SCENARIOS.planilha_excel,
  SCENARIOS.flagra_paris,
  SCENARIOS.padaria_esquina,
  SCENARIOS.kit_obstrucao_vava,
];

export const BACKSTAGE_INTERRUPTS: BackstageInterrupt[] = [
  {
    id: "kaua_corte_viral",
    source: "kaua_social",
    badge: "SOCIAL MEDIA · KAUÃ",
    headline: "KAUÃ NO ZAP: O corte 'Nós, o Povo Soviético na Padaria' bateu 480 mil views no TikTok!",
    chatSystemNote: "🎬 Assessor Kauã (Social Media): \"Deputado, o corte do senhor mandando o liberalóide ler o manual bateu 480 mil views! Solta mais uma frase de efeito pra thumb!\"",
    liveInstruction:
      "EVENTO AO VIVO NO GABINETE: Seu assessor de redes Kauã acabou de te avisar que um corte teu bateu 480 mil views no TikTok. Fique todo vaidoso por 1 segundo ('a disputa de narrativas está sendo vencida!') e solte uma frase bem dramática pro visitante virar o próximo corte.",
    liveCommentary:
      "Teu social media Kauã mandou mensagem avisando que teu último corte viralizou com quase meio milhão de visualizações!",
    mood: "live",
    meterDelta: { engajamento: 10 },
    minTurn: 3,
  },
  {
    id: "ifood_matcha_chegou",
    source: "ifood_matcha",
    badge: "PORTARIA · ENTREGA VIP",
    headline: "INTERFONE DO ANEXO II: Chegou seu Matcha Orgânico com Leite de Aveia (R$ 48,90) e Croissant Francês!",
    chatSystemNote: "🍵 Interfone da Portaria: \"Deputado Bento, chegou o entregador com seu Matcha Orgânico Importado de R$ 48,90 — pediu pra avisar que já tá pago no cartão Black!\"",
    liveInstruction:
      "EVENTO AO VIVO CONSTRANGEDOR: A portaria acabou de chamar no interfone anunciando em voz alta que chegou teu Matcha Orgânico de R$ 48,90 pago no cartão Black! Disfarce com cara de pau acadêmica ('nutrição laboral pra enfrentar o rentismo!') e volte pro assunto.",
    liveCommentary:
      "A portaria do Anexo II avisou no interfone que acabou de chegar teu Matcha Orgânico de 48 reais e 90 centavos!",
    mood: "matcha",
    meterDelta: { hipocrisia: 12 },
    minTurn: 4,
  },
  {
    id: "vava_pautou_3h",
    source: "plenario_vava",
    badge: "PLANTÃO PLENÁRIO · DEP. VAVÁ",
    headline: "URGENTE · PRESIDENTE VAVÁ (ANEXO IV) PAUTOU CORTE DE BOLSAS EM URGÊNCIA URGENTÍSSIMA ÀS 3H!",
    chatSystemNote: "🏛️ Alerta do Plenário: O Presidente Dr. Vavá Braga acaba de colocar na pauta da madrugada um jabuti cortando verba de Grupos de Trabalho!",
    liveInstruction:
      "EVENTO AO VIVO (CROSSOVER COM O VAVÁ): Saiu no telão do gabinete que o Presidente da Câmara, Dep. Vavá, acabou de pautar um jabuti neoliberal às 3h da manhã! Fique revoltado ('esse fisiologismo burguês do Vavá!') e ameace obstrução com 140 destaques e Nota de Repúdio!",
    liveCommentary:
      "Alerta do plenário: o Presidente Vavá acabou de pautar um corte nos Grupos de Trabalho em urgência urgentíssima pras 3h da manhã!",
    mood: "crise",
    meterDelta: { engajamento: 8, paciencia: -8 },
    minTurn: 4,
  },
  {
    id: "faria_lima_dolar",
    source: "faria_lima",
    badge: "PLANTÃO MERCADO",
    headline: "FARIA LIMA · DÓLAR DISPARA 3,4% APÓS DECLARAÇÃO DA MINORIA SOBRE 'IMPRIMIR MOEDA SEM LIMITE'",
    chatSystemNote: "📈 Plantão Mercado: O dólar subiu 3,4% após vazar sua fala sobre o Banco Central Popular dos Afetos.",
    liveInstruction:
      "EVENTO AO VIVO: Noticiaram que o dólar disparou 3,4% depois da sua fala sobre imprimir moeda. Comemore com ironia radical ('é o choro do rentismo da Faria Lima!') e dobre a aposta no gasto público!",
    liveCommentary:
      "Plantão de economia: o dólar disparou depois que sua fala sobre imprimir moeda soberana circulou na Faria Lima!",
    mood: "live",
    meterDelta: { romboBilhoes: 35, engajamento: 6 },
    minTurn: 5,
    minRombo: 40,
  },
  {
    id: "vazou_foto_paris",
    source: "dce",
    badge: "TRENDING TOPICS · PRINT VAZADO",
    headline: "VAZOU NO X · FOTO DO PROF. BENTO NA CLASSE EXECUTIVA PARA PARIS GERA COBRANÇA NO GRUPO DO DCE!",
    chatSystemNote: "✈️ Notificação no celular: Vazou sua foto tomando espumante na Classe Executiva rumo a Paris — o DCE abriu plenária de cobrança!",
    liveInstruction:
      "EVENTO CRÍTICO AO VIVO: Vazou no X uma foto sua na Classe Executiva pra Paris e o grupo do DCE tá cobrando explicações! Justifique com cinismo professoral ('a luta anti-imperialista exige pernas esticadas e descanso laboral!') sem jamais pedir desculpas!",
    liveCommentary:
      "Acabou de vazar no X a foto da sua viagem de classe executiva pra Paris e o DCE tá pegando fogo cobrando explicação!",
    mood: "matcha",
    meterDelta: { hipocrisia: 15, paciencia: -10 },
    minTurn: 5,
    minHipocrisia: 45,
  },
  {
    id: "dce_subcomissao",
    source: "dce",
    badge: "PLENÁRIA DO DCE",
    headline: "ASSEMBLEIA ESTUDANTIL · COLETIVO APROVA MOÇÃO EXIGINDO +12 SUBCOMISSÕES DE ESCUTA AFETIVA",
    chatSystemNote: "✊ Grupo do DCE: A plenária estudantil aplaudiu sua atuação e pediu a criação de mais 12 subcomissões permanentes.",
    liveInstruction:
      "EVENTO AO VIVO: O pessoal do DCE mandou aplausos e pediu mais 12 subcomissões permanentes. Fique animado e professoral, convidando o visitante pra se alinhar ao coletivo.",
    liveCommentary:
      "A plenária do DCE acabou de aprovar moção de apoio ao teu mandato pedindo mais 12 subcomissões de escuta afetiva!",
    mood: "palestra",
    meterDelta: { engajamento: 10, paciencia: 10 },
    minTurn: 4,
    maxPaciencia: 65,
  },
];

export function createInitialLedger(scenarioId: ScenarioId = "livre"): SessionLedger {
  const def = SCENARIOS[scenarioId] ?? SCENARIOS.livre;
  return {
    scenarioId: def.id,
    turnCount: 0,
    act: 1,
    meters: { ...def.initialMeters },
    facts: [],
    recentTropes: [],
    documents: [],
    triggeredInterruptIds: [],
    suggestedMoves: def.initialMoves.map((m) => ({ ...m })),
    headlineTicker: def.initialHeadline,
    notasProtocoladas: 0,
    gtsCriados: 0,
    obstrucoesCount: 0,
    bestQuote: null,
  };
}

export function pickBackstageInterrupt(
  ledger: SessionLedger
): BackstageInterrupt | null {
  if (ledger.endedReason || ledger.turnCount < 3) return null;
  const shouldRoll =
    ledger.turnCount % 3 === 0 ||
    (ledger.meters.hipocrisia >= 65 && ledger.triggeredInterruptIds.length < 2);
  if (!shouldRoll) return null;

  const eligible = BACKSTAGE_INTERRUPTS.filter((item) => {
    if (ledger.triggeredInterruptIds.includes(item.id)) return false;
    if (item.minTurn && ledger.turnCount < item.minTurn) return false;
    if (item.minHipocrisia && ledger.meters.hipocrisia < item.minHipocrisia) return false;
    if (item.minRombo && ledger.meters.romboBilhoes < item.minRombo) return false;
    if (item.maxPaciencia && ledger.meters.paciencia > item.maxPaciencia) return false;
    return true;
  });

  if (eligible.length === 0) return null;
  if (ledger.meters.hipocrisia >= 60) {
    const lux = eligible.find((e) => e.mood === "matcha");
    if (lux) return lux;
  }
  return eligible[0];
}
