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

const YIELD_INTERVAL = 12000

function yieldToBrowser() {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function formatPercent(value) {
  return Math.round(value * 10) / 10
}

function formatMb(bpValue) {
  return Math.round((bpValue / 1000000) * 10) / 10
}

function splitGenotype(genotype) {
  if (!genotype || genotype.length !== 2) return []
  return [genotype[0], genotype[1]]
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

function sharedAlleleCount(leftGenotype, rightGenotype) {
  const remaining = splitGenotype(rightGenotype)
  let shared = 0

  for (const allele of splitGenotype(leftGenotype)) {
    const index = remaining.indexOf(allele)
    if (index !== -1) {
      shared += 1
      remaining.splice(index, 1)
    }
  }

  return shared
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
        validTransmissions.push({ maternalAllele, paternalAllele })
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

function createBin() {
  return {
    minPos: null,
    maxPos: null,
    total: 0,
    valid: 0,
    informative: 0,
    fullyResolved: 0,
    motherResolved: 0,
    fatherResolved: 0,
    motherOnly: 0,
    fatherOnly: 0,
    motherAlleles: { A: 0, C: 0, G: 0, T: 0 },
    fatherAlleles: { A: 0, C: 0, G: 0, T: 0 },
  }
}

function getDominantAllele(counts) {
  let allele = null
  let count = 0
  for (const [key, value] of Object.entries(counts)) {
    if (value > count) {
      allele = key
      count = value
    }
  }
  return allele
}

function buildBlocksFromBins({ bins, chromosome, chromosomeStart, chromosomeEnd, parentKey }) {
  const observedSpan = Math.max(1, chromosomeEnd - chromosomeStart)
  const chromLength = CHROMOSOME_LENGTHS[chromosome] ?? observedSpan
  const chromTotalCm = CHROMOSOME_CM[chromosome] ?? 100
  const supportKey = parentKey === 'mother' ? 'motherResolved' : 'fatherResolved'
  const alleleKey = parentKey === 'mother' ? 'motherAlleles' : 'fatherAlleles'
  const label = parentKey === 'mother' ? 'Від мами' : 'Від тата'
  const blocks = []
  let current = null
  let gapBins = 0

  function closeCurrent() {
    if (!current) return
    const spanBp = Math.max(1, current.maxPos - current.minPos)
    const supportShare = current.informative > 0 ? formatPercent((current.support / current.informative) * 100) : 0
    blocks.push({
      chromosome,
      parentKey,
      label,
      start: current.minPos,
      end: current.maxPos,
      startMb: formatMb(current.minPos),
      endMb: formatMb(current.maxPos),
      spanMb: formatMb(spanBp),
      approxCm: formatPercent((spanBp / chromLength) * chromTotalCm),
      percentStart: formatPercent(((current.minPos - chromosomeStart) / observedSpan) * 100),
      percentWidth: Math.max(2, formatPercent((spanBp / observedSpan) * 100)),
      lociCount: current.support,
      informativeCount: current.informative,
      resolvedCount: current.fullyResolved,
      confidencePercent: supportShare,
      transmittedAllele: current.dominantAllele,
      binCount: current.binCount,
    })
    current = null
    gapBins = 0
  }

  for (const bin of bins) {
    const support = bin[supportKey]
    const dominantAllele = getDominantAllele(bin[alleleKey])
    const isActive = support > 0 && bin.minPos !== null

    if (!isActive) {
      gapBins += 1
      if (gapBins > 1) {
        closeCurrent()
      }
      continue
    }

    if (
      !current ||
      gapBins > 1 ||
      (current.dominantAllele && dominantAllele && current.dominantAllele !== dominantAllele)
    ) {
      closeCurrent()
      current = {
        minPos: bin.minPos,
        maxPos: bin.maxPos,
        support: 0,
        informative: 0,
        fullyResolved: 0,
        binCount: 0,
        dominantAllele,
      }
    }

    current.minPos = Math.min(current.minPos, bin.minPos)
    current.maxPos = Math.max(current.maxPos, bin.maxPos)
    current.support += support
    current.informative += bin.informative
    current.fullyResolved += bin.fullyResolved
    current.binCount += 1
    if (!current.dominantAllele && dominantAllele) {
      current.dominantAllele = dominantAllele
    }
    gapBins = 0
  }

  closeCurrent()

  return blocks.filter(block => block.lociCount >= 6 || block.spanMb >= 8 || block.binCount >= 2)
}

function buildChromosomeSummary(chromosome, entries) {
  const sorted = [...entries].sort((left, right) => left.position - right.position)
  const chromosomeStart = sorted[0]?.position ?? 0
  const chromosomeEnd = sorted[sorted.length - 1]?.position ?? chromosomeStart
  const observedSpan = Math.max(1, chromosomeEnd - chromosomeStart)
  const binCount = clamp(Math.round(observedSpan / 4500000), 20, 64)
  const bins = Array.from({ length: binCount }, createBin)

  for (const entry of sorted) {
    const ratio = observedSpan > 0 ? (entry.position - chromosomeStart) / observedSpan : 0
    const binIndex = clamp(Math.floor(ratio * binCount), 0, binCount - 1)
    const bin = bins[binIndex]
    bin.total += 1
    bin.valid += entry.valid ? 1 : 0
    bin.informative += entry.informative ? 1 : 0
    bin.fullyResolved += entry.fullyResolved ? 1 : 0
    bin.minPos = bin.minPos === null ? entry.position : Math.min(bin.minPos, entry.position)
    bin.maxPos = bin.maxPos === null ? entry.position : Math.max(bin.maxPos, entry.position)

    if (entry.maternalCertain) {
      bin.motherResolved += 1
      if (bin.motherAlleles[entry.maternalCertain] !== undefined) {
        bin.motherAlleles[entry.maternalCertain] += 1
      }
    }

    if (entry.paternalCertain) {
      bin.fatherResolved += 1
      if (bin.fatherAlleles[entry.paternalCertain] !== undefined) {
        bin.fatherAlleles[entry.paternalCertain] += 1
      }
    }

    if (entry.maternalOnly) bin.motherOnly += 1
    if (entry.paternalOnly) bin.fatherOnly += 1
  }

  const motherSegments = buildBlocksFromBins({
    bins,
    chromosome,
    chromosomeStart,
    chromosomeEnd,
    parentKey: 'mother',
  })
  const fatherSegments = buildBlocksFromBins({
    bins,
    chromosome,
    chromosomeStart,
    chromosomeEnd,
    parentKey: 'father',
  })

  const chromLength = CHROMOSOME_LENGTHS[chromosome] ?? Math.max(1, observedSpan)
  const motherCoveragePercent = formatPercent(
    motherSegments.reduce((sum, s) => sum + Math.max(1, s.end - s.start), 0) / chromLength * 100,
  )
  const fatherCoveragePercent = formatPercent(
    fatherSegments.reduce((sum, s) => sum + Math.max(1, s.end - s.start), 0) / chromLength * 100,
  )

  return {
    chromosome,
    spanMb: formatMb(observedSpan),
    trioLociCount: sorted.length,
    informativeCount: sorted.filter(entry => entry.informative).length,
    resolvedCount: sorted.filter(entry => entry.fullyResolved).length,
    maternalResolvedCount: sorted.filter(entry => Boolean(entry.maternalCertain)).length,
    paternalResolvedCount: sorted.filter(entry => Boolean(entry.paternalCertain)).length,
    maternalOnlyCount: sorted.filter(entry => entry.maternalOnly).length,
    paternalOnlyCount: sorted.filter(entry => entry.paternalOnly).length,
    motherSegments,
    fatherSegments,
    motherCoveragePercent,
    fatherCoveragePercent,
  }
}

function selectBestBlock(blocks) {
  return [...blocks].sort((left, right) => {
    if (right.lociCount !== left.lociCount) return right.lociCount - left.lociCount
    if (right.spanMb !== left.spanMb) return right.spanMb - left.spanMb
    return compareChromosomeValues(left.chromosome, right.chromosome)
  })[0] ?? null
}

function buildTopBlocks(chromosomes, parentKey) {
  const blocks = chromosomes.flatMap(chromosome => parentKey === 'mother' ? chromosome.motherSegments : chromosome.fatherSegments)
  return [...blocks]
    .sort((left, right) => {
      if (right.lociCount !== left.lociCount) return right.lociCount - left.lociCount
      if (right.spanMb !== left.spanMb) return right.spanMb - left.spanMb
      return compareChromosomeValues(left.chromosome, right.chromosome)
    })
    .slice(0, 12)
}

function buildHeadline({ child, mother, father, bestMaternal, bestPaternal, trioSummary }) {
  if (trioSummary.overlap === 0) {
    return `Недостатньо trio-SNP, щоб побудувати family report для ${child.name}.`
  }

  if (bestMaternal && bestPaternal) {
    return `${child.name}: найбільший материнський блок на chr${bestMaternal.chromosome}, найбільший батьківський блок на chr${bestPaternal.chromosome}.`
  }

  return `${child.name}: trio-report побудований по спільних SNP для ${mother.name} і ${father.name}.`
}

function buildNarrative(block, personName) {
  if (!block) {
    return `Недостатньо стабільного trio-сигналу, щоб виділити великий блок від ${personName}.`
  }

  return `Найстабільніший блок від ${personName}: chr${block.chromosome}, ${block.startMb}-${block.endMb} млн, ≈${block.approxCm} cM, ${block.lociCount} підтримуючих SNP.`
}

function emptyReport(message) {
  return {
    ready: false,
    message,
  }
}

function buildTrioSummary(entries) {
  const overlap = entries.length
  const validCount = entries.filter(entry => entry.valid).length
  const informativeCount = entries.filter(entry => entry.informative).length
  const resolvedCount = entries.filter(entry => entry.fullyResolved).length
  const violations = entries.filter(entry => !entry.valid)

  return {
    overlap,
    validCount,
    informativeCount,
    resolvedCount,
    violations,
    validRate: overlap > 0 ? formatPercent((validCount / overlap) * 100) : 0,
  }
}

function buildFinalReport({ mother, father, child, trioEntries, pairwise }) {
  const byChromosome = new Map()
  for (const entry of trioEntries) {
    if (!byChromosome.has(entry.chromosome)) {
      byChromosome.set(entry.chromosome, [])
    }
    byChromosome.get(entry.chromosome).push(entry)
  }

  const chromosomes = [...byChromosome.entries()]
    .map(([chromosome, entries]) => buildChromosomeSummary(chromosome, entries))
    .sort(compareChromosomeObjects)

  const trioSummary = buildTrioSummary(trioEntries)
  const motherBlocks = buildTopBlocks(chromosomes, 'mother')
  const fatherBlocks = buildTopBlocks(chromosomes, 'father')
  const biggestMaternal = selectBestBlock(motherBlocks)
  const biggestPaternal = selectBestBlock(fatherBlocks)
  const motherChildPair = pairwise[0] ?? null
  const fatherChildPair = pairwise[1] ?? null

  return {
    ready: true,
    headline: buildHeadline({ child, mother, father, bestMaternal: biggestMaternal, bestPaternal: biggestPaternal, trioSummary }),
    note: 'Family report побудований як легкий trio-view: ми використовуємо тільки SNP, де є дані в мами, тата й дитини, і агрегуємо їх у великі parental blocks без важкого full-resolution painter.',
    summary: {
      maternalOverlap: motherChildPair?.overlap ?? 0,
      paternalOverlap: fatherChildPair?.overlap ?? 0,
      trioAnchorSnp: trioSummary.overlap,
      informativeAnchorSnp: trioSummary.informativeCount,
      fullyResolvedSnp: trioSummary.resolvedCount,
      bestApproxCm: Math.max(biggestMaternal?.approxCm ?? 0, biggestPaternal?.approxCm ?? 0),
    },
    trioSummary,
    pairwise,
    chromosomes,
    biggestMaternal,
    biggestPaternal,
    maternalNarrative: buildNarrative(biggestMaternal, mother.name),
    paternalNarrative: buildNarrative(biggestPaternal, father.name),
    topSegments: {
      mother: motherBlocks,
      father: fatherBlocks,
    },
    warnings: trioSummary.violations
      .sort((left, right) => compareChromosomeObjects(left, right) || left.position - right.position)
      .slice(0, 10)
      .map(item => `Mendelian conflict: chr${item.chromosome} ${item.rsid} @ ${formatMb(item.position)} млн`),
  }
}

function validateRoles({ mother, father, child }) {
  if (!mother || !father || !child) {
    return 'Для family report треба вибрати мати / батько / дитина.'
  }

  if (new Set([mother.name, father.name, child.name]).size !== 3) {
    return 'Одна й та сама людина не може бути одночасно матірʼю, батьком і дитиною.'
  }

  if (!mother.snps || !father.snps || !child.snps || !child.loci) {
    return 'Для family report потрібні raw SNP поточної сесії. Якщо сторінку перезавантажували, ці три набори треба завантажити заново.'
  }

  return null
}

function buildTrioEntriesSync({ mother, father, child }) {
  const trioEntries = []
  for (const locus of child.loci) {
    const motherGenotype = mother.snps[locus.rsid]
    const fatherGenotype = father.snps[locus.rsid]
    const childGenotype = child.snps[locus.rsid]
    if (!motherGenotype || !fatherGenotype || !childGenotype) continue

    const trio = analyzeTrioLocus(motherGenotype, fatherGenotype, childGenotype)
    trioEntries.push({
      chromosome: locus.chromosome,
      position: locus.position,
      rsid: locus.rsid,
      motherGenotype,
      fatherGenotype,
      childGenotype,
      ...trio,
      maternalOnly: Boolean(trio.maternalCertain && !trio.paternalCertain),
      paternalOnly: Boolean(trio.paternalCertain && !trio.maternalCertain),
    })
  }
  return trioEntries
}

async function buildTrioEntriesAsync({ mother, father, child }) {
  const trioEntries = []
  for (let index = 0; index < child.loci.length; index += 1) {
    const locus = child.loci[index]
    const motherGenotype = mother.snps[locus.rsid]
    const fatherGenotype = father.snps[locus.rsid]
    const childGenotype = child.snps[locus.rsid]
    if (motherGenotype && fatherGenotype && childGenotype) {
      const trio = analyzeTrioLocus(motherGenotype, fatherGenotype, childGenotype)
      trioEntries.push({
        chromosome: locus.chromosome,
        position: locus.position,
        rsid: locus.rsid,
        motherGenotype,
        fatherGenotype,
        childGenotype,
        ...trio,
        maternalOnly: Boolean(trio.maternalCertain && !trio.paternalCertain),
        paternalOnly: Boolean(trio.paternalCertain && !trio.maternalCertain),
      })
    }

    if (index > 0 && index % YIELD_INTERVAL === 0) {
      await yieldToBrowser()
    }
  }
  return trioEntries
}

export function getDefaultFamilyRoles(persons) {
  const used = new Set()
  const roles = {
    motherName: null,
    fatherName: null,
    childName: null,
  }

  for (const person of persons) {
    const lowerName = person.name.toLowerCase()
    for (const [role, keywords] of Object.entries(ROLE_KEYWORDS)) {
      if (!roles[role] && keywords.some(keyword => lowerName.includes(keyword))) {
        roles[role] = person.name
        used.add(person.name)
      }
    }
  }

  for (const person of persons) {
    if (!roles.fatherName && !used.has(person.name)) {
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
  const validationError = validateRoles({ mother, father, child })
  if (validationError) return emptyReport(validationError)

  const trioEntries = buildTrioEntriesSync({ mother, father, child })
  const pairwise = [
    compareTwoPersons(mother, child, 'Мати ↔ дитина'),
    compareTwoPersons(father, child, 'Батько ↔ дитина'),
    compareTwoPersons(mother, father, 'Мати ↔ батько'),
  ]

  return buildFinalReport({ mother, father, child, trioEntries, pairwise })
}

export async function analyzeFamilyAsync({ mother, father, child }) {
  const validationError = validateRoles({ mother, father, child })
  if (validationError) return emptyReport(validationError)

  const trioEntries = await buildTrioEntriesAsync({ mother, father, child })
  const pairwise = [
    await compareTwoPersonsAsync(mother, child, 'Мати ↔ дитина'),
    await compareTwoPersonsAsync(father, child, 'Батько ↔ дитина'),
    await compareTwoPersonsAsync(mother, father, 'Мати ↔ батько'),
  ]

  return buildFinalReport({ mother, father, child, trioEntries, pairwise })
}
