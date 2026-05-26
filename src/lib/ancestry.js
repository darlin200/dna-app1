const POPULATION_GROUPS = {
  west_eurasian: {
    label: 'Західноєвразійський / європейський',
    shortLabel: 'West Eurasian',
    color: '#59c1ff',
    description: 'Широкий сигнал у бік європейського або близького західноєвразійського кластера.',
  },
  east_asian_native: {
    label: 'Східноазійський / індіанський',
    shortLabel: 'East Asian / Native',
    color: '#24d6a1',
    description: 'Сигнал у бік східноазійського або близького індіанського кластера.',
  },
  sub_saharan_african: {
    label: 'Субсахарський африканський',
    shortLabel: 'Sub-Saharan African',
    color: '#ff9868',
    description: 'Сигнал у бік субсахарського африканського кластера.',
  },
  northwest_europe: {
    label: 'Північно-західноєвропейський підсигнал',
    shortLabel: 'NW Europe',
    color: '#a898ff',
    description: 'Не окремий континент, а додатковий сигнал, який найчастіше зустрічається в NW Europe.',
  },
}

const EUROPEAN_MICRO_PROFILES = [
  {
    key: 'north_atlantic',
    label: 'Північно-західна / North Atlantic',
    color: '#70c3ff',
    description: 'Грубе наближення до північно-західноєвропейського або north-atlantic профілю.',
    rules: [
      { rsid: 'rs4988235', kind: 'allele', value: 'A', weight: 5 },
      { rsid: 'rs12913832', kind: 'allele', value: 'G', weight: 2 },
      { rsid: 'rs12913832', kind: 'genotype', value: 'GG', weight: 1 },
    ],
  },
  {
    key: 'central_east_europe',
    label: 'Центрально-/східноєвропейський',
    color: '#8a7dff',
    description: 'Грубе наближення до central-east Europe / Baltic-East осі.',
    rules: [
      { rsid: 'rs12913832', kind: 'genotype', value: 'AG', weight: 4 },
      { rsid: 'rs12913832', kind: 'genotype', value: 'GG', weight: 2 },
      { rsid: 'rs4988235', kind: 'allele', value: 'G', weight: 3 },
      { rsid: 'rs1426654', kind: 'allele', value: 'A', weight: 1 },
      { rsid: 'rs16891982', kind: 'allele', value: 'G', weight: 1 },
    ],
  },
  {
    key: 'mediterranean_south',
    label: 'Південна / Mediterranean',
    color: '#ffb36b',
    description: 'Грубе наближення до southern European / Mediterranean осі.',
    rules: [
      { rsid: 'rs12913832', kind: 'allele', value: 'A', weight: 4 },
      { rsid: 'rs12913832', kind: 'genotype', value: 'AA', weight: 2 },
      { rsid: 'rs4988235', kind: 'allele', value: 'G', weight: 3 },
      { rsid: 'rs1229984', kind: 'allele', value: 'T', weight: 2 },
    ],
  },
]

const ANCESTRY_MARKERS = [
  {
    rsid: 'rs1426654',
    gene: 'SLC24A5',
    variant: 'A111T',
    note: 'A-алель дуже частий у Європі та частині західноєвразійських популяцій.',
    populations: {
      west_eurasian: { allele: 'A', weight: 4 },
    },
  },
  {
    rsid: 'rs16891982',
    gene: 'SLC45A2',
    variant: 'L374F',
    note: 'G-алель дуже частий у сучасних європейських вибірках і рідкісний в Африці та Східній Азії.',
    populations: {
      west_eurasian: { allele: 'G', weight: 4 },
    },
  },
  {
    rsid: 'rs12913832',
    gene: 'HERC2/OCA2',
    variant: 'pigmentation regulator',
    note: 'G-алель має високу частоту в Європі та значно нижчу поза Європою.',
    populations: {
      west_eurasian: { allele: 'G', weight: 2 },
    },
  },
  {
    rsid: 'rs4988235',
    gene: 'MCM6/LCT',
    variant: '-13910 G>A',
    note: 'Derived A-алель лактазної персистентності дуже неоднорідний по Європі та має пік у північно-західних вибірках.',
    populations: {
      northwest_europe: { allele: 'A', weight: 4 },
    },
  },
  {
    rsid: 'rs3827760',
    gene: 'EDAR',
    variant: 'V370A',
    note: 'Derived-алель має дуже високі частоти у східноазійських та індіанських популяціях.',
    populations: {
      east_asian_native: { allele: 'C', weight: 4 },
    },
  },
  {
    rsid: 'rs17822931',
    gene: 'ABCC11',
    variant: '538G>A',
    note: 'A-алель dry-earwax має виразний пік у Східній Азії та спадає поза нею.',
    populations: {
      east_asian_native: { allele: 'A', weight: 3 },
    },
  },
  {
    rsid: 'rs2814778',
    gene: 'ACKR1',
    variant: 'Duffy-null',
    note: 'C-алель має дуже високу частоту в субсахарській Африці та є сильним африканським AIM.',
    populations: {
      sub_saharan_african: { allele: 'C', weight: 5 },
    },
  },
]

const CORE_GROUPS = ['west_eurasian', 'east_asian_native', 'sub_saharan_african']
const GROUP_ORDER = ['west_eurasian', 'east_asian_native', 'sub_saharan_african', 'northwest_europe']

function countAlleles(genotype, targetAllele) {
  if (!genotype || genotype.length < 2) return 0
  return [...genotype].filter(a => a === targetAllele).length
}

function strengthLabel(percent) {
  if (percent >= 75) return 'сильний'
  if (percent >= 45) return 'середній'
  if (percent > 0) return 'слабкий'
  return 'немає'
}

function buildHeadline(profiles, coverage) {
  if (coverage.found === 0) {
    return 'Недостатньо ancestry-маркерів для оцінки.'
  }

  const ranked = profiles
    .filter(p => CORE_GROUPS.includes(p.key))
    .filter(p => p.score > 0)
    .sort((a, b) => b.percent - a.percent)

  if (ranked.length === 0) {
    return 'AIM-маркери знайдені, але явного популяційного сигналу немає.'
  }

  const [top, second] = ranked
  if (!second || top.percent - second.percent >= 25) {
    return `Найближчий популяційний профіль: ${top.label.toLowerCase()}.`
  }

  return `Змішаний або прикордонний профіль між ${top.label.toLowerCase()} та ${second.label.toLowerCase()}.`
}

function ruleGain(genotype, rule) {
  if (!genotype) return 0
  if (rule.kind === 'genotype') {
    return genotype === rule.value ? rule.weight : 0
  }
  if (rule.kind === 'allele') {
    return countAlleles(genotype, rule.value) * rule.weight
  }
  return 0
}

function estimateEuropeanRegionalAffinity(snps, broadWestEurasianPercent) {
  if (broadWestEurasianPercent < 55) return null

  const profiles = EUROPEAN_MICRO_PROFILES.map(profile => {
    let score = 0
    let maxScore = 0
    const hits = []

    for (const rule of profile.rules) {
      const genotype = snps[rule.rsid]
      if (!genotype) continue

      maxScore += rule.kind === 'allele' ? rule.weight * 2 : rule.weight
      const gain = ruleGain(genotype, rule)
      if (gain > 0) {
        score += gain
        hits.push({
          rsid: rule.rsid,
          genotype,
          gain,
        })
      }
    }

    const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0
    return {
      key: profile.key,
      label: profile.label,
      color: profile.color,
      description: profile.description,
      score,
      maxScore,
      percent,
      strength: strengthLabel(percent),
      hits,
    }
  })

  profiles.sort((a, b) => {
    if (b.percent !== a.percent) return b.percent - a.percent
    return a.label.localeCompare(b.label)
  })

  const active = profiles.filter(p => p.maxScore > 0)
  if (active.length === 0) return null

  const [top, second] = active
  let headline = 'Недостатньо регіональних SNP для тонкого європейського наближення.'
  if (top && top.percent > 0) {
    headline = `Усередині Європи найближчий евристичний профіль: ${top.label.toLowerCase()}.`
    if (second && Math.abs(top.percent - second.percent) <= 12) {
      headline += ` Є також близькість до ${second.label.toLowerCase()}.`
    }
  }

  return {
    headline,
    profiles,
    note: 'Це beta-рівень і дуже груба регіональна евристика всередині європейського кластера.',
  }
}

export function estimateAncestry(snps) {
  const scores = {}
  const maxScores = {}
  const markersUsed = []

  Object.keys(POPULATION_GROUPS).forEach(key => {
    scores[key] = 0
    maxScores[key] = 0
  })

  for (const marker of ANCESTRY_MARKERS) {
    const genotype = snps[marker.rsid]
    if (!genotype) continue

    const hits = []

    for (const [populationKey, signal] of Object.entries(marker.populations)) {
      maxScores[populationKey] += signal.weight * 2
      const alleleHits = countAlleles(genotype, signal.allele)
      if (alleleHits > 0) {
        const gain = alleleHits * signal.weight
        scores[populationKey] += gain
        hits.push({
          populationKey,
          label: POPULATION_GROUPS[populationKey].label,
          allele: signal.allele,
          alleleHits,
          gain,
        })
      }
    }

    markersUsed.push({
      rsid: marker.rsid,
      gene: marker.gene,
      variant: marker.variant,
      genotype,
      note: marker.note,
      hits,
    })
  }

  const profiles = Object.entries(POPULATION_GROUPS).map(([key, meta]) => {
    const score = scores[key]
    const maxScore = maxScores[key]
    const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0
    return {
      key,
      ...meta,
      score,
      maxScore,
      percent,
      strength: strengthLabel(percent),
    }
  })

  profiles.sort((a, b) => {
    if (b.percent !== a.percent) return b.percent - a.percent
    return GROUP_ORDER.indexOf(a.key) - GROUP_ORDER.indexOf(b.key)
  })

  const coverage = {
    found: markersUsed.length,
    total: ANCESTRY_MARKERS.length,
  }

  return {
    headline: buildHeadline(profiles, coverage),
    coverage,
    profiles,
    europeanRegional: estimateEuropeanRegionalAffinity(
      snps,
      profiles.find(p => p.key === 'west_eurasian')?.percent ?? 0,
    ),
    markersUsed,
    notes: [
      'Це ancestry estimate на дуже малій AIM-панелі, а не паспортна національність.',
      'Сигнали працюють краще для грубих кластерів, ніж для точних країн або етносів.',
      'Низьке покриття маркерів або змішані родоводи швидко знижують точність.',
    ],
  }
}

export { POPULATION_GROUPS, ANCESTRY_MARKERS }
