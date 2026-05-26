/**
 * SNP Database — правильна орієнтація стренду
 *
 * MyHeritage звітує ЗАВЖДИ на + (forward) стренді геному (Build 37).
 * Багато генів розташовані на - (minus) стренді, тому їх алелі
 * потрібно комплементувати:
 *   A <-> T
 *   G <-> C
 *
 * Для кожного SNP вказано:
 *   ref   — референсний алель на + стренді (=норма)
 *   risk  — ризиковий/варіантний алель на + стренді
 *
 * Приклад MTHFR C677T (rs1801133):
 *   Ген на - стренді. Мутація C→T на кодуючому стренді.
 *   На + стренді: G (норма) та A (мутація).
 *   MyHeritage AA = гомозиготний C677T (ТТ на кодуючому) — НЕ норма!
 */

export const SNP_DB = {

  // ═══════════════════════════════════════════════════
  // ФОЛАТНИЙ ЦИКЛ
  // ═══════════════════════════════════════════════════

  rs1801133: {
    gene: 'MTHFR', variant: 'C677T',
    category: 'folate',
    ref: 'G', risk: 'A',       // ген на - стренді; G=нормал.C, A=мутант.T
    impact: {
      normal:     { label: 'Норма (CC)',          severity: 0, color: 'green' },
      het:        { label: 'Гетерозиготний (CT)', severity: 1, color: 'amber' },
      hom_risk:   { label: 'Гомозиготний (TT)',   severity: 2, color: 'red'   },
    },
    description: 'Термолабільний варіант MTHFR. Знижує активність ферменту на ~30% (гет) або ~60-70% (гом).',
    effect: 'Підвищений гомоцистеїн, знижене метилювання, менше активного фолату.',
    recs: ['5-MTHF (активний фолат) замість фолієвої кислоти', 'Метилкобаламін (B12)', 'Піридоксал-5-фосфат (B6)', 'Контроль гомоцистеїну крові'],
  },

  rs1801131: {
    gene: 'MTHFR', variant: 'A1298C',
    category: 'folate',
    ref: 'T', risk: 'G',       // ген на - стренді; T=нормал.A, G=мутант.C
    impact: {
      normal:   { label: 'Норма (AA)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (AC)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (CC)',   severity: 2, color: 'red'   },
    },
    description: 'Другий варіант MTHFR. Менш виражений ефект ніж C677T, але у поєднанні з ним (компаунд-гетерозиготний) дає значний клінічний ефект.',
    effect: 'Знижує активність MTHFR через інший механізм. Компаунд C677T/A1298C ≈ гомозиготному C677T.',
    recs: ['5-MTHF', 'Рибофлавін (B2) — кофактор MTHFR', 'Особливо важливо при C677T+A1298C'],
  },

  rs1805087: {
    gene: 'MTR', variant: 'A2756G',
    category: 'folate',
    ref: 'A', risk: 'G',       // ген на + стренді; A=норма, G=мутант
    impact: {
      normal:   { label: 'Норма (AA)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (AG)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (GG)',   severity: 2, color: 'red'   },
    },
    description: 'Метіонін-синтаза (MTR) — фермент що переробляє гомоцистеїн → метіонін з участю B12 і фолату.',
    effect: 'GG знижує активність MTR. Гомоцистеїн зростає. Потреба в B12 підвищена.',
    recs: ['Метилкобаламін (активний B12)', 'Контроль B12 в крові', '5-MTHF'],
  },

  rs1801394: {
    gene: 'MTRR', variant: 'A66G',
    category: 'folate',
    ref: 'A', risk: 'G',       // ген на + стренді
    impact: {
      normal:   { label: 'Норма (AA)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (AG)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (GG)',   severity: 2, color: 'red'   },
    },
    description: 'MTRR реактивує MTR відновлюючи її кофактор (B12). Без нормального MTRR — MTR поступово втрачає активність.',
    effect: 'AG/GG при наявному MTR A2756G = подвійне ураження одного шляху. Гомоцистеїн значно зростає.',
    recs: ['Метилкобаламін', 'Рибофлавін (B2)', 'Цинк'],
  },

  rs1802059: {
    gene: 'MTRR', variant: 'додатковий',
    category: 'folate',
    ref: 'A', risk: 'G',
    impact: {
      normal:   { label: 'Норма',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний',   severity: 1, color: 'amber' },
    },
    description: 'Додатковий варіант MTRR. Враховується в сукупності з основним A66G.',
    effect: 'Помірний вплив на активність MTRR.',
    recs: ['Метилкобаламін'],
  },

  rs1051266: {
    gene: 'RFC1 / SLC19A1', variant: 'G80A',
    category: 'folate',
    ref: 'G', risk: 'A',       // на + стренді; MyHeritage може звітувати T замість A (rev-comp)
    // Увага: деякі платформи звітують комплемент. Якщо бачимо TT — це теж варіант.
    altRisk: 'T',              // комплементарний алель що також означає ризик
    impact: {
      normal:   { label: 'Норма (GG)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (GA)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (AA)',   severity: 2, color: 'red'   },
    },
    description: 'RFC1 — основний транспортер фолату з крові всередину клітин. A80 знижує транспорт.',
    effect: 'Менше фолату потрапляє в клітини навіть при достатньому рівні в крові.',
    recs: ['Збільшена доза 5-MTHF', 'Фолінова кислота (leucovorin) краще проникає', 'Контроль фолату в еритроцитах (не тільки в сироватці)'],
  },

  rs234706: {
    gene: 'CBS', variant: 'C699T',
    category: 'folate',
    ref: 'G', risk: 'A',       // ген на - стренді; G=норма(C), A=варіант(T)
    impact: {
      normal:   { label: 'Норма',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний',   severity: 1, color: 'amber' },
    },
    description: 'CBS (цистатіонін-β-синтаза) переробляє гомоцистеїн → цистатіонін (B6-залежний шлях).',
    effect: 'Варіант C699T зазвичай підвищує активність CBS. Може прискорити виведення гомоцистеїну.',
    recs: ['Піридоксин або P5P (B6) — кофактор CBS'],
  },

  rs2851391: {
    gene: 'CBS', variant: 'rs2851391',
    category: 'folate',
    ref: 'C', risk: 'T',
    impact: {
      normal:   { label: 'Норма (CC)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (CT)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (TT)',   severity: 1, color: 'amber' },
    },
    description: 'Додатковий маркер CBS. Вплив на транссульфурування.',
    effect: 'Помірний вплив. Важливо при сукупності з іншими CBS варіантами.',
    recs: ['B6 (P5P)', 'Молібден (кофактор наступних ферментів)'],
  },

  rs3733890: {
    gene: 'BHMT', variant: 'R239Q',
    category: 'folate',
    ref: 'G', risk: 'A',
    impact: {
      normal:   { label: 'Норма (GG)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (GA)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (AA)',   severity: 2, color: 'red'   },
    },
    description: 'BHMT — альтернативний шлях ремонтування гомоцистеїну → метіонін через бетаїн (не залежить від фолату і B12).',
    effect: 'Варіант знижує цей альтернативний шлях. Особливо важливий коли основний шлях (MTR) порушений.',
    recs: ['Бетаїн (TMG — триметилгліцин)', 'Холін'],
  },

  rs617219: {
    gene: 'BHMT', variant: 'BHMT-08',
    category: 'folate',
    ref: 'A', risk: 'C',
    impact: {
      normal:   { label: 'Норма (AA)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (AC)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (CC)',   severity: 1, color: 'amber' },
    },
    description: 'Другий маркер BHMT.',
    effect: 'Помірний вплив на BHMT активність.',
    recs: ['Бетаїн (TMG)'],
  },

  rs4680: {
    gene: 'COMT', variant: 'V158M',
    category: 'folate',
    ref: 'G', risk: 'A',       // G=Val(швидкий), A=Met(повільний)
    impact: {
      normal:   { label: 'Швидкий (GG/Val)',       severity: 0, color: 'green' },
      het:      { label: 'Збалансований (AG/Val-Met)', severity: 0, color: 'blue'  },
      hom_risk: { label: 'Повільний (AA/Met)',      severity: 1, color: 'amber' },
    },
    description: 'COMT розщеплює катехоламіни (дофамін, адреналін) і використовує SAM як донор метильних груп.',
    effect: 'AA (Met/Met): повільне розщеплення дофаміну — краща концентрація, але вища тривожність при стресі. Також споживає більше SAM → конкурує з іншими метилюванням.',
    recs: ['Магній (кофактор COMT)', 'Помірне споживання катехоламінових продуктів при AA'],
  },

  rs7946: {
    gene: 'PEMT', variant: 'V175M',
    category: 'folate',
    ref: 'C', risk: 'T',
    impact: {
      normal:   { label: 'Норма (CC)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (CT)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (TT)',   severity: 2, color: 'red'   },
    },
    description: 'PEMT синтезує фосфатидилхолін використовуючи SAM. TT знижує PEMT активність.',
    effect: 'Менше фосфатидилхоліну (важливий для печінки, мозку). Менше навантаження на SAM — парадоксально може бути трохи "корисним" при дефіциті метилювання.',
    recs: ['Холін', 'Лецитин', 'Яйця (багаті холіном)'],
  },

  rs1801198: {
    gene: 'TCN2', variant: 'C776G',
    category: 'folate',
    ref: 'C', risk: 'G',
    impact: {
      normal:   { label: 'Норма (CC)',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний (CG)', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний (GG)',   severity: 2, color: 'red'   },
    },
    description: 'Транскобаламін II (TCN2) — транспортний білок що доставляє B12 з крові в клітини.',
    effect: 'G алель знижує ефективність транспорту. Рівень B12 в крові може бути нормальним, але в клітинах — низьким.',
    recs: ['Метилкобаламін (краще проникає)', 'Контроль внутрішньоклітинного B12 (holo-TC тест)'],
  },

  rs2236225: {
    gene: 'MTHFD1', variant: 'G1958A',
    category: 'folate',
    ref: 'C', risk: 'T',       // ген на - стренді
    impact: {
      normal:   { label: 'Норма',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний',   severity: 2, color: 'red'   },
    },
    description: 'MTHFD1 конвертує форміл-ТГФ → метилен-ТГФ → метил-ТГФ. Важливий для de novo синтезу пуринів.',
    effect: 'Варіант знижує ефективність конвертації фолатних форм.',
    recs: ['Активний фолат (5-MTHF або фолінова кислота)'],
  },

  rs1979277: {
    gene: 'SHMT1', variant: 'C1420T',
    category: 'folate',
    ref: 'G', risk: 'A',       // ген на - стренді
    impact: {
      normal:   { label: 'Норма',          severity: 0, color: 'green' },
      het:      { label: 'Гетерозиготний', severity: 1, color: 'amber' },
      hom_risk: { label: 'Гомозиготний',   severity: 1, color: 'amber' },
    },
    description: 'SHMT конвертує серин + ТГФ → гліцин + метилен-ТГФ. Зв\'язує амінокислотний обмін з фолатним циклом.',
    effect: 'Помірний вплив на забезпечення метилен-ТГФ.',
    recs: ['Гліцин', 'Серин'],
  },

  // ═══════════════════════════════════════════════════
  // ЗОВНІШНІСТЬ
  // ═══════════════════════════════════════════════════

  rs12913832: {
    gene: 'HERC2/OCA2', variant: 'колір очей (головний)',
    category: 'traits',
    ref: 'A', risk: 'G',       // A=блакитні, G=карі
    impact: {
      normal:   { label: 'Блакитні очі (AA)',    severity: 0, color: 'blue'  },
      het:      { label: 'Зелені/горіхові (AG)', severity: 0, color: 'green' },
      hom_risk: { label: 'Карі очі (GG)',        severity: 0, color: 'brown' },
    },
    description: 'Головний ген кольору очей. Визначає ~75% варіабельності кольору.',
    effect: 'GG = карі. AG = зелені/горіхові. AA = блакитні/сірі.',
    recs: [],
  },

  rs1800407: {
    gene: 'OCA2', variant: 'зелені/горіхові модифікатор',
    category: 'traits',
    ref: 'C', risk: 'T',
    impact: {
      normal:   { label: 'Без ефекту (CC)',        severity: 0, color: 'green' },
      het:      { label: 'Зелений відтінок (CT)',  severity: 0, color: 'green' },
      hom_risk: { label: 'Сильний зел. відтінок',  severity: 0, color: 'green' },
    },
    description: 'Модифікує колір очей в напрямку зеленого/горіхового.',
    effect: 'T алель зсуває колір у бік зеленого незалежно від HERC2.',
    recs: [],
  },

  rs12896399: {
    gene: 'SLC24A4', variant: 'блакитні/зелені',
    category: 'traits',
    ref: 'G', risk: 'T',
    impact: {
      normal:   { label: 'Темніші очі (GG)',   severity: 0, color: 'brown' },
      het:      { label: 'Змішаний ефект (GT)', severity: 0, color: 'green' },
      hom_risk: { label: 'Світліші очі (TT)',   severity: 0, color: 'blue'  },
    },
    description: 'Додатковий локус кольору очей.',
    effect: 'T алель сприяє блакитним/зеленим очам.',
    recs: [],
  },

  rs1805007: {
    gene: 'MC1R', variant: 'R151C — руде волосся',
    category: 'traits',
    ref: 'C', risk: 'T',
    impact: {
      normal:   { label: 'Немає рудого (CC)',     severity: 0, color: 'green' },
      het:      { label: 'Рудий відтінок (CT)',   severity: 0, color: 'amber' },
      hom_risk: { label: 'Руде волосся (TT)',     severity: 0, color: 'red'   },
    },
    description: 'MC1R R151C — один з головних варіантів рудого волосся.',
    effect: 'T алель знижує функцію MC1R → більше феомеланіну → руде волосся.',
    recs: [],
  },

  rs1805008: {
    gene: 'MC1R', variant: 'R160W — руде волосся 2',
    category: 'traits',
    ref: 'C', risk: 'T',
    impact: {
      normal:   { label: 'Немає (CC)',    severity: 0, color: 'green' },
      het:      { label: 'Носій (CT)',   severity: 0, color: 'amber' },
      hom_risk: { label: 'Ефект (TT)',   severity: 0, color: 'red'   },
    },
    description: 'Другий варіант MC1R що сприяє рудому волоссю.',
    effect: 'В комбінації з R151C значно підсилює руде волосся.',
    recs: [],
  },

  rs2228479: {
    gene: 'MC1R', variant: 'V92M — темне волосся',
    category: 'traits',
    ref: 'G', risk: 'A',
    impact: {
      normal:   { label: 'Немає ефекту (GG)', severity: 0, color: 'green' },
      het:      { label: 'Темніше (GA)',       severity: 0, color: 'brown' },
      hom_risk: { label: 'Темне волосся (AA)', severity: 0, color: 'brown' },
    },
    description: 'MC1R V92M — варіант що сприяє темному пігменту.',
    effect: 'A алель підсилює евмеланін (темний пігмент).',
    recs: [],
  },

  rs1426654: {
    gene: 'SLC24A5', variant: 'A111T — тон шкіри',
    category: 'traits',
    ref: 'G', risk: 'A',       // G=темна шкіра (африканський алель), A=світла (євр.)
    impact: {
      normal:   { label: 'Темна шкіра (GG)',   severity: 0, color: 'brown' },
      het:      { label: 'Середній тон (GA)',   severity: 0, color: 'amber' },
      hom_risk: { label: 'Світла шкіра (AA)',   severity: 0, color: 'green' },
    },
    description: 'Найсильніший ген тону шкіри в євразійців. AA = обидва "світлих" алелі.',
    effect: 'AA означає світлу шкіру. GG = темна шкіра (характерна для африканської популяції).',
    recs: [],
  },

  // ═══════════════════════════════════════════════════
  // ЗДОРОВ'Я — ВІТАМІН D
  // ═══════════════════════════════════════════════════

  rs2282679: {
    gene: 'GC (VDBP)', variant: 'транспорт вітаміну D',
    category: 'health',
    ref: 'C', risk: 'A',       // C=вищий D, A=нижчий D
    impact: {
      normal:   { label: 'Норм. транспорт (CC)', severity: 0, color: 'green' },
      het:      { label: 'Знижений (CA)',         severity: 1, color: 'amber' },
      hom_risk: { label: 'Значно знижений (AA)',  severity: 2, color: 'red'   },
    },
    description: 'GC-білок (VDBP) — головний транспортний білок вітаміну D в крові.',
    effect: 'A алель знижує рівень GC-білка → менше вільного D3 в тканинах навіть при нормальному 25(OH)D.',
    recs: ['Контроль 25(OH)D двічі на рік', 'D3 + K2 добавки', 'Тест на вільний D (free 25(OH)D)'],
  },

  rs10741657: {
    gene: 'CYP2R1', variant: 'синтез 25(OH)D',
    category: 'health',
    ref: 'G', risk: 'A',
    impact: {
      normal:   { label: 'Норм. синтез (GG)',     severity: 0, color: 'green' },
      het:      { label: 'Знижений (GA)',          severity: 1, color: 'amber' },
      hom_risk: { label: 'Значно знижений (AA)',   severity: 2, color: 'red'   },
    },
    description: 'CYP2R1 гідроксилює D3 → 25(OH)D в печінці. Перший крок активації.',
    effect: 'A алель знижує CYP2R1 → менше 25(OH)D синтезується навіть при гарному надходженні D3.',
    recs: ['Активна форма D (кальцифедіол/25-OH-D3) ефективніша при AA', 'Контроль рівня 25(OH)D'],
  },

  rs7041: {
    gene: 'GC (VDBP)', variant: 'Asp416Glu',
    category: 'health',
    ref: 'T', risk: 'G',
    impact: {
      normal:   { label: 'Норма (TT)',      severity: 0, color: 'green' },
      het:      { label: 'Змішаний (TG)',   severity: 1, color: 'amber' },
      hom_risk: { label: 'Варіант (GG)',    severity: 1, color: 'amber' },
    },
    description: 'Другий варіант GC-білка. В комбінації з rs2282679 визначає гаплотип.',
    effect: 'Впливає на зв\'язування D3 з GC-білком.',
    recs: ['D3 + K2'],
  },

  rs1544410: {
    gene: 'VDR', variant: 'BsmI',
    category: 'health',
    ref: 'A', risk: 'G',
    impact: {
      normal:   { label: 'Норма (AA/BB)',    severity: 0, color: 'green' },
      het:      { label: 'Гетеро (AG/Bb)',   severity: 1, color: 'amber' },
      hom_risk: { label: 'Варіант (GG/bb)',  severity: 1, color: 'amber' },
    },
    description: 'Рецептор вітаміну D (VDR BsmI). Впливає на чутливість тканин до D3.',
    effect: 'Певні комбінації знижують відповідь на D3 у кістках та імунних клітинах.',
    recs: ['Вищі дози D3 можуть бути потрібні', 'K2 важливий для спрямування Ca в кістки'],
  },

  // ═══════════════════════════════════════════════════
  // ЗДОРОВ'Я — СЕРЦЕ, МОЗОК
  // ═══════════════════════════════════════════════════

  rs1801133_dup: null, // handled above

  rs1333049: {
    gene: 'CDKN2B-AS1', variant: 'Chr9p21 — ІХС',
    category: 'health',
    ref: 'G', risk: 'C',
    impact: {
      normal:   { label: 'Низький ризик (GG)',     severity: 0, color: 'green' },
      het:      { label: 'Помірний ризик (GC)',    severity: 1, color: 'amber' },
      hom_risk: { label: 'Підвищений ризик (CC)',  severity: 2, color: 'red'   },
    },
    description: 'Найсильніший генетичний фактор ризику ішемічної хвороби серця. Chr9p21 локус.',
    effect: 'CC підвищує ризик ІХС в ~1.6 рази. Не вирок — здоровий спосіб життя суттєво нівелює.',
    recs: ['Контроль холестерину та тиску', 'Фізична активність', 'Омега-3', 'Медитерранська дієта'],
  },

  rs7412: {
    gene: 'APOE', variant: 'rs7412 (ε2/ε4)',
    category: 'health',
    ref: 'C', risk: 'T',       // T алель = ε2 (знижений ризик Альц., але ризик серця)
    impact: {
      normal:   { label: 'CC (без ε2)',    severity: 0, color: 'green' },
      het:      { label: 'CT (один ε2)',   severity: 0, color: 'blue'  },
      hom_risk: { label: 'TT (ε2/ε2)',    severity: 1, color: 'amber' },
    },
    description: 'Разом з rs429358 визначає APOE генотип (ε2/ε3/ε4).',
    effect: 'CC+CC (rs429358+rs7412) = ε3/ε3 (нейтральний). CT у rs7412 = є алель ε2.',
    recs: [],
  },

  rs429358: {
    gene: 'APOE', variant: 'rs429358 (ε4)',
    category: 'health',
    ref: 'T', risk: 'C',       // C = ε4 алель (ризик Альцгеймера)
    impact: {
      normal:   { label: 'Без ε4 (TT)',            severity: 0, color: 'green' },
      het:      { label: 'Один ε4 (TC) — ризик ×3', severity: 2, color: 'red'   },
      hom_risk: { label: 'ε4/ε4 (CC) — ризик ×12', severity: 2, color: 'red'   },
    },
    description: 'APOE ε4 — найсильніший генетичний фактор ризику хвороби Альцгеймера.',
    effect: 'TC підвищує ризик ~в 3 рази, CC ~в 12 разів. Також впливає на ліпідний профіль.',
    recs: ['Кардіоваскулярна профілактика', 'Омега-3', 'Фізична активність', 'Ментальна активність'],
  },

  rs6265: {
    gene: 'BDNF', variant: 'Val66Met',
    category: 'health',
    ref: 'C', risk: 'T',       // C=Val(кращий), T=Met(знижена секреція)
    // На + стренді: C=Val66, T=Met66
    impact: {
      normal:   { label: 'Val/Val (CC) — кращий',  severity: 0, color: 'green' },
      het:      { label: 'Val/Met (CT) — помірний', severity: 1, color: 'amber' },
      hom_risk: { label: 'Met/Met (TT) — знижений', severity: 2, color: 'red'   },
    },
    description: 'BDNF (нейротрофічний фактор) — ключовий для формування пам\'яті та нейропластичності.',
    effect: 'Met алель знижує активну секрецію BDNF в синапсах. Пов\'язано зі зниженою пам\'яттю та схильністю до депресії.',
    recs: ['Фізичні вправи (підвищують BDNF)', 'Омега-3 (DHA)', 'Переривчасте голодування'],
  },

  // ═══════════════════════════════════════════════════
  // ГРУПА КРОВІ
  // ═══════════════════════════════════════════════════

  rs8176746: {
    gene: 'ABO', variant: 'B-антиген',
    category: 'blood',
    ref: 'T', risk: 'G',       // G = B алель присутній
    impact: {
      normal:   { label: 'Немає B-алелю (TT)', severity: 0, color: 'green' },
      het:      { label: 'Є B-алель (TG)',      severity: 0, color: 'blue'  },
      hom_risk: { label: 'BB (GG)',             severity: 0, color: 'blue'  },
    },
    description: 'Наявність B-антигену групи крові.',
    effect: 'G алель = є B-антиген → група B або AB.',
    recs: [],
  },

  rs505922: {
    gene: 'ABO', variant: 'O/non-O маркер',
    category: 'blood',
    ref: 'T', risk: 'C',       // C = частіше не-O тип
    impact: {
      normal:   { label: 'O-тип вірогідний (TT)', severity: 0, color: 'green' },
      het:      { label: 'Змішаний (TC)',          severity: 0, color: 'blue'  },
      hom_risk: { label: 'Не-O тип (CC)',          severity: 0, color: 'blue'  },
    },
    description: 'Додатковий ABO маркер. Разом з rs8176746 дає приблизну групу крові.',
    effect: 'Разом з B-антиген SNP дозволяє орієнтовно визначити групу.',
    recs: [],
  },

  rs609320: {
    gene: 'RHD', variant: 'Rh-фактор',
    category: 'blood',
    ref: 'G', risk: 'C',       // G = є RHD ген (Rh+), C = делеція (Rh-)
    impact: {
      normal:   { label: 'Rh+ гомозиготний (GG)', severity: 0, color: 'green' },
      het:      { label: 'Rh+ носій (GC/Dd)',      severity: 0, color: 'blue'  },
      hom_risk: { label: 'Rh− (CC/dd)',            severity: 0, color: 'amber' },
    },
    description: 'RHD ген визначає Rh-фактор. CC = делеція RHD гена = Rh-негативний.',
    effect: 'CC = Rh−. Важливо при вагітності (резус-конфлікт якщо плід Rh+).',
    recs: ['Rh− жінкам при вагітності: анти-D імуноглобулін', 'Підтвердити серологічним тестом'],
  },

  // ═══════════════════════════════════════════════════
  // CFTR
  // ═══════════════════════════════════════════════════

  rs213950: {
    gene: 'CFTR-регіон', variant: 'маркер',
    category: 'cftr',
    ref: 'A', risk: 'G',
    impact: {
      normal:   { label: 'AA (нейтральний)',  severity: 0, color: 'green' },
      het:      { label: 'AG (один варіант)', severity: 1, color: 'amber' },
      hom_risk: { label: 'GG',               severity: 1, color: 'amber' },
    },
    description: 'Маркер в CFTR-регіоні. Не є специфічним для відомих патогенних мутацій МВ.',
    effect: 'Інформативний тільки в сукупності. Для діагностики МВ потрібна повна панель 30+ мутацій.',
    recs: ['Потовий тест (SweatTest) — золотий стандарт', 'CFTR NGS панель (включає F508del, W1282X, G542X та ін.)'],
  },

  // ═══════════════════════════════════════════════════
  // ФАРМАКОГЕНОМІКА
  // ═══════════════════════════════════════════════════

  rs4244285: {
    gene: 'CYP2C19', variant: '*2 (loss-of-function)',
    category: 'pharma',
    ref: 'G', risk: 'A',
    impact: {
      normal:   { label: 'Норм. метаболізатор (GG)', severity: 0, color: 'green' },
      het:      { label: 'Повільний (GA)',            severity: 1, color: 'amber' },
      hom_risk: { label: 'Дуже повільний (AA)',       severity: 2, color: 'red'   },
    },
    description: 'CYP2C19*2 — найчастіша втрата функції CYP2C19.',
    effect: 'Повільніший метаболізм: клопідогрель (менш ефективний!), ІПП (омепразол — вища концентрація), антидепресанти.',
    recs: ['При призначенні клопідогрелю — повідомити лікаря', 'Може знадобитись прасугрел замість клопідогрелю'],
  },

  rs3892097: {
    gene: 'CYP2D6', variant: '*4',
    category: 'pharma',
    ref: 'C', risk: 'T',
    impact: {
      normal:   { label: 'Норм. метаболізатор (CC)', severity: 0, color: 'green' },
      het:      { label: 'Проміжний (CT)',           severity: 1, color: 'amber' },
      hom_risk: { label: 'Повільний (TT)',           severity: 2, color: 'red'   },
    },
    description: 'CYP2D6*4 — найчастіша втрата функції CYP2D6 у європейців.',
    effect: 'Повільний метаболізм кодеїну (не перетворюється на морфін — немає аналгезії), тамоксифену, трициклічних антидепресантів.',
    recs: ['Кодеїн може бути неефективним', 'Повідомляти лікаря перед призначенням психотропних ліків'],
  },

  rs1799853: {
    gene: 'CYP2C9', variant: '*2',
    category: 'pharma',
    ref: 'C', risk: 'T',
    impact: {
      normal:   { label: 'Норма (CC)',         severity: 0, color: 'green' },
      het:      { label: 'Знижений (CT)',      severity: 1, color: 'amber' },
      hom_risk: { label: 'Значно знижений (TT)', severity: 2, color: 'red' },
    },
    description: 'CYP2C9*2 — знижений метаболізм варфарину, НПЗП (ібупрофен), деяких цукрознижуючих.',
    effect: 'При CT/TT стандартна доза варфарину може бути надто високою → ризик кровотечі.',
    recs: ['При призначенні варфарину — потрібне фармакогенетичне тестування', 'НПЗП з обережністю'],
  },
}

// Видалити null записи
Object.keys(SNP_DB).forEach(k => { if (!SNP_DB[k]) delete SNP_DB[k] })

// Категорії для UI
export const CATEGORIES = {
  folate:  { label: 'Фолатний цикл', icon: '🔄', color: '#7F77DD' },
  traits:  { label: 'Зовнішність',   icon: '👁',  color: '#1D9E75' },
  health:  { label: 'Здоров\'я',     icon: '❤',  color: '#E24B4A' },
  blood:   { label: 'Кров',          icon: '🩸',  color: '#D85A30' },
  cftr:    { label: 'CFTR',          icon: '🫁',  color: '#BA7517' },
  pharma:  { label: 'Фарма',         icon: '💊',  color: '#378ADD' },
}
