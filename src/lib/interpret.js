import { SNP_DB } from './snpDatabase.js'

/**
 * Інтерпретує генотип для конкретного SNP
 * Враховує що MyHeritage звітує на + стренді
 * Генотипи нормалізовані (відсортовані), тому GA == AG
 */
export function interpretSNP(rsid, rawGenotype) {
  const snp = SNP_DB[rsid]
  if (!snp || !rawGenotype) return null

  // Нормалізуємо
  const genotype = [rawGenotype[0], rawGenotype[1]].sort().join('')

  const ref  = snp.ref
  const risk = snp.risk

  // Формуємо всі можливі варіанти (відсортовані)
  const refRef  = [ref,  ref ].sort().join('')
  const refRisk = [ref,  risk].sort().join('')
  const riskRisk= [risk, risk].sort().join('')

  // Перевіряємо альтернативний ризиковий алель (для RFC1 та інших)
  const altRisk = snp.altRisk
  let status

  if (genotype === riskRisk) {
    status = 'hom_risk'
  } else if (genotype === refRef) {
    status = 'normal'
  } else if (genotype === refRisk) {
    status = 'het'
  } else if (altRisk) {
    // Спроба з альтернативним алелем
    const altRefRisk  = [ref, altRisk].sort().join('')
    const altRiskRisk = [altRisk, altRisk].sort().join('')
    if (genotype === altRiskRisk) status = 'hom_risk'
    else if (genotype === altRefRisk) status = 'het'
    else status = 'unknown'
  } else {
    status = 'unknown'
  }

  const impact = snp.impact[status]

  return {
    rsid,
    gene: snp.gene,
    variant: snp.variant,
    category: snp.category,
    genotype: rawGenotype,
    status,
    severity: impact?.severity ?? 0,
    label: impact?.label ?? 'Невідомо',
    color: impact?.color ?? 'gray',
    description: snp.description,
    effect: snp.effect,
    recs: snp.recs ?? [],
  }
}

/**
 * Аналізує всі SNP для однієї людини
 */
export function analyzePerson(snps) {
  const results = {}

  for (const [rsid, genotype] of Object.entries(snps)) {
    if (SNP_DB[rsid]) {
      const result = interpretSNP(rsid, genotype)
      if (result) results[rsid] = result
    }
  }

  return results
}

/**
 * Порівнює результати кількох людей
 */
export function comparePersons(persons) {
  const allRsids = new Set()
  persons.forEach(p => Object.keys(p.results).forEach(r => allRsids.add(r)))

  const comparison = []

  for (const rsid of allRsids) {
    const snp = SNP_DB[rsid]
    if (!snp) continue

    const row = {
      rsid,
      gene: snp.gene,
      variant: snp.variant,
      category: snp.category,
      description: snp.description,
      effect: snp.effect,
      recs: snp.recs,
      persons: persons.map(p => p.results[rsid] ?? null),
    }

    comparison.push(row)
  }

  // Сортуємо: спочатку найсерйозніші (max severity серед всіх людей)
  comparison.sort((a, b) => {
    const maxA = Math.max(...a.persons.map(p => p?.severity ?? 0))
    const maxB = Math.max(...b.persons.map(p => p?.severity ?? 0))
    if (maxB !== maxA) return maxB - maxA
    return a.gene.localeCompare(b.gene)
  })

  return comparison
}

/**
 * Підсумкова статистика по людині
 */
export function getSummary(results) {
  const items = Object.values(results)
  return {
    total:    items.length,
    normal:   items.filter(r => r.status === 'normal').length,
    het:      items.filter(r => r.status === 'het').length,
    hom_risk: items.filter(r => r.status === 'hom_risk').length,
    unknown:  items.filter(r => r.status === 'unknown').length,
    topIssues: items
      .filter(r => r.severity > 0)
      .sort((a, b) => b.severity - a.severity)
      .slice(0, 5),
  }
}
