import { segmentCm, chromosomeTotalCm } from './geneticMap.js'

const CHROMOSOME_ORDER = [
  ...Array.from({ length: 22 }, (_, index) => String(index + 1)),
  'X',
  'Y',
  'MT',
]

const CHROMOSOME_LENGTHS = {
  1: 249250621,
  2: 243199373,
  3: 198022430,
  4: 191154276,
  5: 180915260,
  6: 171115067,
  7: 159138663,
  8: 146364022,
  9: 141213431,
  10: 135534747,
  11: 135006516,
  12: 133851895,
  13: 115169878,
  14: 107349540,
  15: 102531392,
  16: 90354753,
  17: 81195210,
  18: 78077248,
  19: 59128983,
  20: 63025520,
  21: 48129895,
  22: 51304566,
  X: 155270560,
  Y: 59373566,
  MT: 16569,
}


const ROLE_KEYWORDS = {
  motherName: ['mother', 'mom', 'mum', 'wife', 'мама', 'мат', 'дружина', 'olya', 'оля'],
  fatherName: ['father', 'dad', 'husband', 'тато', 'батько', 'папа', 'я', 'me', 'nazar', 'назар'],
  childName: ['child', 'daughter', 'son', 'kid', 'донька', 'дочка', 'дитина', 'син'],
}

const YIELD_INTERVAL = 12000

// ─── Параметри сегментів ──────────────────────────────────────────
//
// Стара версія використовувала MAX_ZERO_STREAK = 2 (закривала сегмент
// після 2 consecutive нульових позицій). Це не працює для parent-child:
// shared===0 буває лише ~5% позицій, тому сегмент ніколи не закривався
// і вся хромосома ставала одним гігантським сегментом.
//
// Нова версія: sliding window mismatch rate.
// Якщо у вікні останніх MISMATCH_WINDOW позицій частка mismatches
// перевищує MISMATCH_CLOSE_RATE — сегмент закривається.
//
const MAX_GAP_BP          = 10_000_000 // 10 Mb — міст через центромери (5-20 Mb без SNP)
const MIN_SEGMENT_SNP     = 25         // мінімум SNP у сегменті
const MISMATCH_WINDOW     = 150        // розмір sliding window
const MISMATCH_CLOSE_RATE = 0.04       // >4% IBS0 → закрити (parent-child ~0-1%, unrelated ~6%)
const MIN_CM              = 7.0        // мінімальний поріг cM (GEDmatch default = 7 cM)
const STRAND_COMPLEMENT   = { A: 'T', T: 'A', C: 'G', G: 'C' }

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

function compareChromosomeValues(left, right) {
  const leftIndex = CHROMOSOME_ORDER.indexOf(left)
  const rightIndex = CHROMOSOME_ORDER.indexOf(right)
  if (leftIndex === -1 && rightIndex === -1) return left.localeCompare(right)
  if (leftIndex === -1) return 1
  if (rightIndex === -1) return -1
  return leftIndex - rightIndex
}

function formatPercent(value) { return Math.round(value * 10) / 10 }
function formatMb(bpValue)    { return Math.round((bpValue / 1_000_000) * 10) / 10 }
function formatCm(value)      { return Math.round(value * 10) / 10 }

function relationHint(distancePercent) {
  if (distancePercent <= 24) return 'дуже близький профіль'
  if (distancePercent <= 31) return 'очікувано близький для прямої спорідненості'
  if (distancePercent <= 37) return 'помірно близький профіль'
  return 'більш віддалений профіль'
}

function chromosomeBp(chromosome) { return CHROMOSOME_LENGTHS[chromosome] ?? 1 }

function getCoveragePercent(spanBp, chromosome) {
  return formatPercent((spanBp / chromosomeBp(chromosome)) * 100)
}

function getDefaultChromosomeSummary(chromosome) {
  return { chromosome, observedLoci: 0, matchingLoci: 0, exactLoci: 0, mismatchLoci: 0, segments: [] }
}

function finalizeSegment(segments, current) {
  if (!current) return null

  const spanBp = Math.max(1, current.end - current.start)
  const approxCm = segmentCm(current.chromosome, current.start, current.end)

  // GEDmatch-style: відкидаємо за мінімальним порогом cM
  if (approxCm < MIN_CM) return null
  if (current.snpCount < MIN_SEGMENT_SNP) return null

  const percentStart = formatPercent((current.start / chromosomeBp(current.chromosome)) * 100)
  const percentWidth = Math.max(1.6, getCoveragePercent(spanBp, current.chromosome))
  const matchRate = current.snpCount > 0
      ? formatPercent((current.sharedScore / (current.snpCount * 2)) * 100)
      : 0

  segments.push({
    chromosome: current.chromosome,
    start: current.start,
    end: current.end,
    startMb: formatMb(current.start),
    endMb: formatMb(current.end),
    spanMb: formatMb(spanBp),
    approxCm: formatCm(approxCm),
    percentStart,
    percentWidth,
    coveragePercent: getCoveragePercent(spanBp, current.chromosome),
    snpCount: current.snpCount,
    halfMatchCount: current.halfMatchCount,
    exactMatchCount: current.exactMatchCount,
    mismatchCount: current.mismatchCount,
    matchRate,
  })

  return null
}

function rankSegments(segments) {
  return [...segments]
      .sort((left, right) => {
        if (right.approxCm !== left.approxCm) return right.approxCm - left.approxCm
        if (right.snpCount !== left.snpCount) return right.snpCount - left.snpCount
        if (right.spanMb !== left.spanMb) return right.spanMb - left.spanMb
        return compareChromosomeValues(left.chromosome, right.chromosome)
      })
      .slice(0, 12)
}

// ─── Sliding window ring buffer ────────────────────────────────────
// Зберігає останні MISMATCH_WINDOW результатів (0 або 1 для mismatch)
// і повертає поточну частку mismatches.
function createMismatchWindow() {
  const buf = new Uint8Array(MISMATCH_WINDOW)
  let pos = 0
  let sum = 0
  let filled = 0

  return {
    push(isMismatch) {
      const old = buf[pos]
      sum -= old
      const val = isMismatch ? 1 : 0
      buf[pos] = val
      sum += val
      pos = (pos + 1) % MISMATCH_WINDOW
      if (filled < MISMATCH_WINDOW) filled += 1
    },
    rate() {
      if (filled === 0) return 0
      return sum / filled
    },
    reset() {
      buf.fill(0)
      pos = 0
      sum = 0
      filled = 0
    },
  }
}

async function buildPairSegments(referencePerson, targetPerson, label, options = {}) {
  const referenceLoci = Array.isArray(options.referenceLoci)
      ? options.referenceLoci
      : (Array.isArray(referencePerson?.loci) ? referencePerson.loci : [])
  const targetSnps = targetPerson?.snps ?? {}

  if (!referenceLoci.length || !Object.keys(targetSnps).length) {
    return {
      key: label, label, overlap: 0,
      totalCm: 0,
      sharedAllelePercent: 0, distancePercent: 0,
      exactMatchPercent: 0, mismatchPercent: 0, halfMatchPercent: 0,
      largestSegment: null, segmentCount: 0, chromosomeCount: 0,
      chromosomes: [], topSegments: [],
      note: 'Недостатньо raw SNP для pairwise segment report.',
    }
  }

  const chromosomes = new Map()
  let overlap = 0
  let exactMatches = 0
  let halfMatches = 0
  let mismatches = 0
  let sharedAlleles = 0

  let current = null
  const segments = []
  const window = createMismatchWindow()

  function closeCurrent() {
    current = finalizeSegment(segments, current)
    window.reset()
  }

  for (let index = 0; index < referenceLoci.length; index += 1) {
    const locus = referenceLoci[index]
    const leftGenotype  = referencePerson.snps?.[locus.rsid]
    const rightGenotype = targetSnps[locus.rsid]

    if (!leftGenotype || !rightGenotype) {
      // Прогалина без SNP — не закриваємо одразу, але якщо є current і
      // позиція далеко — закриємо по дистанції нижче
      continue
    }

    // Пропускаємо strand-flipped SNP: якщо комплемент leftGenotype (A↔T, C↔G)
    // збігається з rightGenotype — це один і той самий алель, записаний
    // на різних ланцюгах. Залишати як IBS0 — хибний розрив сегменту.
    const leftCompSorted = leftGenotype.split('').map(a => STRAND_COMPLEMENT[a] ?? a).sort().join('')
    const rightSorted     = rightGenotype.split('').sort().join('')
    if (leftCompSorted === rightSorted) continue

    const chromosome = locus.chromosome
    const chromosomeSummary = chromosomes.get(chromosome) ?? getDefaultChromosomeSummary(chromosome)
    chromosomeSummary.observedLoci += 1
    chromosomes.set(chromosome, chromosomeSummary)

    const shared = sharedAlleleCount(leftGenotype, rightGenotype)
    overlap     += 1
    sharedAlleles += shared

    const isMismatch = shared === 0

    if (shared === 2 && leftGenotype === rightGenotype) {
      exactMatches += 1
      chromosomeSummary.exactLoci += 1
    } else if (shared >= 1) {
      halfMatches += 1
    } else {
      mismatches += 1
      chromosomeSummary.mismatchLoci += 1
    }

    if (shared >= 1) chromosomeSummary.matchingLoci += 1

    // ── Перевіряємо чи треба закрити поточний сегмент ──────────────
    if (current) {
      const gapTooLarge = chromosome !== current.chromosome
          || locus.position - current.lastPosition > MAX_GAP_BP

      if (gapTooLarge) {
        closeCurrent()
      } else {
        // Оновлюємо sliding window і перевіряємо mismatch rate
        window.push(isMismatch)
        if (window.rate() > MISMATCH_CLOSE_RATE) {
          closeCurrent()
        }
      }
    }

    // ── Відкриваємо або продовжуємо сегмент ────────────────────────
    if (shared >= 1) {
      if (!current) {
        current = {
          chromosome,
          start:        locus.position,
          end:          locus.position,
          lastPosition: locus.position,
          snpCount:     0,
          halfMatchCount:  0,
          exactMatchCount: 0,
          mismatchCount:   0,
          sharedScore:     0,
        }
        window.reset()
      }

      current.end          = locus.position
      current.lastPosition = locus.position
      current.snpCount    += 1
      current.sharedScore += shared

      if (shared === 2 && leftGenotype === rightGenotype) {
        current.exactMatchCount += 1
      } else {
        current.halfMatchCount  += 1
      }
    } else if (current) {
      // shared === 0, але вікно ще не закрило сегмент.
      // window.push() вже викликано вище в блоці перевірки gap/rate.
      current.mismatchCount   += 1
      current.lastPosition     = locus.position
    }

    if (index > 0 && index % YIELD_INTERVAL === 0) {
      await yieldToBrowser()
    }
  }

  closeCurrent()

  const processedChromosomes = [...chromosomes.values()]
      .sort((left, right) => compareChromosomeValues(left.chromosome, right.chromosome))
      .map(chromosome => {
        const chromosomeSegments = segments.filter(s => s.chromosome === chromosome.chromosome)
        const coverageBp = chromosomeSegments.reduce(
            (sum, s) => sum + Math.max(1, s.end - s.start), 0,
        )
        return {
          chromosome:     chromosome.chromosome,
          observedLoci:   chromosome.observedLoci,
          matchingLoci:   chromosome.matchingLoci,
          exactLoci:      chromosome.exactLoci,
          mismatchLoci:   chromosome.mismatchLoci,
          coveragePercent: getCoveragePercent(coverageBp, chromosome.chromosome),
          segments:       chromosomeSegments,
        }
      })

  const topSegments = rankSegments(segments)
  const largestSegment = topSegments[0] ?? null
  const totalCm = formatCm(segments.reduce((sum, s) => sum + s.approxCm, 0))
  const sharedAllelePercent = overlap > 0
      ? formatPercent((sharedAlleles / (overlap * 2)) * 100)
      : 0

  return {
    key:   label,
    label,
    totalCm,
    overlap,
    exactMatches,
    halfMatches,
    mismatches,
    sharedAllelePercent,
    distancePercent: formatPercent(100 - sharedAllelePercent),
    exactMatchPercent:  overlap > 0 ? formatPercent((exactMatches / overlap) * 100) : 0,
    halfMatchPercent:   overlap > 0 ? formatPercent((halfMatches  / overlap) * 100) : 0,
    mismatchPercent:    overlap > 0 ? formatPercent((mismatches   / overlap) * 100) : 0,
    segmentCount:    segments.length,
    chromosomeCount: processedChromosomes.filter(c => c.segments.length > 0).length,
    largestSegment,
    chromosomes: processedChromosomes,
    topSegments,
    note: relationHint(formatPercent(100 - sharedAllelePercent)),
  }
}

function buildTrioAnchorLoci(child, mother, father) {
  const childLoci = Array.isArray(child?.loci) ? child.loci : []
  const motherSnps = mother?.snps ?? {}
  const fatherSnps = father?.snps ?? {}

  return childLoci.filter(locus =>
      Boolean(child.snps?.[locus.rsid] && motherSnps[locus.rsid] && fatherSnps[locus.rsid]),
  )
}

function buildInformativeAnchorLoci(trioAnchorLoci, child, mother, father) {
  const childSnps = child?.snps ?? {}
  const motherSnps = mother?.snps ?? {}
  const fatherSnps = father?.snps ?? {}

  return trioAnchorLoci.filter(locus => {
    const rsid = locus.rsid
    const childGenotype = childSnps[rsid]
    const motherGenotype = motherSnps[rsid]
    const fatherGenotype = fatherSnps[rsid]
    if (!childGenotype || !motherGenotype || !fatherGenotype) return false

    // If parents have identical genotype, this SNP does not differentiate mother vs father.
    if (motherGenotype === fatherGenotype) return false

    const motherShared = sharedAlleleCount(childGenotype, motherGenotype)
    const fatherShared = sharedAlleleCount(childGenotype, fatherGenotype)

    // Keep only loci that can shift evidence towards one parent.
    return motherShared !== fatherShared
  })
}

function buildChromosomeRows(maternal, paternal, trioPainting = new Map()) {
  const chromosomeKeys = new Set([
    ...maternal.chromosomes.map(item => item.chromosome),
    ...paternal.chromosomes.map(item => item.chromosome),
  ])

  return [...chromosomeKeys]
      .sort(compareChromosomeValues)
      .map(chromosome => {
        const mother  = maternal.chromosomes.find(item => item.chromosome === chromosome)
        const father  = paternal.chromosomes.find(item => item.chromosome === chromosome)
        const painted = trioPainting.get(chromosome) ?? {}
        return {
          chromosome,
          spanMb: formatMb(chromosomeBp(chromosome)),
          motherCoveragePercent:  mother?.coveragePercent ?? 0,
          fatherCoveragePercent:  father?.coveragePercent ?? 0,
          motherObservedLoci:     mother?.observedLoci ?? 0,
          fatherObservedLoci:     father?.observedLoci ?? 0,
          motherSegments:         mother?.segments ?? [],
          fatherSegments:         father?.segments ?? [],
          motherTotalChromCm:     formatCm((mother?.segments ?? []).reduce((s, seg) => s + seg.approxCm, 0)),
          fatherTotalChromCm:     formatCm((father?.segments ?? []).reduce((s, seg) => s + seg.approxCm, 0)),
          motherSegCount:         (mother?.segments ?? []).length,
          fatherSegCount:         (father?.segments ?? []).length,
          motherPaintSegments:    painted.motherPaintSegments ?? [],
          fatherPaintSegments:    painted.fatherPaintSegments ?? [],
        }
      })
}

// Trio painting: for each informative locus (mom ≠ dad), assigns child's allele
// to the parent it most likely came from. Produces complementary, non-overlapping
// segments per chromosome — shows WHICH regions came from each parent.
function buildTrioPainting(child, mother, father) {
  const PAINT_GAP   = 5_000_000   // gap to close a painting segment
  const PAINT_MIN   = 10          // min SNPs to emit a segment

  const byChromosome = new Map()
  for (const locus of child.loci) {
    if (!byChromosome.has(locus.chromosome)) byChromosome.set(locus.chromosome, [])
    byChromosome.get(locus.chromosome).push(locus)
  }

  function closeSeg(segs, cur, chromosome) {
    if (!cur || cur.snpCount < PAINT_MIN) return
    const spanBp   = cur.end - cur.start
    const chromLen = chromosomeBp(chromosome)
    segs.push({
      chromosome,
      start:        cur.start,
      end:          cur.end,
      startMb:      formatMb(cur.start),
      endMb:        formatMb(cur.end),
      spanMb:       formatMb(spanBp),
      approxCm:     formatCm(segmentCm(chromosome, cur.start, cur.end)),
      percentStart: formatPercent((cur.start / chromLen) * 100),
      percentWidth: Math.max(0.5, getCoveragePercent(spanBp, chromosome)),
      snpCount:     cur.snpCount,
    })
  }

  const result = new Map()

  for (const [chromosome, loci] of byChromosome) {
    const sorted   = [...loci].sort((a, b) => a.position - b.position)
    const motherSegs = []
    const fatherSegs = []
    let mCur = null
    let fCur = null

    for (const locus of sorted) {
      const childGt  = child.snps?.[locus.rsid]
      const motherGt = mother.snps?.[locus.rsid]
      const fatherGt = father.snps?.[locus.rsid]
      if (!childGt || !motherGt || !fatherGt) continue
      if (motherGt === fatherGt) continue   // not informative

      const mShared = sharedAlleleCount(childGt, motherGt)
      const fShared = sharedAlleleCount(childGt, fatherGt)
      if (mShared === fShared) continue     // ambiguous

      const pos = locus.position

      if (mShared > fShared) {
        if (mCur && pos - mCur.end > PAINT_GAP) { closeSeg(motherSegs, mCur, chromosome); mCur = null }
        if (!mCur) mCur = { start: pos, end: pos, snpCount: 0 }
        mCur.end = pos; mCur.snpCount += 1
      } else {
        if (fCur && pos - fCur.end > PAINT_GAP) { closeSeg(fatherSegs, fCur, chromosome); fCur = null }
        if (!fCur) fCur = { start: pos, end: pos, snpCount: 0 }
        fCur.end = pos; fCur.snpCount += 1
      }
    }

    closeSeg(motherSegs, mCur, chromosome)
    closeSeg(fatherSegs, fCur, chromosome)
    result.set(chromosome, { motherPaintSegments: motherSegs, fatherPaintSegments: fatherSegs })
  }

  return result
}

function buildNarrative(pair) {
  if (!pair?.largestSegment) {
    return `Для пари ${pair?.label ?? 'n/a'} не виділився довгий shared segment.`
  }
  return `${pair.label}: найбільший сегмент на chr${pair.largestSegment.chromosome}, ≈${pair.largestSegment.approxCm} cM, ${pair.largestSegment.snpCount.toLocaleString()} SNP, ${pair.largestSegment.startMb}–${pair.largestSegment.endMb} млн.`
}

function buildHeadline(child, mother, father, maternal, paternal) {
  const mc = maternal.largestSegment ? `chr${maternal.largestSegment.chromosome} ${maternal.largestSegment.approxCm} cM` : 'n/a'
  const fc = paternal.largestSegment ? `chr${paternal.largestSegment.chromosome} ${paternal.largestSegment.approxCm} cM` : 'n/a'
  return `${child.name}: найбільший сегмент від ${mother.name} — ${mc}, від ${father.name} — ${fc}.`
}

export function getDefaultFamilyRoles(persons) {
  const used = new Set()
  const roles = { motherName: null, fatherName: null, childName: null }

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
    if (!roles.fatherName) { roles.fatherName = person.name; used.add(person.name); continue }
    if (!roles.motherName && !used.has(person.name)) { roles.motherName = person.name; used.add(person.name); continue }
    if (!roles.childName  && !used.has(person.name)) { roles.childName  = person.name; used.add(person.name) }
  }

  return roles
}

export async function analyzeFamilyAsync({ mother, father, child }) {
  if (!mother || !father || !child) {
    return { ready: false, message: 'Для family report треба вибрати мати / батько / дитина.' }
  }

  const roleNames = [mother.name, father.name, child.name]
  if (new Set(roleNames).size !== 3) {
    return { ready: false, message: 'Одна й та сама людина не може бути одночасно матір\'ю, батьком і дитиною.' }
  }

  if (!mother.snps || !father.snps || !child.snps || !child.loci?.length) {
    return { ready: false, message: 'Для family report потрібні raw SNP. Обери збережені кити з raw DNA або завантаж їх знову.' }
  }

  if (child.loci.length < 5000) {
    return {
      ready: false,
      message: 'Недостатньо SNP у дитини для стабільного сегмент-аналізу.',
    }
  }

  const maternal = await buildPairSegments(child, mother, `Дитина ↔ мати (${mother.name})`)
  const paternal = await buildPairSegments(child, father, `Дитина ↔ тато (${father.name})`)
  const parents  = await buildPairSegments(mother, father, 'Мати ↔ батько')

  const allLargest = [maternal.largestSegment, paternal.largestSegment].filter(Boolean)
  const bestSegment = allLargest.sort((l, r) => r.approxCm - l.approxCm)[0] ?? null

  return {
    ready: true,
    headline: buildHeadline(child, mother, father, maternal, paternal),
    note: 'GEDmatch-style pairwise IBD сегменти на всіх SNP. cM приблизні (нормалізовані по довжині хромосоми hg19). Сегменти pairwise, не phased.',
    summary: {
      kits: 3,
      maternalTotalCm:  maternal.totalCm,
      paternalTotalCm:  paternal.totalCm,
      maternalSegments: maternal.segmentCount,
      paternalSegments: paternal.segmentCount,
      bestApproxCm:     bestSegment?.approxCm ?? 0,
      bestChromosome:   bestSegment?.chromosome ?? null,
      totalSegments:    maternal.segmentCount + paternal.segmentCount,
    },
    pairwise: [maternal, paternal, parents],
    biggestMaternal:    maternal.largestSegment,
    biggestPaternal:    paternal.largestSegment,
    maternalNarrative:  buildNarrative(maternal),
    paternalNarrative:  buildNarrative(paternal),
    topSegments: {
      mother: maternal.topSegments,
      father: paternal.topSegments,
    },
    chromosomes: buildChromosomeRows(maternal, paternal, buildTrioPainting(child, mother, father)),
    warnings: [
      'Сегменти pairwise, а не phased inheritance blocks.',
      'cM приблизні — нормалізовані по довжині хромосоми hg19/build37.',
    ],
  }
}
