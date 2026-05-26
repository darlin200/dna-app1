const CHROMOSOME_ORDER = [
  ...Array.from({ length: 22 }, (_, index) => String(index + 1)),
  'X',
  'Y',
  'MT',
]

const CHROMOSOME_LENGTHS = {
  1: 249250621, 2: 243199373, 3: 198022430, 4: 191154276, 5: 180915260,
  6: 171115067, 7: 159138663, 8: 146364022, 9: 141213431, 10: 135534747,
  11: 135006516, 12: 133851895, 13: 115169878, 14: 107349540, 15: 102531392,
  16: 90354753, 17: 81195210, 18: 78077248, 19: 59128983, 20: 63025520,
  21: 48129895, 22: 51304566, X: 155270560, Y: 59373566, MT: 16569,
}

const CHROMOSOME_CM = {
  1: 280.6, 2: 263.7, 3: 224.1, 4: 214.0, 5: 204.6, 6: 192.4, 7: 187.1,
  8: 168.3, 9: 166.4, 10: 181.8, 11: 158.2, 12: 174.1, 13: 125.3, 14: 120.5,
  15: 141.8, 16: 134.0, 17: 128.6, 18: 117.5, 19: 107.8, 20: 108.3,
  21: 62.7, 22: 74.1, X: 180.0,
}

const ROLE_KEYWORDS = {
  motherName: ['mother', 'mom', 'mum', 'wife', 'мама', 'мать', 'дружина'],
  fatherName: ['father', 'dad', 'husband', 'тато', 'батько', 'папа', 'я', 'me'],
  childName: ['child', 'daughter', 'son', 'kid', 'донька', 'дочка', 'дитина', 'син'],
}

const PARENT_META = {
  mother: {
    key: 'mother',
    label: 'Від мами',
    shortLabel: 'Мама',
    segmentKey: 'maternalCertain',
    color: '#1dd1a1',
  },
  father: {
    key: 'father',
    label: 'Від тата',
    shortLabel: 'Тато',
    segmentKey: 'paternalCertain',
    color: '#46b4ff',
  },
}

const YIELD_INTERVAL = 12000

function yieldToBrowser() {
  return new Promise(resolve => setTimeout(resolve, 0))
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

function formatMb(bpValue) {
  return Math.round((bpValue / 1000000) * 10) / 10
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function median(values) {
  if (!values.length) return 0
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2
  }
  return sorted[middle]
}

function compareChromosomeValues(left, right) {
  const leftIndex = CHROMOSOME_ORDER.indexOf(left)
  const rightIndex = CHROMOSOME_ORDER.indexOf(right)
  if (leftIndex === -1 && rightIndex === -1) return left.localeCompare(right)
  if (leftIndex === -1) return 1
  if (rightIndex === -1) return -1
  return leftIndex - rightIndex
}

function compareChromosomeObjects(left, right) {
  return compareChromosomeValues(left.chromosome, right.chromosome)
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

async function compareTwoPersonsAsync(left, right, label) {
  const leftRsids = Object.keys(left?.snps ?? {})
  if (!leftRsids.length || !Object.keys(right?.snps ?? {}).length) {
    return compareTwoPersons(left, right, label)
  }

  let overlap = 0
  let exactMatches = 0
  let partialMatches = 0
  let mismatches = 0
  let sharedAlleles = 0

  for (let index = 0; index < leftRsids.length; index += 1) {
    const rsid = leftRsids[index]
    const leftGenotype = left.snps[rsid]
    const rightGenotype = right.snps?.[rsid]
    if (rightGenotype) {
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

    if (index > 0 && index % YIELD_INTERVAL === 0) {
      await yieldToBrowser()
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

function getMergeGap(entries) {
  if (entries.length < 2) return 5000000
  const gaps = []

  for (let index = 1; index < entries.length; index += 1) {
    gaps.push(entries[index].position - entries[index - 1].position)
  }

  const medianGap = median(gaps) || 500000
  return clamp(Math.round(medianGap * 18), 2500000, 35000000)
}

function buildConflictSegments(entries, chromosomeStart, chromosomeEnd, mergeGap) {
  const conflicts = entries.filter(entry => !entry.valid)
  return buildSegmentsForEntries({
    entries: conflicts,
    chromosomeStart,
    chromosomeEnd,
    mergeGap,
    trackType: 'conflict',
    meta: null,
    markerEntries: [],
  })
}

function buildSegmentsForEntries({
  entries,
  chromosomeStart,
  chromosomeEnd,
  mergeGap,
  trackType,
  meta,
  markerEntries,
  stateField = null,
}) {
  if (!entries.length) return []

  const segments = []
  let current = null

  function finalizeCurrent() {
    if (!current) return

    const spanBp = Math.max(1, current.end - current.start)
    const observedSpan = Math.max(1, chromosomeEnd - chromosomeStart)
    const chromLength = CHROMOSOME_LENGTHS[current.chromosome] ?? observedSpan
    const chromTotalCm = CHROMOSOME_CM[current.chromosome] ?? 100
    const approxCm = Math.round((spanBp / chromLength) * chromTotalCm * 10) / 10
    const markerHits = markerEntries
      .filter(marker => current.rsids.has(marker.rsid))
      .slice(0, 4)
      .map(marker => ({
        rsid: marker.rsid,
        gene: marker.result.gene,
        variant: marker.result.variant,
        category: marker.result.category,
        severity: marker.result.severity,
      }))

    segments.push({
      trackType,
      chromosome: current.chromosome,
      start: current.start,
      end: current.end,
      startMb: formatMb(current.start),
      endMb: formatMb(current.end),
      spanMb: formatMb(spanBp),
      percentStart: formatPercent(((current.start - chromosomeStart) / observedSpan) * 100),
      percentWidth: Math.max(1.6, formatPercent((spanBp / observedSpan) * 100)),
      lociCount: current.lociCount,
      resolvedCount: current.resolvedCount,
      supportScore: current.lociCount * 2 + current.resolvedCount,
      approxCm,
      chromTotalCm,
      transmittedAllele: current.transmittedAllele ?? null,
      markerHits,
      label: `Хромосома ${current.chromosome}`,
      subtitle: `${formatMb(current.start)} млн – ${formatMb(current.end)} млн`,
      metaLabel: trackType === 'conflict'
        ? `${current.lociCount} conflict SNP`
        : `${current.lociCount} informative SNP · ${formatMb(spanBp)} млн`,
      parentKey: meta?.key ?? null,
      parentLabel: meta?.label ?? null,
      parentShortLabel: meta?.shortLabel ?? null,
      color: meta?.color ?? '#ff6b6b',
    })
    current = null
  }

  for (const entry of entries) {
    const transmittedAllele = stateField ? entry[stateField] : null
    const alleleChanged = Boolean(current && stateField && current.transmittedAllele !== transmittedAllele)

    if (!current || entry.position - current.lastPosition > mergeGap || alleleChanged) {
      finalizeCurrent()
      current = {
        chromosome: entry.chromosome,
        start: entry.position,
        end: entry.position,
        lastPosition: entry.position,
        lociCount: 0,
        resolvedCount: 0,
        rsids: new Set(),
        transmittedAllele,
      }
    }

    current.end = entry.position
    current.lastPosition = entry.position
    current.lociCount += 1
    if (entry.fullyResolved) current.resolvedCount += 1
    current.rsids.add(entry.rsid)
  }

  finalizeCurrent()
  return segments
}

function buildParentSegments(entries, chromosomeStart, chromosomeEnd, parentKey, markerEntries) {
  const meta = PARENT_META[parentKey]
  const stateField = parentKey === 'mother' ? 'maternalCertain' : 'paternalCertain'
  const informative = entries.filter(entry => entry.valid && entry[stateField])
  const mergeGap = getMergeGap(entries)
  const rawSegments = buildSegmentsForEntries({
    entries: informative,
    chromosomeStart,
    chromosomeEnd,
    mergeGap,
    trackType: 'parent',
    meta,
    markerEntries,
    stateField,
  })

  return rawSegments.filter(segment =>
    segment.lociCount >= 2 || segment.spanMb >= 2 || segment.resolvedCount >= 1,
  )
}

function buildSpecificParentSegments(entries, chromosomeStart, chromosomeEnd, parentKey, markerEntries) {
  const meta = PARENT_META[parentKey]
  const stateField = parentKey === 'mother' ? 'maternalCertain' : 'paternalCertain'
  const informative = entries.filter(entry =>
    entry.valid && (
      (parentKey === 'mother' && entry.maternalOnly) ||
      (parentKey === 'father' && entry.paternalOnly)
    ),
  )

  const rawSegments = buildSegmentsForEntries({
    entries: informative,
    chromosomeStart,
    chromosomeEnd,
    mergeGap: getMergeGap(entries),
    trackType: 'parent',
    meta,
    markerEntries,
    stateField,
  })

  return rawSegments.filter(segment =>
    segment.lociCount >= 2 || segment.spanMb >= 2 || segment.resolvedCount >= 1,
  )
}

function buildChromosomeSummary(chromosome, entries, markerEntries) {
  const sorted = [...entries].sort((left, right) => left.position - right.position)
  const chromosomeStart = sorted[0]?.position ?? 0
  const chromosomeEnd = sorted[sorted.length - 1]?.position ?? chromosomeStart
  const observedSpan = Math.max(1, chromosomeEnd - chromosomeStart)
  const motherSegments = buildParentSegments(sorted, chromosomeStart, chromosomeEnd, 'mother', markerEntries)
  const fatherSegments = buildParentSegments(sorted, chromosomeStart, chromosomeEnd, 'father', markerEntries)
  const motherSpecificSegments = buildSpecificParentSegments(sorted, chromosomeStart, chromosomeEnd, 'mother', markerEntries)
  const fatherSpecificSegments = buildSpecificParentSegments(sorted, chromosomeStart, chromosomeEnd, 'father', markerEntries)
  const conflictSegments = buildConflictSegments(sorted, chromosomeStart, chromosomeEnd, getMergeGap(sorted))
  const motherCoveragePercent = formatPercent(
    motherSegments.reduce((sum, segment) => sum + Math.max(1, segment.end - segment.start), 0) / observedSpan * 100,
  )
  const fatherCoveragePercent = formatPercent(
    fatherSegments.reduce((sum, segment) => sum + Math.max(1, segment.end - segment.start), 0) / observedSpan * 100,
  )

  return {
    chromosome,
    start: chromosomeStart,
    end: chromosomeEnd,
    spanMb: formatMb(Math.max(1, chromosomeEnd - chromosomeStart)),
    lociCount: sorted.length,
    informativeCount: sorted.filter(entry => entry.informative).length,
    violationCount: sorted.filter(entry => !entry.valid).length,
    resolvedCount: sorted.filter(entry => entry.fullyResolved).length,
    maternalOnlyCount: sorted.filter(entry => entry.maternalOnly).length,
    paternalOnlyCount: sorted.filter(entry => entry.paternalOnly).length,
    motherCoveragePercent,
    fatherCoveragePercent,
    motherSegments,
    fatherSegments,
    motherSpecificSegments,
    fatherSpecificSegments,
    conflictSegments,
  }
}

function buildLargestSegments(segments) {
  return [...segments]
    .sort((left, right) => {
      if (right.spanMb !== left.spanMb) return right.spanMb - left.spanMb
      if (right.lociCount !== left.lociCount) return right.lociCount - left.lociCount
      return compareChromosomeValues(left.chromosome, right.chromosome)
    })
    .slice(0, 8)
}

function buildHeadline({ child, mother, father, trioSummary, bestMaternal, bestPaternal }) {
  if (trioSummary.overlap === 0) {
    return `Недостатньо trio-SNP, щоб побудувати segment report для ${child.name}.`
  }

  if (bestMaternal && bestPaternal) {
    return `${child.name}: найбільший видимий блок від ${mother.name} на chr${bestMaternal.chromosome}, від ${father.name} на chr${bestPaternal.chromosome}.`
  }

  if (trioSummary.violations === 0) {
    return `${child.name} сумісна з ${mother.name} та ${father.name} без явних Mendelian conflict на trio-overlap.`
  }

  return `${child.name} сумісна з ${mother.name} та ${father.name} на більшості trio-SNP, але є Mendelian conflict.`
}

function buildSegmentNarrative(segment, personName) {
  if (!segment) return `Недостатньо інформативних SNP, щоб виділити великий блок від ${personName}.`
  if (segment.markerHits.length === 0) {
    return `Найбільший видимий блок від ${personName}: chr${segment.chromosome}, приблизно ${segment.startMb}-${segment.endMb} млн (${segment.spanMb} млн). У межах цього блоку немає curated SNP із поточної бази застосунку.`
  }

  const markerSummary = segment.markerHits
    .map(marker => `${marker.gene} (${marker.rsid})`)
    .join(', ')

  return `Найбільший видимий блок від ${personName}: chr${segment.chromosome}, приблизно ${segment.startMb}-${segment.endMb} млн (${segment.spanMb} млн). У межах блоку є curated маркери: ${markerSummary}.`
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

    trioEntries.push({
      chromosome: locus.chromosome,
      position: locus.position,
      rsid: locus.rsid,
      childGenotype,
      motherGenotype,
      fatherGenotype,
      ...analyzeTrioLocus(motherGenotype, fatherGenotype, childGenotype),
    })
  }

  for (const entry of trioEntries) {
    entry.maternalOnly = Boolean(entry.maternalCertain && !entry.paternalCertain)
    entry.paternalOnly = Boolean(entry.paternalCertain && !entry.maternalCertain)
  }

  const overlap = trioEntries.length
  const validCount = trioEntries.filter(entry => entry.valid).length
  const violations = trioEntries.filter(entry => !entry.valid)
  const informativeCount = trioEntries.filter(entry => entry.informative).length
  const resolvedCount = trioEntries.filter(entry => entry.fullyResolved).length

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

  const childMarkersByChromosome = new Map()
  for (const locus of child.loci) {
    const result = child.results?.[locus.rsid]
    if (!result) continue
    if (!childMarkersByChromosome.has(locus.chromosome)) {
      childMarkersByChromosome.set(locus.chromosome, [])
    }
    childMarkersByChromosome.get(locus.chromosome).push({
      ...locus,
      result,
    })
  }

  const byChromosome = new Map()
  for (const entry of trioEntries) {
    if (!byChromosome.has(entry.chromosome)) {
      byChromosome.set(entry.chromosome, [])
    }
    byChromosome.get(entry.chromosome).push(entry)
  }

  const chromosomes = [...byChromosome.entries()]
    .map(([chromosome, entries]) =>
      buildChromosomeSummary(chromosome, entries, childMarkersByChromosome.get(chromosome) ?? []),
    )
    .sort(compareChromosomeObjects)

  const maternalSpecificSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.motherSpecificSegments))
  const paternalSpecificSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.fatherSpecificSegments))
  const maternalSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.motherSegments))
  const paternalSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.fatherSegments))
  const bestMaternal = maternalSpecificSegments[0] ?? maternalSegments[0] ?? null
  const bestPaternal = paternalSpecificSegments[0] ?? paternalSegments[0] ?? null
  const motherChildPair = pairwise[0] ?? null
  const fatherChildPair = pairwise[1] ?? null
  const summary = {
    maternalOverlap: motherChildPair?.overlap ?? 0,
    paternalOverlap: fatherChildPair?.overlap ?? 0,
    trioAnchorSnp: trioSummary.overlap,
    informativeAnchorSnp: trioSummary.informativeCount,
    bestApproxCm: Math.max(bestMaternal?.approxCm ?? 0, bestPaternal?.approxCm ?? 0),
  }
  return {
    ready: true,
    headline: buildHeadline({ child, mother, father, trioSummary, bestMaternal, bestPaternal }),
    note: 'Це segment-style евристика на основі trio-informative SNP. Вона обʼєднує сусідні інформативні точки у довгі parental blocks, але не є повним фазингом і не рахує точні cM.',
    summary,
    trioSummary,
    pairwise,
    chromosomes,
    biggestMaternal: bestMaternal,
    biggestPaternal: bestPaternal,
    maternalNarrative: buildSegmentNarrative(bestMaternal, mother.name),
    paternalNarrative: buildSegmentNarrative(bestPaternal, father.name),
    topSegments: {
      mother: maternalSpecificSegments.length > 0 ? maternalSpecificSegments : maternalSegments,
      father: paternalSpecificSegments.length > 0 ? paternalSpecificSegments : paternalSegments,
    },
    violations: violations
      .sort((left, right) => compareChromosomeObjects(left, right) || left.position - right.position)
      .slice(0, 10),
  }
}

export async function analyzeFamilyAsync({ mother, father, child }) {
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
  for (let index = 0; index < child.loci.length; index += 1) {
    const locus = child.loci[index]
    const motherGenotype = mother.snps[locus.rsid]
    const fatherGenotype = father.snps[locus.rsid]
    const childGenotype = child.snps[locus.rsid]
    if (motherGenotype && fatherGenotype && childGenotype) {
      trioEntries.push({
        chromosome: locus.chromosome,
        position: locus.position,
        rsid: locus.rsid,
        childGenotype,
        motherGenotype,
        fatherGenotype,
        ...analyzeTrioLocus(motherGenotype, fatherGenotype, childGenotype),
      })
    }

    if (index > 0 && index % YIELD_INTERVAL === 0) {
      await yieldToBrowser()
    }
  }

  for (let index = 0; index < trioEntries.length; index += 1) {
    const entry = trioEntries[index]
    entry.maternalOnly = Boolean(entry.maternalCertain && !entry.paternalCertain)
    entry.paternalOnly = Boolean(entry.paternalCertain && !entry.maternalCertain)
  }

  const overlap = trioEntries.length
  const validCount = trioEntries.filter(entry => entry.valid).length
  const violations = trioEntries.filter(entry => !entry.valid)
  const informativeCount = trioEntries.filter(entry => entry.informative).length
  const resolvedCount = trioEntries.filter(entry => entry.fullyResolved).length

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
    await compareTwoPersonsAsync(mother, child, 'Мати ↔ дитина'),
    await compareTwoPersonsAsync(father, child, 'Батько ↔ дитина'),
    await compareTwoPersonsAsync(mother, father, 'Мати ↔ батько'),
  ]

  await yieldToBrowser()

  const childMarkersByChromosome = new Map()
  for (let index = 0; index < child.loci.length; index += 1) {
    const locus = child.loci[index]
    const result = child.results?.[locus.rsid]
    if (result) {
      if (!childMarkersByChromosome.has(locus.chromosome)) {
        childMarkersByChromosome.set(locus.chromosome, [])
      }
      childMarkersByChromosome.get(locus.chromosome).push({
        ...locus,
        result,
      })
    }

    if (index > 0 && index % YIELD_INTERVAL === 0) {
      await yieldToBrowser()
    }
  }

  const byChromosome = new Map()
  for (let index = 0; index < trioEntries.length; index += 1) {
    const entry = trioEntries[index]
    if (!byChromosome.has(entry.chromosome)) {
      byChromosome.set(entry.chromosome, [])
    }
    byChromosome.get(entry.chromosome).push(entry)

    if (index > 0 && index % YIELD_INTERVAL === 0) {
      await yieldToBrowser()
    }
  }

  const chromosomes = []
  for (const [chromosome, entries] of byChromosome.entries()) {
    chromosomes.push(
      buildChromosomeSummary(chromosome, entries, childMarkersByChromosome.get(chromosome) ?? []),
    )
    await yieldToBrowser()
  }
  chromosomes.sort(compareChromosomeObjects)

  const maternalSpecificSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.motherSpecificSegments))
  const paternalSpecificSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.fatherSpecificSegments))
  const maternalSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.motherSegments))
  const paternalSegments = buildLargestSegments(chromosomes.flatMap(chromosome => chromosome.fatherSegments))
  const bestMaternal = maternalSpecificSegments[0] ?? maternalSegments[0] ?? null
  const bestPaternal = paternalSpecificSegments[0] ?? paternalSegments[0] ?? null
  const motherChildPair = pairwise[0] ?? null
  const fatherChildPair = pairwise[1] ?? null
  const summary = {
    maternalOverlap: motherChildPair?.overlap ?? 0,
    paternalOverlap: fatherChildPair?.overlap ?? 0,
    trioAnchorSnp: trioSummary.overlap,
    informativeAnchorSnp: trioSummary.informativeCount,
    bestApproxCm: Math.max(bestMaternal?.approxCm ?? 0, bestPaternal?.approxCm ?? 0),
  }

  return {
    ready: true,
    headline: buildHeadline({ child, mother, father, trioSummary, bestMaternal, bestPaternal }),
    note: 'Це segment-style евристика на основі trio-informative SNP. Вона обʼєднує сусідні інформативні точки у довгі parental blocks, але не є повним фазингом і не рахує точні cM.',
    trioSummary,
    pairwise,
    chromosomes,
    biggestMaternal: bestMaternal,
    biggestPaternal: bestPaternal,
    maternalNarrative: buildSegmentNarrative(bestMaternal, mother.name),
    paternalNarrative: buildSegmentNarrative(bestPaternal, father.name),
    topSegments: {
      mother: maternalSpecificSegments.length > 0 ? maternalSpecificSegments : maternalSegments,
      father: paternalSpecificSegments.length > 0 ? paternalSpecificSegments : paternalSegments,
    },
    violations: violations
      .sort((left, right) => compareChromosomeObjects(left, right) || left.position - right.position)
      .slice(0, 10),
  }
}
