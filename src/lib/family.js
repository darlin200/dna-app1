const CHROMOSOME_ORDER = [
  ...Array.from({ length: 22 }, (_, index) => String(index + 1)),
  'X',
  'Y',
  'MT',
]

const ROLE_KEYWORDS = {
  motherName: ['mother', 'mom', 'mum', 'wife', 'мама', 'мать', 'дружина'],
  fatherName: ['father', 'dad', 'husband', 'тато', 'батько', 'папа', 'я', 'me'],
  childName: ['child', 'daughter', 'son', 'kid', 'донька', 'дочка', 'дитина', 'син'],
}

function splitGenotype(genotype) {
  if (!genotype || genotype.length !== 2) return []
  return [genotype[0], genotype[1]]
}

function sharedAlleleCount(leftGenotype, rightGenotype) {
  const remaining = splitGenotype(rightGenotype)
  let shared = 0

  for (const allele of splitGenotype(leftGenotype)) {
    const idx = remaining.indexOf(allele)
    if (idx !== -1) {
      shared += 1
      remaining.splice(idx, 1)
    }
  }

  return shared
}

function formatPercent(value) {
  return Math.round(value * 10) / 10
}

function relationHint(distancePercent) {
  if (distancePercent <= 24) return 'дуже близький профіль'
  if (distancePercent <= 31) return 'очікувано близький для прямої спорідненості'
  if (distancePercent <= 37) return 'помірно близький профіль'
  return 'більш віддалений профіль'
}

function compareTwoPersons(left, right, label) {
  const leftRsids = Object.keys(left?.snps ?? {})
  if (!leftRsids.length || !Object.keys(right?.snps ?? {}).length) {
    return {
      key: label,
      label,
      overlap: 0,
      exactMatches: 0,
      partialMatches: 0,
      mismatches: 0,
      sharedAllelePercent: 0,
      distancePercent: 0,
      exactMatchPercent: 0,
      mismatchPercent: 0,
      note: 'Недостатньо raw SNP для порівняння.',
    }
  }

  let overlap = 0
  let exactMatches = 0
  let partialMatches = 0
  let mismatches = 0
  let sharedAlleles = 0

  for (const rsid of leftRsids) {
    const leftGenotype = left.snps[rsid]
    const rightGenotype = right.snps?.[rsid]
    if (!rightGenotype) continue

    overlap += 1
    const shared = sharedAlleleCount(leftGenotype, rightGenotype)
    sharedAlleles += shared

    if (shared === 2 && leftGenotype === rightGenotype) {
      exactMatches += 1
    } else if (shared > 0) {
      partialMatches += 1
    } else {
      mismatches += 1
    }
  }

  const sharedAllelePercent = overlap > 0 ? formatPercent((sharedAlleles / (overlap * 2)) * 100) : 0
  const distancePercent = formatPercent(100 - sharedAllelePercent)
  const exactMatchPercent = overlap > 0 ? formatPercent((exactMatches / overlap) * 100) : 0
  const mismatchPercent = overlap > 0 ? formatPercent((mismatches / overlap) * 100) : 0

  return {
    key: label,
    label,
    overlap,
    exactMatches,
    partialMatches,
    mismatches,
    sharedAllelePercent,
    distancePercent,
    exactMatchPercent,
    mismatchPercent,
    note: relationHint(distancePercent),
  }
}

function analyzeTrioLocus(motherGenotype, fatherGenotype, childGenotype) {
  const maternalAlleles = splitGenotype(motherGenotype)
  const paternalAlleles = splitGenotype(fatherGenotype)
  const childSorted = splitGenotype(childGenotype).sort().join('')
  const validTransmissions = []

  for (const maternalAllele of maternalAlleles) {
    for (const paternalAllele of paternalAlleles) {
      const transmitted = [maternalAllele, paternalAllele].sort().join('')
      if (transmitted === childSorted) {
        validTransmissions.push({
          maternalAllele,
          paternalAllele,
        })
      }
    }
  }

  if (validTransmissions.length === 0) {
    return {
      valid: false,
      maternalCertain: null,
      paternalCertain: null,
      informative: false,
      fullyResolved: false,
    }
  }

  const maternalSet = new Set(validTransmissions.map(item => item.maternalAllele))
  const paternalSet = new Set(validTransmissions.map(item => item.paternalAllele))
  const maternalCertain = maternalSet.size === 1 ? [...maternalSet][0] : null
  const paternalCertain = paternalSet.size === 1 ? [...paternalSet][0] : null

  return {
    valid: true,
    maternalCertain,
    paternalCertain,
    informative: Boolean(maternalCertain || paternalCertain),
    fullyResolved: Boolean(maternalCertain && paternalCertain),
  }
}

function getWindowCount(entryCount) {
  if (entryCount < 300) return 8
  if (entryCount < 900) return 10
  if (entryCount < 1800) return 12
  return 14
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function buildChromosomeWindows(entries) {
  if (!entries.length) return []

  const sortedEntries = [...entries].sort((left, right) => left.position - right.position)
  const minPosition = sortedEntries[0].position
  const maxPosition = sortedEntries[sortedEntries.length - 1].position
  const windowCount = getWindowCount(sortedEntries.length)
  const windows = Array.from({ length: windowCount }, (_, index) => ({
    index,
    total: 0,
    valid: 0,
    violations: 0,
    maternalCertain: 0,
    paternalCertain: 0,
    fullyResolved: 0,
    ambiguous: 0,
    start: null,
    end: null,
  }))

  for (const entry of sortedEntries) {
    const normalized = maxPosition === minPosition
      ? 0
      : (entry.position - minPosition) / (maxPosition - minPosition)
    const windowIndex = clamp(Math.floor(normalized * windowCount), 0, windowCount - 1)
    const window = windows[windowIndex]

    window.total += 1
    window.start = window.start === null ? entry.position : Math.min(window.start, entry.position)
    window.end = window.end === null ? entry.position : Math.max(window.end, entry.position)

    if (entry.valid) {
      window.valid += 1
    } else {
      window.violations += 1
    }

    if (entry.maternalCertain) window.maternalCertain += 1
    if (entry.paternalCertain) window.paternalCertain += 1
    if (entry.fullyResolved) window.fullyResolved += 1
    if (entry.valid && !entry.maternalCertain && !entry.paternalCertain) window.ambiguous += 1
  }

  return windows.map(window => {
    const maternalIntensity = window.total > 0 ? window.maternalCertain / window.total : 0
    const paternalIntensity = window.total > 0 ? window.paternalCertain / window.total : 0
    const conflictIntensity = window.total > 0 ? window.violations / window.total : 0
    const ambiguityIntensity = window.total > 0 ? window.ambiguous / window.total : 0

    return {
      ...window,
      maternalIntensity,
      paternalIntensity,
      conflictIntensity,
      ambiguityIntensity,
      hasData: window.total > 0,
      label: window.start && window.end
        ? `${Math.round(window.start / 1000000)}-${Math.round(window.end / 1000000)} Mb`
        : 'немає SNP у вікні',
    }
  })
}

function compareChromosomes(left, right) {
  const leftIndex = CHROMOSOME_ORDER.indexOf(left.chromosome)
  const rightIndex = CHROMOSOME_ORDER.indexOf(right.chromosome)
  if (leftIndex === -1 && rightIndex === -1) return left.chromosome.localeCompare(right.chromosome)
  if (leftIndex === -1) return 1
  if (rightIndex === -1) return -1
  return leftIndex - rightIndex
}

function buildChromosomeSummaries(lociEntries) {
  const byChromosome = new Map()

  for (const entry of lociEntries) {
    if (!byChromosome.has(entry.chromosome)) {
      byChromosome.set(entry.chromosome, [])
    }
    byChromosome.get(entry.chromosome).push(entry)
  }

  return [...byChromosome.entries()]
    .map(([chromosome, entries]) => {
      const windows = buildChromosomeWindows(entries)
      const informativeCount = entries.filter(entry => entry.informative).length
      const violationCount = entries.filter(entry => !entry.valid).length
      const resolvedCount = entries.filter(entry => entry.fullyResolved).length

      return {
        chromosome,
        lociCount: entries.length,
        informativeCount,
        violationCount,
        resolvedCount,
        windows,
      }
    })
    .sort(compareChromosomes)
}

function buildHeadline({ child, mother, father, trioSummary }) {
  if (trioSummary.overlap === 0) {
    return `Недостатньо trio-SNP, щоб зібрати family report для ${child.name}.`
  }

  if (trioSummary.violations === 0) {
    return `${child.name} сумісна з ${mother.name} та ${father.name} на ${trioSummary.validCount.toLocaleString()} trio-SNP без Mendelian conflict.`
  }

  return `${child.name} сумісна з ${mother.name} та ${father.name} на більшості trio-SNP, але є ${trioSummary.violations.toLocaleString()} Mendelian conflict.`
}

export function getDefaultFamilyRoles(persons) {
  const used = new Set()
  const roles = {
    motherName: null,
    fatherName: null,
    childName: null,
  }

  for (const [role, keywords] of Object.entries(ROLE_KEYWORDS)) {
    const found = persons.find(person => {
      if (used.has(person.name)) return false
      const lowered = person.name.toLowerCase()
      return keywords.some(keyword => lowered.includes(keyword))
    })

    if (found) {
      roles[role] = found.name
      used.add(found.name)
    }
  }

  for (const person of persons) {
    if (!roles.fatherName) {
      roles.fatherName = person.name
      used.add(person.name)
      continue
    }
    if (!roles.motherName && !used.has(person.name)) {
      roles.motherName = person.name
      used.add(person.name)
      continue
    }
    if (!roles.childName && !used.has(person.name)) {
      roles.childName = person.name
      used.add(person.name)
    }
  }

  return roles
}

export function analyzeFamily({ mother, father, child }) {
  if (!mother || !father || !child) {
    return {
      ready: false,
      message: 'Для family report треба вибрати мати / батько / дитина.',
    }
  }

  const roleNames = [mother.name, father.name, child.name]
  if (new Set(roleNames).size !== 3) {
    return {
      ready: false,
      message: 'Одна й та сама людина не може бути одночасно матір’ю, батьком і дитиною.',
    }
  }

  if (!mother.snps || !father.snps || !child.snps || !child.loci) {
    return {
      ready: false,
      message: 'Для family report потрібні raw SNP поточної сесії. Якщо сторінку перезавантажували, ці три набори треба завантажити заново.',
    }
  }

  const trioEntries = []

  for (const locus of child.loci) {
    const motherGenotype = mother.snps[locus.rsid]
    const fatherGenotype = father.snps[locus.rsid]
    const childGenotype = child.snps[locus.rsid]
    if (!motherGenotype || !fatherGenotype || !childGenotype) continue

    const analysis = analyzeTrioLocus(motherGenotype, fatherGenotype, childGenotype)
    trioEntries.push({
      chromosome: locus.chromosome,
      position: locus.position,
      rsid: locus.rsid,
      childGenotype,
      motherGenotype,
      fatherGenotype,
      ...analysis,
    })
  }

  const validCount = trioEntries.filter(entry => entry.valid).length
  const violations = trioEntries.filter(entry => !entry.valid)
  const informativeCount = trioEntries.filter(entry => entry.informative).length
  const resolvedCount = trioEntries.filter(entry => entry.fullyResolved).length
  const overlap = trioEntries.length

  const trioSummary = {
    overlap,
    validCount,
    violations: violations.length,
    informativeCount,
    resolvedCount,
    validRate: overlap > 0 ? formatPercent((validCount / overlap) * 100) : 0,
    violationRate: overlap > 0 ? formatPercent((violations.length / overlap) * 100) : 0,
    informativeRate: overlap > 0 ? formatPercent((informativeCount / overlap) * 100) : 0,
  }

  const pairwise = [
    compareTwoPersons(mother, child, 'Мати ↔ дитина'),
    compareTwoPersons(father, child, 'Батько ↔ дитина'),
    compareTwoPersons(mother, father, 'Мати ↔ батько'),
  ]

  const chromosomes = buildChromosomeSummaries(trioEntries)
  const informativeChromosomes = chromosomes
    .filter(chromosome => chromosome.informativeCount > 0)
    .sort((left, right) => right.informativeCount - left.informativeCount)
    .slice(0, 3)
    .map(chromosome => `chr${chromosome.chromosome}: ${chromosome.informativeCount.toLocaleString()} informative loci`)

  return {
    ready: true,
    headline: buildHeadline({ child, mother, father, trioSummary }),
    note: 'Кожна автосома дитини складається з одного материнського та одного батьківського гаплотипу. Нижче показані лише інформативні trio-вікна з consumer SNP, а не повний фазинг або точні IBD-сегменти.',
    trioSummary,
    pairwise,
    chromosomes,
    topChromosomes: informativeChromosomes,
    violations: violations
      .sort((left, right) => compareChromosomes(left, right) || left.position - right.position)
      .slice(0, 10),
  }
}
