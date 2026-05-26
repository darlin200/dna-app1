<script>
  import { onMount } from 'svelte'
  import { fade, fly, scale } from 'svelte/transition'
  import { parseFile } from './lib/parseCSV.js'
  import { analyzePerson, comparePersons, getSummary } from './lib/interpret.js'
  import { estimateAncestry } from './lib/ancestry.js'
  import { analyzeFamilyAsync, getDefaultFamilyRoles } from './lib/familyQuick.js'
  import { clearRawProfiles, deleteRawProfile, loadRawProfiles, saveRawProfile } from './lib/profileStorage.js'
  import { CATEGORIES } from './lib/snpDatabase.js'

  const STORAGE_KEY = 'dna-analyzer-persons-v1'

  function loadInitialState() {
    const emptyState = {
      persons: [],
      activeView: 'upload',
      activeCategory: 'all',
      activePerson: null,
      familyRoles: {
        motherName: null,
        fatherName: null,
        childName: null,
      },
    }

    try {
      if (typeof localStorage === 'undefined') {
        return emptyState
      }

      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) {
        return emptyState
      }

      const savedState = JSON.parse(raw)
      const savedPersons = Array.isArray(savedState) ? savedState : savedState?.persons
      if (!Array.isArray(savedPersons) || savedPersons.length === 0) {
        return emptyState
      }

      const restoredActivePerson =
        savedPersons.find(person => person.name === savedState?.activePersonName) ?? savedPersons[0]
      let restoredView = savedState?.activeView ?? (savedPersons.length > 1 ? 'compare' : 'single')
      if (restoredView === 'compare' && savedPersons.length < 2) {
        restoredView = 'single'
      }
      if (restoredView === 'family' && savedPersons.length < 3) {
        restoredView = savedPersons.length > 1 ? 'compare' : 'single'
      }

      return {
        persons: savedPersons,
        activeView: restoredView,
        activeCategory: savedState?.activeCategory ?? 'all',
        activePerson: restoredActivePerson,
        familyRoles: savedState?.familyRoles ?? emptyState.familyRoles,
      }
    } catch (err) {
      console.error('Failed to restore saved DNA sessions', err)
      try {
        localStorage.removeItem(STORAGE_KEY)
      } catch {}
      return emptyState
    }
  }

  const initialState = loadInitialState()

  let persons = initialState.persons.map((person, index) => ({
    ...person,
    id: person.id ?? `legacy-${index}-${person.name}`,
  }))
  let activeView = initialState.activeView
  let activePerson = persons.find(person => person.name === initialState.activePerson?.name) ?? null
  let activeCategory = initialState.activeCategory
  let familyRoles = normalizeFamilyRoles(initialState.familyRoles, persons)
  let familyFocusParent = 'father'
  let familyLoading = false
  let familyComputeToken = 0
  let loading = false
  let restoringRaw = false
  let familyReport = {
    ready: false,
    message: 'Вибери кити й запусти family report вручну.',
  }
  let error = ''

  let familyKits = { mother: null, father: null, child: null }
  let familyKitLoading = { mother: false, father: false, child: false }
  let familyKitError = { mother: '', father: '', child: '' }

  const COLORS = ['#46b4ff', '#1dd1a1', '#ff7a59', '#8a7dff', '#f2a93b']

  function createProfileId(fileName) {
    const random = Math.random().toString(36).slice(2, 10)
    const normalized = fileName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    return `${normalized || 'dna-profile'}-${Date.now()}-${random}`
  }

  function normalizeFamilyRoles(currentRoles, people) {
    const defaults = getDefaultFamilyRoles(people)
    const byName = new Set(people.map(person => person.name))

    const normalized = {
      motherName: byName.has(currentRoles?.motherName) ? currentRoles.motherName : defaults.motherName,
      fatherName: byName.has(currentRoles?.fatherName) ? currentRoles.fatherName : defaults.fatherName,
      childName: byName.has(currentRoles?.childName) ? currentRoles.childName : defaults.childName,
    }

    const used = new Set()
    for (const role of ['motherName', 'fatherName', 'childName']) {
      const value = normalized[role]
      if (!value || used.has(value)) {
        normalized[role] = null
        continue
      }
      used.add(value)
    }

    for (const role of ['motherName', 'fatherName', 'childName']) {
      if (normalized[role]) continue
      const fallback = people.find(person => !used.has(person.name))
      if (!fallback) continue
      normalized[role] = fallback.name
      used.add(fallback.name)
    }

    return normalized
  }

  function withAlpha(hexColor, alpha) {
    if (!hexColor) return `rgba(156, 177, 212, ${alpha})`
    const value = hexColor.replace('#', '')
    const normalized = value.length === 3
      ? value.split('').map(char => char + char).join('')
      : value
    const intValue = Number.parseInt(normalized, 16)
    if (!Number.isFinite(intValue)) return `rgba(156, 177, 212, ${alpha})`

    const red = (intValue >> 16) & 255
    const green = (intValue >> 8) & 255
    const blue = intValue & 255
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`
  }

  function serializeState() {
    return {
      persons: persons.map(({ snps, loci, ...person }) => person),
      activeView,
      activeCategory,
      activePersonName: activePerson?.name ?? null,
      familyRoles,
    }
  }

  function invalidateFamilyReport(message = 'Параметри family report змінилися. Натисни "Порахувати family report".') {
    familyComputeToken += 1
    familyLoading = false
    familyReport = {
      ready: false,
      message,
    }
  }

  function updateFamilyRole(role, value) {
    familyRoles = {
      ...familyRoles,
      [role]: value,
    }
    invalidateFamilyReport()
  }

  function persistPersons() {
    try {
      if (persons.length === 0) {
        localStorage.removeItem(STORAGE_KEY)
        return
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeState()))
    } catch (err) {
      console.error('Failed to persist DNA sessions', err)
      error = 'Не вдалося зберегти локальну сесію в браузері'
    }
  }

  async function hydrateRawProfiles() {
    if (persons.length === 0) return

    const profileIds = persons.map(person => person.id).filter(Boolean)
    if (profileIds.length === 0) return

    restoringRaw = true

    try {
      const rawProfiles = await loadRawProfiles(profileIds)
      if (rawProfiles.size === 0) return

      const hydratedPersons = persons.map(person => {
        const raw = rawProfiles.get(person.id)
        if (!raw) return person
        return {
          ...person,
          snps: raw.snps,
          loci: raw.loci,
        }
      })

      persons = hydratedPersons
      if (activePerson) {
        activePerson = hydratedPersons.find(person => person.name === activePerson.name) ?? hydratedPersons[0] ?? null
      }
    } catch (err) {
      console.error('Failed to restore raw DNA profiles', err)
      error = 'Не вдалося відновити raw DNA з локального сховища браузера'
    } finally {
      restoringRaw = false
    }
  }

  function clearSavedPersons() {
    persons = []
    activePerson = null
    activeView = 'upload'
    familyRoles = {
      motherName: null,
      fatherName: null,
      childName: null,
    }
    localStorage.removeItem(STORAGE_KEY)
    clearRawProfiles().catch(err => console.error('Failed to clear raw DNA storage', err))
    familyReport = {
      ready: false,
      message: 'Вибери кити й запусти family report вручну.',
    }
  }

  async function handleFamilyRoleFile(role, event) {
    const file = event.target.files[0]
    if (!file) return

    familyKitLoading = { ...familyKitLoading, [role]: true }
    familyKitError = { ...familyKitError, [role]: '' }
    invalidateFamilyReport()

    try {
      const { snps, loci, format, count } = await parseFile(file)
      const name = file.name.replace(/\.(csv|txt|zip)$/i, '').replace(/_/g, ' ')
      const results = analyzePerson(snps)
      const summary = getSummary(results)
      const ancestry = estimateAncestry(snps)
      const color = role === 'mother' ? '#1dd1a1' : role === 'father' ? '#46b4ff' : '#ff7a59'
      familyKits = { ...familyKits, [role]: { name, format, snpCount: count, snps, loci, results, summary, ancestry, color } }
    } catch (err) {
      familyKitError = { ...familyKitError, [role]: err.message }
    } finally {
      familyKitLoading = { ...familyKitLoading, [role]: false }
    }
    event.target.value = ''
  }

  async function handleFiles(event) {
    const files = Array.from(event.target.files)
    if (!files.length) return

    loading = true
    error = ''

    for (const file of files) {
      try {
        const { snps, loci, format, count } = await parseFile(file)
        const name = file.name.replace(/\.(csv|txt)$/i, '').replace(/_/g, ' ')
        const results = analyzePerson(snps)
        const summary = getSummary(results)
        const ancestry = estimateAncestry(snps)
        const color = COLORS[persons.length % COLORS.length]
        const id = createProfileId(file.name)
        const profile = { id, name, format, snpCount: count, snps, loci, results, summary, ancestry, color }

        await saveRawProfile(profile)
        persons = [...persons, profile]
      } catch (err) {
        error = err.message
      }
    }

    loading = false
    if (persons.length > 0) {
      activePerson = persons[0]
      activeView = persons.length > 1 ? 'compare' : 'single'
    }
    familyRoles = normalizeFamilyRoles(familyRoles, persons)
    invalidateFamilyReport('Склад сім’ї змінився. Натисни "Порахувати family report".')

    event.target.value = ''
  }

  function removePerson(idx) {
    const removedPerson = persons[idx]
    const remainingPersons = persons.filter((_, i) => i !== idx)
    persons = remainingPersons
    deleteRawProfile(removedPerson?.id).catch(err => console.error('Failed to remove raw DNA profile', err))

    if (remainingPersons.length === 0) {
      activeView = 'upload'
      activePerson = null
    } else if (activePerson === removedPerson) {
      activePerson = remainingPersons[0]
    }
    familyRoles = normalizeFamilyRoles(familyRoles, remainingPersons)
    invalidateFamilyReport('Склад сім’ї змінився. Натисни "Порахувати family report".')
  }

  function viewPerson(p) {
    activePerson = p
    activeView = 'single'
  }

  async function runFamilyReport() {
    const token = ++familyComputeToken
    familyLoading = true
    familyReport = {
      ready: false,
      message: 'Family report обчислюється.',
    }

    try {
      await new Promise(resolve => setTimeout(resolve, 0))
      const report = await analyzeFamilyAsync({
        mother: motherPerson,
        father: fatherPerson,
        child: childPerson,
      })

      if (token !== familyComputeToken) return
      familyReport = report
    } catch (err) {
      console.error('Failed to build family report', err)
      if (token !== familyComputeToken) return
      familyReport = {
        ready: false,
        message: 'Не вдалося зібрати family report.',
      }
      error = 'Помилка під час family analysis'
    } finally {
      if (token === familyComputeToken) {
        familyLoading = false
      }
    }
  }

  onMount(() => {
    hydrateRawProfiles()
  })

  $: motherPerson = familyKits.mother
  $: fatherPerson = familyKits.father
  $: childPerson = familyKits.child

  $: if (
    typeof localStorage !== 'undefined' &&
    persons &&
    activeView &&
    activeCategory !== undefined
  ) {
    persons
    activeView
    activeCategory
    activePerson
    familyRoles
    persistPersons()
  }

  $: comparison = activeView === 'compare' && persons.length > 1 ? comparePersons(persons) : []
  $: familySummary = familyReport.summary ?? {
    maternalTotalCm:  familyReport.pairwise?.[0]?.totalCm ?? 0,
    paternalTotalCm:  familyReport.pairwise?.[1]?.totalCm ?? 0,
    maternalSegments: familyReport.pairwise?.[0]?.segmentCount ?? 0,
    paternalSegments: familyReport.pairwise?.[1]?.segmentCount ?? 0,
    bestApproxCm: Math.max(
      familyReport.biggestMaternal?.approxCm ?? 0,
      familyReport.biggestPaternal?.approxCm ?? 0,
    ),
    totalSegments: (familyReport.pairwise?.[0]?.segmentCount ?? 0) + (familyReport.pairwise?.[1]?.segmentCount ?? 0),
  }

  $: familyFatherChromosomes = familyReport.ready ? (familyReport.chromosomes ?? []) : []
  $: familyMotherChromosomes = familyFatherChromosomes

  $: filteredComparison = activeCategory === 'all'
    ? comparison
    : comparison.filter(r => r.category === activeCategory)

  $: filteredResults = activePerson
    ? (activeCategory === 'all'
        ? Object.values(activePerson.results)
        : Object.values(activePerson.results).filter(r => r.category === activeCategory))
    : []

  const severityColor = {
    0: '#1dd1a1',
    1: '#f2a93b',
    2: '#ff6b6b',
  }

  const statusBg = {
    normal: '#ddfff2',
    het: '#fff0d1',
    hom_risk: '#ffe0e0',
    unknown: '#f2f1ee',
  }

  const statusFg = {
    normal: '#005f49',
    het: '#7a4508',
    hom_risk: '#8e1d1d',
    unknown: '#6f6c66',
  }
</script>

<svelte:head>
  <title>ДНК Аналізатор</title>
  <meta name="theme-color" content="#08131f" />
</svelte:head>

<style>
  :global(html) {
    background: #08131f;
  }

  :global(body) {
    margin: 0;
    font-family: 'Aptos', 'Segoe UI Variable Text', 'Segoe UI', sans-serif;
    background: #08131f;
    color: #ecf3ff;
  }

  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  button,
  input {
    font: inherit;
  }

  .app {
    --bg: #08131f;
    --bg-soft: #101d2d;
    --panel: rgba(10, 19, 31, 0.82);
    --panel-strong: rgba(14, 26, 42, 0.92);
    --panel-muted: rgba(19, 34, 53, 0.72);
    --line: rgba(168, 202, 255, 0.14);
    --line-strong: rgba(168, 202, 255, 0.22);
    --text: #ecf3ff;
    --text-soft: #9cb1d4;
    --shadow: 0 22px 60px rgba(0, 0, 0, 0.32);
    min-height: 100vh;
    background:
      radial-gradient(circle at top left, rgba(70, 180, 255, 0.16), transparent 28%),
      radial-gradient(circle at 85% 10%, rgba(29, 209, 161, 0.14), transparent 24%),
      radial-gradient(circle at 50% 100%, rgba(138, 125, 255, 0.12), transparent 30%),
      linear-gradient(180deg, #08131f 0%, #0c1523 100%);
    color: var(--text);
    position: relative;
    overflow: hidden;
  }

  .app::before,
  .app::after {
    content: '';
    position: fixed;
    inset: 0;
    pointer-events: none;
  }

  .app::before {
    background-image:
      linear-gradient(rgba(255, 255, 255, 0.02) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255, 255, 255, 0.02) 1px, transparent 1px);
    background-size: 48px 48px;
    mask-image: radial-gradient(circle at center, black 35%, transparent 85%);
    opacity: 0.55;
  }

  .app::after {
    background:
      radial-gradient(circle at 20% 20%, rgba(70, 180, 255, 0.08), transparent 18%),
      radial-gradient(circle at 70% 65%, rgba(242, 169, 59, 0.08), transparent 20%);
    animation: drift 14s ease-in-out infinite alternate;
  }

  .nav {
    position: sticky;
    top: 0;
    z-index: 100;
    height: 64px;
    display: flex;
    align-items: center;
    gap: 18px;
    padding: 0 24px;
    background: rgba(6, 14, 24, 0.74);
    backdrop-filter: blur(18px);
    border-bottom: 1px solid var(--line);
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.18);
  }

  .nav-logo {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.01em;
  }

  .nav-mark {
    width: 34px;
    height: 34px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    background: linear-gradient(135deg, rgba(70, 180, 255, 0.24), rgba(29, 209, 161, 0.22));
    border: 1px solid rgba(157, 223, 255, 0.22);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    font-size: 16px;
  }

  .nav-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .nav-sub {
    font-size: 11px;
    color: var(--text-soft);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .nav-tabs {
    display: flex;
    gap: 8px;
    margin-left: auto;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .nav-tab {
    padding: 8px 14px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: transparent;
    font-size: 13px;
    cursor: pointer;
    color: var(--text-soft);
    transition: transform .28s ease, background-color .28s ease, border-color .28s ease, color .28s ease, box-shadow .28s ease;
  }

  .nav-tab:hover {
    color: var(--text);
    border-color: var(--line);
    background: rgba(255, 255, 255, 0.04);
    transform: translateY(-1px);
  }

  .nav-tab.active {
    color: var(--text);
    background: linear-gradient(135deg, rgba(70, 180, 255, 0.18), rgba(138, 125, 255, 0.14));
    border-color: rgba(118, 182, 255, 0.28);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }

  .main {
    display: flex;
    min-height: calc(100vh - 64px);
  }

  .sidebar {
    width: 298px;
    flex-shrink: 0;
    padding: 18px 14px 20px;
    background: rgba(9, 18, 29, 0.78);
    border-right: 1px solid var(--line);
    backdrop-filter: blur(16px);
    overflow-y: auto;
  }

  .sidebar-shell {
    background: rgba(12, 22, 35, 0.72);
    border: 1px solid var(--line);
    border-radius: 28px;
    padding: 14px;
    box-shadow: var(--shadow);
  }

  .sidebar-section {
    font-size: 11px;
    font-weight: 700;
    color: var(--text-soft);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    margin: 14px 4px 10px;
  }

  .person-card {
    position: relative;
    width: 100%;
    appearance: none;
    text-align: left;
    color: inherit;
    border-radius: 20px;
    padding: 12px 13px;
    margin-bottom: 8px;
    cursor: pointer;
    transition: transform .28s ease, border-color .28s ease, background-color .28s ease, box-shadow .28s ease;
    border: 1px solid rgba(170, 206, 255, 0.1);
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.02));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
  }

  .person-card:hover {
    transform: translateY(-2px);
    border-color: rgba(115, 193, 255, 0.22);
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.03));
  }

  .person-card.active {
    background: linear-gradient(135deg, rgba(70, 180, 255, 0.16), rgba(29, 209, 161, 0.1));
    border-color: rgba(117, 190, 255, 0.32);
    box-shadow: 0 18px 28px rgba(0, 0, 0, 0.18);
  }

  .person-header {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }

  .person-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    flex-shrink: 0;
    box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.04);
  }

  .person-name {
    font-size: 13px;
    font-weight: 600;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .person-remove {
    width: 26px;
    height: 26px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    font-size: 15px;
    color: var(--text-soft);
    cursor: pointer;
    border: 1px solid transparent;
    background: transparent;
    line-height: 1;
    transition: color .22s ease, border-color .22s ease, background-color .22s ease, transform .22s ease;
  }

  .person-remove:hover {
    color: #ff9c9c;
    border-color: rgba(255, 107, 107, 0.2);
    background: rgba(255, 107, 107, 0.08);
    transform: rotate(90deg);
  }

  .person-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 11px;
  }

  .stat-pill,
  .count-badge,
  .rc-rec {
    border: 1px solid rgba(255, 255, 255, 0.06);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }

  .stat-pill {
    padding: 3px 8px;
    border-radius: 999px;
    font-weight: 600;
  }

  .upload-btn {
    width: 100%;
    padding: 12px 14px;
    border-radius: 18px;
    border: 1px dashed rgba(134, 184, 255, 0.28);
    background: rgba(70, 180, 255, 0.05);
    cursor: pointer;
    font-size: 13px;
    color: #b8cbeb;
    margin-top: 10px;
    text-align: center;
    transition: transform .28s ease, border-color .28s ease, color .28s ease, background-color .28s ease, box-shadow .28s ease;
  }

  .upload-btn:hover {
    transform: translateY(-2px);
    border-color: rgba(70, 180, 255, 0.44);
    color: #eef6ff;
    background: rgba(70, 180, 255, 0.12);
    box-shadow: 0 14px 24px rgba(18, 44, 80, 0.22);
  }

  .session-note {
    margin-top: 10px;
    padding: 11px 12px;
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(168, 202, 255, 0.1);
    color: var(--text-soft);
    font-size: 12px;
    line-height: 1.55;
  }

  .secondary-btn {
    width: 100%;
    margin-top: 10px;
    padding: 10px 12px;
    border-radius: 16px;
    border: 1px solid rgba(255, 107, 107, 0.18);
    background: rgba(255, 107, 107, 0.06);
    color: #ffb7b7;
    cursor: pointer;
    transition: transform .24s ease, border-color .24s ease, background-color .24s ease, color .24s ease;
  }

  .secondary-btn:hover {
    transform: translateY(-1px);
    border-color: rgba(255, 107, 107, 0.28);
    background: rgba(255, 107, 107, 0.1);
    color: #ffd2d2;
  }

  .cat-filter {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .cat-btn {
    padding: 10px 12px;
    border-radius: 16px;
    border: 1px solid transparent;
    background: transparent;
    cursor: pointer;
    font-size: 12px;
    color: var(--text-soft);
    text-align: left;
    transition: transform .24s ease, background-color .24s ease, border-color .24s ease, color .24s ease;
    display: flex;
    align-items: center;
    gap: 9px;
  }

  .cat-btn:hover {
    color: var(--text);
    transform: translateX(2px);
    background: rgba(255, 255, 255, 0.04);
    border-color: rgba(168, 202, 255, 0.1);
  }

  .cat-btn.active {
    color: var(--text);
    background: linear-gradient(135deg, rgba(255, 255, 255, 0.06), rgba(70, 180, 255, 0.08));
    border-color: rgba(117, 190, 255, 0.22);
  }


  .content {
    flex: 1;
    overflow-y: auto;
    padding: 24px;
  }

  .stage {
    max-width: 1320px;
    margin: 0 auto;
  }

  .upload-zone {
    max-width: 840px;
    margin: 56px auto;
  }

  .drop-area {
    position: relative;
    overflow: hidden;
    border: 1px solid rgba(124, 176, 255, 0.2);
    border-radius: 34px;
    padding: 56px 40px;
    background:
      radial-gradient(circle at top left, rgba(70, 180, 255, 0.12), transparent 30%),
      linear-gradient(180deg, rgba(15, 28, 44, 0.94), rgba(10, 19, 31, 0.9));
    cursor: pointer;
    transition: transform .35s ease, border-color .35s ease, box-shadow .35s ease, background-color .35s ease;
    box-shadow: var(--shadow);
    text-align: center;
  }

  .drop-area::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(120deg, transparent 20%, rgba(255, 255, 255, 0.08) 50%, transparent 80%);
    transform: translateX(-120%);
    transition: transform .9s ease;
  }

  .drop-area:hover {
    transform: translateY(-4px);
    border-color: rgba(92, 177, 255, 0.36);
    box-shadow: 0 30px 70px rgba(0, 0, 0, 0.34);
  }

  .drop-area:hover::before {
    transform: translateX(120%);
  }

  .drop-kicker {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(168, 202, 255, 0.14);
    color: var(--text-soft);
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: 18px;
  }

  .drop-icon {
    width: 84px;
    height: 84px;
    margin: 0 auto 18px;
    border-radius: 26px;
    display: grid;
    place-items: center;
    font-size: 40px;
    background: linear-gradient(135deg, rgba(70, 180, 255, 0.22), rgba(138, 125, 255, 0.18));
    border: 1px solid rgba(143, 199, 255, 0.2);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }

  .drop-title {
    font-size: clamp(30px, 5vw, 54px);
    line-height: 0.98;
    letter-spacing: -0.04em;
    font-weight: 750;
    margin-bottom: 12px;
  }

  .drop-sub {
    max-width: 620px;
    margin: 0 auto 24px;
    font-size: 15px;
    color: var(--text-soft);
    line-height: 1.75;
  }

  .primary-btn {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 13px 22px;
    background: linear-gradient(135deg, #eaf4ff, #bde5ff);
    color: #08131f;
    border-radius: 999px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    border: none;
    margin-bottom: 12px;
    transition: transform .28s ease, box-shadow .28s ease, opacity .28s ease;
    box-shadow: 0 14px 34px rgba(70, 180, 255, 0.28);
  }

  .primary-btn:hover {
    transform: translateY(-2px) scale(1.01);
    opacity: 0.96;
    box-shadow: 0 18px 40px rgba(70, 180, 255, 0.34);
  }

  .drop-formats {
    font-size: 12px;
    color: rgba(236, 243, 255, 0.54);
  }

  .summary-bar {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 18px;
  }

  .sum-card,
  .result-card,
  .compare-table,
  .error-box,
  .empty-panel,
  .expanded-panel {
    background: rgba(11, 21, 34, 0.78);
    border: 1px solid var(--line);
    box-shadow: var(--shadow);
    backdrop-filter: blur(16px);
  }

  .sum-card {
    position: relative;
    overflow: hidden;
    border-radius: 22px;
    padding: 16px 18px;
    transition: transform .26s ease, border-color .26s ease, box-shadow .26s ease;
  }

  .sum-card::after {
    content: '';
    position: absolute;
    inset: auto -20% -60% auto;
    width: 120px;
    height: 120px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 255, 255, 0.08), transparent 65%);
  }

  .sum-card:hover {
    transform: translateY(-3px);
    border-color: var(--line-strong);
  }

  .sum-val {
    font-size: clamp(30px, 4vw, 38px);
    font-weight: 760;
    letter-spacing: -0.04em;
  }

  .sum-lbl {
    font-size: 12px;
    color: var(--text-soft);
    margin-top: 4px;
  }

  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }

  .section-title {
    font-size: 20px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 10px;
    letter-spacing: -0.02em;
  }

  .count-badge {
    font-size: 11px;
    background: rgba(255, 255, 255, 0.05);
    color: var(--text-soft);
    padding: 4px 9px;
    border-radius: 999px;
    font-weight: 600;
  }

  .ancestry-note {
    margin-bottom: 16px;
    padding: 16px 18px;
    border-radius: 20px;
    border: 1px solid var(--line);
    background: rgba(13, 24, 39, 0.74);
    color: #bfd0ea;
    font-size: 14px;
    line-height: 1.7;
    box-shadow: var(--shadow);
  }

  .ancestry-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 14px;
  }

  .ancestry-card,
  .ancestry-marker-card {
    background: rgba(11, 21, 34, 0.78);
    border: 1px solid var(--line);
    border-radius: 26px;
    padding: 18px;
    box-shadow: var(--shadow);
    backdrop-filter: blur(16px);
  }

  .ancestry-card {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .ancestry-person {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .ancestry-avatar {
    width: 42px;
    height: 42px;
    border-radius: 16px;
    display: grid;
    place-items: center;
    font-size: 18px;
    color: #08131f;
    font-weight: 700;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
  }

  .ancestry-name {
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .ancestry-meta {
    font-size: 12px;
    color: var(--text-soft);
    margin-top: 3px;
  }

  .ancestry-headline {
    font-size: 15px;
    line-height: 1.65;
    color: #edf4ff;
  }

  .ancestry-bars {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ancestry-row {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ancestry-row-top {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: baseline;
  }

  .ancestry-label {
    font-size: 13px;
    font-weight: 600;
  }

  .ancestry-strength {
    font-size: 11px;
    color: var(--text-soft);
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .ancestry-meter {
    width: 100%;
    height: 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    overflow: hidden;
  }

  .ancestry-fill {
    height: 100%;
    border-radius: inherit;
    box-shadow: 0 0 20px rgba(255, 255, 255, 0.1);
    transition: width .5s ease;
  }

  .ancestry-scoreline {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: 12px;
    color: var(--text-soft);
  }

  .ancestry-subnote {
    font-size: 12px;
    color: #bfd0ea;
    line-height: 1.6;
  }

  .ancestry-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }

  .ancestry-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 9px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.07);
    color: #dce9ff;
    font-size: 11px;
    font-family: 'Cascadia Code', 'Consolas', monospace;
  }

  .ancestry-chip span {
    color: var(--text-soft);
    font-family: 'Aptos', 'Segoe UI Variable Text', 'Segoe UI', sans-serif;
  }

  .ancestry-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 12px;
    margin-top: 14px;
  }

  .ancestry-marker-card h3 {
    font-size: 16px;
    margin-bottom: 6px;
  }

  .ancestry-marker-card p {
    font-size: 13px;
    line-height: 1.65;
    color: #bfd0ea;
  }

  .ancestry-marker-lines {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-top: 12px;
  }

  .ancestry-note-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 12px;
    color: var(--text-soft);
    font-size: 12px;
  }

  .family-note,
  .family-role-copy,
  .family-summary-note,
  .family-chromosome-note {
    font-size: 13px;
    line-height: 1.7;
    color: #bfd0ea;
  }

  .family-note,
  .family-panel,
  .family-summary-card,
  .family-segment-panel,
  .family-chromosome-panel,
  .family-violations-panel {
    background: rgba(11, 21, 34, 0.78);
    border: 1px solid var(--line);
    border-radius: 26px;
    box-shadow: var(--shadow);
    backdrop-filter: blur(16px);
  }

  .family-note {
    padding: 16px 18px;
    margin-bottom: 14px;
  }

  .family-panel {
    padding: 16px 18px;
    margin-bottom: 16px;
  }

  .family-role-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .family-role-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .family-role-field span {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--text-soft);
  }

  .family-role-field select {
    appearance: none;
    width: 100%;
    padding: 12px 14px;
    border-radius: 18px;
    border: 1px solid rgba(168, 202, 255, 0.12);
    background: rgba(255, 255, 255, 0.04);
    color: var(--text);
    transition: border-color .24s ease, transform .24s ease, background-color .24s ease;
  }

  .family-role-field select:hover,
  .family-role-field select:focus {
    border-color: rgba(117, 190, 255, 0.24);
    background: rgba(255, 255, 255, 0.06);
    transform: translateY(-1px);
    outline: none;
  }

  .family-role-copy {
    margin-top: 12px;
  }

  .family-toolbar {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    align-items: center;
    margin-top: 12px;
  }

  .family-toolbar-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    justify-content: flex-end;
  }

  .family-upload-btn {
    margin-top: 0;
    min-width: 180px;
    text-align: center;
    display: block;
  }

  .family-kit-upload-label {
    display: block;
  }

  .family-kit-upload-label input[type="file"] {
    display: none;
  }

  .family-kit-loaded {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-radius: 14px;
    border: 1px solid rgba(168, 202, 255, 0.15);
    background: rgba(255, 255, 255, 0.04);
  }

  .family-kit-info {
    flex: 1;
    min-width: 0;
  }

  .family-kit-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .family-kit-meta {
    font-size: 11px;
    color: var(--text-soft);
    margin-top: 2px;
  }

  .family-kit-remove {
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: none;
    background: rgba(255, 107, 107, 0.15);
    color: #ff6b6b;
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background .2s;
  }

  .family-kit-remove:hover {
    background: rgba(255, 107, 107, 0.3);
  }

  .family-kit-status {
    font-size: 12px;
    color: var(--text-soft);
    padding: 10px 14px;
  }

  .family-kit-error {
    font-size: 11px;
    color: #ff6b6b;
    margin-top: 4px;
    padding: 0 4px;
  }

  .primary-action-btn {
    padding: 12px 18px;
    border: none;
    border-radius: 18px;
    background: linear-gradient(135deg, #eaf4ff, #bde5ff);
    color: #08131f;
    font-weight: 800;
    cursor: pointer;
    transition: transform .24s ease, opacity .24s ease, box-shadow .24s ease;
    box-shadow: 0 14px 28px rgba(70, 180, 255, 0.24);
  }

  .primary-action-btn:hover:not(:disabled) {
    transform: translateY(-1px);
  }

  .primary-action-btn:disabled {
    opacity: .55;
    cursor: not-allowed;
    box-shadow: none;
  }

  .family-canvas {
    display: grid;
    grid-template-columns: minmax(320px, .95fr) minmax(360px, 1.05fr);
    gap: 16px;
    margin-bottom: 16px;
  }

  .family-insight-grid {
    display: grid;
    gap: 16px;
    align-content: start;
  }

  .family-highlight-card,
  .family-pairwise-card,
  .family-segment-card,
  .painter-card {
    border-radius: 24px;
    border: 1px solid rgba(168, 202, 255, 0.08);
    background: rgba(255, 255, 255, 0.03);
    box-shadow: 0 16px 32px rgba(0, 0, 0, 0.18);
  }

  .family-highlight-card {
    padding: 18px;
  }

  .family-highlight-kicker,
  .family-pairwise-label,
  .family-segment-copy,
  .painter-label {
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--text-soft);
  }

  .family-highlight-title {
    margin-top: 10px;
    font-size: 22px;
    font-weight: 760;
    letter-spacing: -0.04em;
  }

  .family-highlight-meta,
  .family-highlight-copy,
  .family-highlight-empty,
  .family-segment-meta,
  .family-segment-copy,
  .painter-meta {
    margin-top: 8px;
    font-size: 13px;
    line-height: 1.65;
    color: #bfd0ea;
  }

  .family-highlight-bar,
  .family-segment-progress {
    margin-top: 14px;
    width: 100%;
    height: 14px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    overflow: hidden;
    position: relative;
  }

  .family-highlight-fill,
  .family-segment-progress-fill {
    height: 100%;
    border-radius: inherit;
    box-shadow: 0 0 18px rgba(255, 255, 255, 0.1);
  }

  .family-chip-row {
    margin-top: 12px;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .family-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.06);
    color: #dce9ff;
    font-size: 11px;
    font-family: 'Cascadia Code', 'Consolas', monospace;
  }

  .family-chip span {
    color: var(--text-soft);
    font-family: 'Aptos', 'Segoe UI Variable Text', 'Segoe UI', sans-serif;
  }

  .family-summary-card {
    position: relative;
    min-height: 420px;
    overflow: hidden;
  }

  .family-summary-kicker {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.14em;
    color: var(--text-soft);
  }

  .family-summary-card {
    padding: 20px;
  }

  .family-summary-headline {
    margin-top: 12px;
    font-size: 20px;
    line-height: 1.35;
    font-weight: 700;
    letter-spacing: -0.03em;
  }

  .family-summary-note {
    margin-top: 12px;
  }

  .family-metric-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 18px;
  }

  .family-metric {
    padding: 14px;
    border-radius: 20px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(168, 202, 255, 0.1);
  }

  .family-metric-value {
    font-size: 24px;
    font-weight: 760;
    letter-spacing: -0.04em;
  }

  .family-metric-label {
    margin-top: 6px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--text-soft);
  }

  .family-summary-list {
    margin-top: 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    color: #bfd0ea;
    font-size: 13px;
    line-height: 1.6;
  }

  .family-pairwise-grid {
    margin-top: 18px;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .family-pairwise-card {
    padding: 14px;
  }

  .family-pairwise-distance {
    margin-top: 8px;
    font-size: 24px;
    font-weight: 760;
    letter-spacing: -0.04em;
  }

  .family-pairwise-meta {
    margin-top: 6px;
    font-size: 12px;
    color: #bfd0ea;
    line-height: 1.55;
  }

  .family-segment-panel,
  .family-chromosome-panel,
  .family-violations-panel {
    padding: 18px;
    margin-bottom: 16px;
  }

  .family-segment-topbar {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    align-items: center;
    margin-bottom: 14px;
  }

  .family-toggle {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .family-toggle-btn {
    padding: 10px 14px;
    border-radius: 999px;
    border: 1px solid rgba(168, 202, 255, 0.12);
    background: rgba(255, 255, 255, 0.03);
    color: var(--text-soft);
    cursor: pointer;
    transition: transform .24s ease, background-color .24s ease, border-color .24s ease, color .24s ease;
  }

  .family-toggle-btn:hover {
    transform: translateY(-1px);
    color: var(--text);
    border-color: rgba(117, 190, 255, 0.2);
  }

  .family-toggle-btn.active {
    background: linear-gradient(135deg, rgba(70, 180, 255, 0.16), rgba(138, 125, 255, 0.12));
    color: var(--text);
    border-color: rgba(117, 190, 255, 0.3);
  }

  .family-segment-list {
    display: grid;
    gap: 12px;
  }

  .family-segment-card {
    padding: 16px;
    display: grid;
    grid-template-columns: 78px minmax(0, 1fr);
    gap: 16px;
    align-items: center;
  }

  .family-segment-badge {
    width: 68px;
    height: 68px;
    border-radius: 22px;
    display: grid;
    place-items: center;
    background: linear-gradient(135deg, rgba(234, 244, 255, 0.96), rgba(221, 255, 242, 0.92));
    color: #244c45;
    font-size: 20px;
    font-weight: 760;
  }

  .family-segment-main {
    min-width: 0;
  }

  .family-segment-title,
  .painter-title {
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .family-painter-grid {
    display: grid;
    gap: 12px;
  }

  .painter-card {
    padding: 16px;
  }

  .painter-head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: flex-start;
    margin-bottom: 14px;
  }

  .chromosome-chip {
    padding: 6px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.06);
    color: #dce9ff;
    font-size: 11px;
    white-space: nowrap;
  }

  .painter-row {
    display: grid;
    grid-template-columns: 120px 1fr;
    gap: 12px;
    align-items: center;
  }

  .painter-row + .painter-row {
    margin-top: 10px;
  }

  .painter-track {
    position: relative;
    min-height: 20px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    overflow: hidden;
  }

  .painter-segment {
    position: absolute;
    top: 2px;
    bottom: 2px;
    border-radius: 999px;
    box-shadow: 0 0 16px rgba(255, 255, 255, 0.08);
    transition: transform .22s ease;
  }

  .painter-segment:hover {
    transform: translateY(-1px);
  }

  .painter-segment.conflict {
    background: rgba(255, 107, 107, 0.86);
    box-shadow: 0 0 12px rgba(255, 107, 107, 0.25);
  }

  .painter-no-snp {
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 0;
    border-radius: 999px;
    background: repeating-linear-gradient(
      90deg,
      rgba(255,255,255,0.04) 0px,
      rgba(255,255,255,0.04) 3px,
      transparent 3px,
      transparent 7px
    );
    border: 1px dashed rgba(255,255,255,0.1);
    cursor: help;
  }

  .family-violations-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .family-violation-row {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    padding: 14px 16px;
    border-radius: 20px;
    background: rgba(255, 107, 107, 0.07);
    border: 1px solid rgba(255, 107, 107, 0.16);
  }

  .family-violation-main {
    min-width: 140px;
  }

  .family-violation-rsid {
    font-size: 14px;
    font-weight: 700;
    font-family: 'Cascadia Code', 'Consolas', monospace;
  }

  .family-violation-meta,
  .family-violation-genotypes {
    font-size: 12px;
    color: #ffd5d5;
    line-height: 1.7;
  }

  .family-violation-genotypes {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 14px;
  }

  .results-grid {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .result-card {
    border-radius: 22px;
    padding: 16px 18px;
    border-left-width: 4px;
    transition: transform .28s ease, border-color .28s ease, background-color .28s ease, box-shadow .28s ease;
  }

  details:hover .result-card,
  details:hover .ct-row {
    transform: translateY(-2px);
  }

  .rc-header {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .rc-copy {
    min-width: 0;
    flex: 1;
  }

  .rc-gene,
  .ct-gene {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.01em;
  }

  .rc-variant,
  .ct-var {
    font-size: 11px;
    color: var(--text-soft);
    margin-top: 2px;
  }

  .rc-badge,
  .rc-geno,
  .ct-geno-cell {
    border: 1px solid rgba(255, 255, 255, 0.06);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  }

  .rc-badge {
    padding: 5px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .rc-geno {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 54px;
    padding: 6px 10px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.05);
    color: var(--text);
    font-family: 'Cascadia Code', 'Consolas', monospace;
    flex-shrink: 0;
  }

  .expanded-panel {
    border-radius: 0 0 22px 22px;
    padding: 0 18px 16px;
    border-top: none;
    margin-top: -10px;
    margin-bottom: 10px;
    background: rgba(12, 23, 37, 0.84);
  }

  .rc-desc,
  .rc-effect,
  .loading,
  .error-box,
  .expanded-panel,
  .compare-note {
    line-height: 1.65;
  }

  .rc-desc {
    font-size: 13px;
    color: #bfd0ea;
    padding-top: 4px;
  }

  .rc-effect {
    font-size: 13px;
    color: #edf4ff;
    margin-top: 8px;
  }

  .rc-recs {
    margin-top: 10px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .rc-rec {
    font-size: 11px;
    color: #ffd38a;
    background: rgba(242, 169, 59, 0.08);
    border-radius: 999px;
    padding: 5px 9px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  details {
    border-radius: 22px;
  }

  details summary {
    cursor: pointer;
    list-style: none;
  }

  details summary::-webkit-details-marker {
    display: none;
  }

  .compare-table {
    border-radius: 26px;
    overflow: hidden;
  }

  .ct-header {
    display: grid;
    gap: 1px;
    background: rgba(255, 255, 255, 0.03);
    font-size: 11px;
    font-weight: 700;
    color: var(--text-soft);
    padding: 14px 18px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    text-transform: uppercase;
    letter-spacing: 0.12em;
  }

  .ct-row {
    display: grid;
    gap: 10px;
    padding: 14px 18px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    align-items: center;
    transition: background-color .18s ease, transform .24s ease;
    background: transparent;
  }

  .ct-row:hover {
    background: rgba(255, 255, 255, 0.03);
  }

  .ct-row:last-child {
    border-bottom: none;
  }

  .ct-geno-cell {
    padding: 8px 10px;
    border-radius: 14px;
    font-size: 12px;
    font-weight: 700;
    text-align: center;
    font-family: 'Cascadia Code', 'Consolas', monospace;
  }

  .compare-note {
    padding: 12px 18px 16px;
    background: rgba(255, 255, 255, 0.03);
    border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    font-size: 13px;
    color: #bfd0ea;
  }

  .compare-note:last-child {
    border-bottom: none;
  }

  .error-box,
  .loading,
  .empty-panel {
    border-radius: 24px;
    padding: 18px 20px;
    font-size: 14px;
    margin-bottom: 16px;
  }

  .error-box {
    color: #ffd5d5;
    background: rgba(94, 20, 20, 0.36);
    border-color: rgba(255, 107, 107, 0.28);
  }

  .loading,
  .empty-panel {
    text-align: center;
    color: var(--text-soft);
  }

  .loading-shell,
  .empty-panel {
    max-width: 620px;
    margin: 60px auto;
  }

  .loading-icon,
  .empty-icon {
    width: 72px;
    height: 72px;
    margin: 0 auto 16px;
    display: grid;
    place-items: center;
    border-radius: 22px;
    background: linear-gradient(135deg, rgba(70, 180, 255, 0.16), rgba(138, 125, 255, 0.14));
    border: 1px solid rgba(168, 202, 255, 0.15);
    font-size: 30px;
  }

  .loading-icon {
    animation: pulse 1.8s ease-in-out infinite;
  }

  .loading-title,
  .empty-title {
    font-size: 22px;
    font-weight: 700;
    margin-bottom: 6px;
    color: var(--text);
  }

  .loading-copy,
  .empty-copy {
    font-size: 14px;
    color: var(--text-soft);
  }

  input[type="file"] {
    display: none;
  }

  @keyframes pulse {
    0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(70, 180, 255, 0.24); }
    50% { transform: scale(1.04); box-shadow: 0 0 0 18px rgba(70, 180, 255, 0); }
  }

  @keyframes drift {
    from { transform: translate3d(0, 0, 0) scale(1); }
    to { transform: translate3d(0, -12px, 0) scale(1.04); }
  }

  @media (max-width: 1080px) {
    .main {
      flex-direction: column;
    }

    .sidebar {
      width: auto;
      border-right: none;
      border-bottom: 1px solid var(--line);
    }

    .summary-bar {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .family-canvas {
      grid-template-columns: 1fr;
    }

    .family-pairwise-grid {
      grid-template-columns: 1fr;
    }

    .family-toolbar {
      flex-direction: column;
      align-items: stretch;
    }
  }

  @media (max-width: 760px) {
    .nav {
      height: auto;
      align-items: flex-start;
      flex-direction: column;
      padding: 16px;
    }

    .nav-tabs {
      width: 100%;
      margin-left: 0;
      justify-content: flex-start;
    }

    .content,
    .sidebar {
      padding: 16px;
    }

    .sidebar-shell {
      border-radius: 22px;
    }

    .drop-area {
      padding: 36px 20px;
      border-radius: 28px;
    }

    .drop-title {
      font-size: 34px;
    }

    .summary-bar {
      grid-template-columns: 1fr;
    }

    .rc-header {
      flex-wrap: wrap;
      align-items: flex-start;
    }

    .expanded-panel {
      padding: 0 14px 14px;
    }

    .family-role-grid,
    .family-metric-grid {
      grid-template-columns: 1fr;
    }

    .family-toolbar-actions {
      justify-content: stretch;
    }

    .family-summary-card {
      min-height: auto;
    }

    .family-segment-topbar,
    .painter-head,
    .painter-row {
      grid-template-columns: 1fr;
      display: grid;
    }

    .family-segment-card {
      grid-template-columns: 1fr;
    }

    .family-segment-badge {
      width: 56px;
      height: 56px;
      border-radius: 18px;
    }

    .family-violation-row {
      flex-direction: column;
    }

    .ct-header,
    .ct-row {
      grid-template-columns: 160px repeat(var(--people-count, 1), minmax(100px, 1fr)) !important;
      padding-left: 12px;
      padding-right: 12px;
    }
  }
</style>

<div class="app">
  <nav class="nav" in:fly={{ y: -18, duration: 320 }}>
    <div class="nav-logo">
      <div class="nav-mark">🧬</div>
      <div class="nav-meta">
        <div>ДНК Аналізатор</div>
        <div class="nav-sub">Local SNP reader</div>
      </div>
    </div>

    <div class="nav-tabs" in:fade={{ duration: 260 }}>
      {#if persons.length > 0}
        {#each persons as p}
          <button class="nav-tab" class:active={activeView === 'single' && activePerson === p} on:click={() => viewPerson(p)}>
            {p.name}
          </button>
        {/each}
        <button class="nav-tab" class:active={activeView === 'ancestry'} on:click={() => activeView = 'ancestry'}>
          Походження
        </button>
        {#if persons.length > 1}
          <button class="nav-tab" class:active={activeView === 'compare'} on:click={() => activeView = 'compare'}>
            Порівняння
          </button>
        {/if}
      {/if}
      <button class="nav-tab" class:active={activeView === 'family'} on:click={() => activeView = 'family'}>
        Family
      </button>
    </div>
  </nav>

  <div class="main">
    {#if persons.length > 0}
      <aside class="sidebar" in:fly={{ x: -18, duration: 340 }}>
        <div class="sidebar-shell">
          <div class="sidebar-section">Особи</div>
          {#each persons as p, i (p.name + i)}
            <button type="button" class="person-card" class:active={activePerson === p && activeView === 'single'} on:click={() => viewPerson(p)} in:fly={{ x: -10, duration: 220, delay: Math.min(i, 5) * 40 }}>
              <div class="person-header">
                <div class="person-dot" style="background:{p.color}"></div>
                <div class="person-name">{p.name}</div>
                <button type="button" class="person-remove" on:click|stopPropagation={() => removePerson(i)}>×</button>
              </div>
              <div class="person-stats">
                <span class="stat-pill" style="background:#ffe0e0;color:#8e1d1d">{p.summary.hom_risk} гомо</span>
                <span class="stat-pill" style="background:#fff0d1;color:#7a4508">{p.summary.het} гетеро</span>
                <span class="stat-pill" style="background:#ddfff2;color:#005f49">{p.summary.normal} норма</span>
              </div>
            </button>
          {/each}

          <label>
            <input type="file" accept=".csv,.txt,.zip" multiple on:change={handleFiles} />
            <div class="upload-btn">+ Додати файл</div>
          </label>
          <div class="session-note">
            Завантажені профілі зберігаються локально в браузері. Після перезапуску сторінки їх не потрібно завантажувати повторно.
          </div>
          <button type="button" class="secondary-btn" on:click={clearSavedPersons}>
            Очистити локально збережені профілі
          </button>

          <div class="sidebar-section" style="margin-top: 20px">Категорії</div>
          <div class="cat-filter">
            <button class="cat-btn" class:active={activeCategory === 'all'} on:click={() => activeCategory = 'all'}>
              Всі категорії
            </button>
            {#each Object.entries(CATEGORIES) as [key, cat]}
              <button class="cat-btn" class:active={activeCategory === key} on:click={() => activeCategory = key}>
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            {/each}
          </div>
        </div>
      </aside>
    {/if}

    <main class="content">
      <div class="stage">
        {#if loading}
          <div class="loading-shell" in:fade={{ duration: 220 }}>
            <div class="empty-panel loading">
              <div class="loading-icon">⏳</div>
              <div class="loading-title">Завантаження та аналіз</div>
              <div class="loading-copy">Файл читається, формат визначається, SNP мапляться на внутрішню базу.</div>
            </div>
          </div>

        {:else if error}
          <div class="error-box" in:fade={{ duration: 220 }}>{error}</div>

        {:else if activeView === 'upload' || (persons.length === 0 && activeView !== 'family')}
          <div class="upload-zone" in:scale={{ duration: 280, start: 0.96 }}>
            <label>
              <input type="file" accept=".csv,.txt,.zip" multiple on:change={handleFiles} />
              <div class="drop-area">
                <div class="drop-kicker">Raw DNA • MyHeritage • 23andMe • Ancestry</div>
                <div class="drop-icon">🧬</div>
                <div class="drop-title">Завантажте ДНК файл</div>
                <div class="drop-sub">
                  MyHeritage (.zip або .csv) · 23andMe · AncestryDNA<br>
                  Можна кидати ZIP напряму — розпаковка вже всередині пайплайну<br>
                  Кілька файлів одночасно для швидкого порівняння між людьми
                </div>
                <div class="primary-btn">Вибрати файли</div>
                <div class="drop-formats">ZIP · CSV · TXT — усі основні raw DNA формати підтримуються</div>
                <div class="drop-formats" style="margin-top:8px">Після аналізу профілі кешуються локально в цьому браузері.</div>
              </div>
            </label>
          </div>

        {:else if activeView === 'ancestry'}
          <div in:fade={{ duration: 220 }}>
            <div class="section-head">
              <div class="section-title">
                Походження / ancestry estimate
                <span class="count-badge">{persons.length} профілів</span>
              </div>
            </div>

            <div class="ancestry-note">
              Це окремий ancestry-функціонал на невеликій панелі ancestry-informative SNP.
              Він оцінює грубу популяційну спорідненість на кшталт GEDmatch-style affinity,
              але не визначає паспортну національність і не замінює повноцінні reference-panel сервіси.
            </div>

            <div class="ancestry-grid">
              {#each persons as p, idx (p.name + '-ancestry-' + idx)}
                <section class="ancestry-card" in:fly={{ y: 12, duration: 220, delay: Math.min(idx, 8) * 28 }}>
                  <div class="ancestry-person">
                    <div class="ancestry-avatar" style="background:{p.color}">{p.name.slice(0, 1).toUpperCase()}</div>
                    <div>
                      <div class="ancestry-name">{p.name}</div>
                      <div class="ancestry-meta">
                        AIM-покриття: {p.ancestry.coverage.found}/{p.ancestry.coverage.total} маркерів · формат: {p.format}
                      </div>
                    </div>
                  </div>

                  <div class="ancestry-headline">{p.ancestry.headline}</div>

                  <div class="ancestry-bars">
                    {#each p.ancestry.profiles as profile}
                      <div class="ancestry-row">
                        <div class="ancestry-row-top">
                          <div class="ancestry-label">{profile.label}</div>
                          <div class="ancestry-strength">{profile.strength} · {profile.percent}%</div>
                        </div>
                        <div class="ancestry-meter">
                          <div class="ancestry-fill" style="width:{profile.percent}%; background:{profile.color}"></div>
                        </div>
                        <div class="ancestry-scoreline">
                          <span>{profile.description}</span>
                          <span>{profile.score}/{profile.maxScore || 0}</span>
                        </div>
                      </div>
                    {/each}
                  </div>

                  {#if p.ancestry.europeanRegional}
                    <div class="ancestry-subnote">
                      Europe micro-affinity (beta):
                    </div>
                    <div class="ancestry-bars">
                      {#each p.ancestry.europeanRegional.profiles as profile}
                        <div class="ancestry-row">
                          <div class="ancestry-row-top">
                            <div class="ancestry-label">{profile.label}</div>
                            <div class="ancestry-strength">{profile.strength} · {profile.percent}%</div>
                          </div>
                          <div class="ancestry-meter">
                            <div class="ancestry-fill" style="width:{profile.percent}%; background:{profile.color}"></div>
                          </div>
                          <div class="ancestry-scoreline">
                            <span>{profile.description}</span>
                            <span>{profile.score}/{profile.maxScore || 0}</span>
                          </div>
                        </div>
                      {/each}
                    </div>
                    <div class="ancestry-subnote">{p.ancestry.europeanRegional.headline}</div>
                    <div class="ancestry-subnote">{p.ancestry.europeanRegional.note}</div>
                  {/if}

                  <div class="ancestry-subnote">
                    Маркери, які реально спрацювали в оцінці для цього зразка:
                  </div>
                  <div class="ancestry-chips">
                    {#if p.ancestry.markersUsed.length > 0}
                      {#each p.ancestry.markersUsed as marker}
                        <span class="ancestry-chip">{marker.rsid} {marker.genotype} <span>{marker.gene}</span></span>
                      {/each}
                    {:else}
                      <span class="ancestry-chip">немає ancestry SNP у файлі</span>
                    {/if}
                  </div>

                  <div class="ancestry-note-list">
                    {#each p.ancestry.notes as note}
                      <div>• {note}</div>
                    {/each}
                  </div>
                </section>
              {/each}
            </div>

            {#if persons.some(p => p.ancestry.markersUsed.length > 0)}
              <div class="ancestry-list">
                {#each persons as p, idx (p.name + '-marker-legend-' + idx)}
                  <section class="ancestry-marker-card" in:fade={{ duration: 220, delay: Math.min(idx, 8) * 20 }}>
                    <h3>{p.name} — ancestry SNP legend</h3>
                    <p>
                      Нижче видно, які саме ancestry-informative маркери були знайдені й використані.
                      Це зроблено окремо від health/pharma interpretation.
                    </p>
                    <div class="ancestry-marker-lines">
                      {#each p.ancestry.markersUsed as marker}
                        <span class="ancestry-chip">{marker.rsid} {marker.genotype} <span>{marker.variant}</span></span>
                      {/each}
                    </div>
                  </section>
                {/each}
              </div>
            {/if}
          </div>

        {:else if activeView === 'family'}
          <div in:fade={{ duration: 220 }}>
            <div class="section-head">
              <div class="section-title">
                Family pair report
                <span class="count-badge">3 ролі</span>
              </div>
            </div>

            <div class="family-note">
              Family view лишається окремою вкладкою: спочатку обираєш мати / батько / дитина із завантажених kit-ів,
              за потреби додаєш нові файли, а потім вручну запускаєш GEDmatch-style pairwise report.
            </div>

            <section class="family-panel" in:scale={{ duration: 220, start: 0.985 }}>
              <div class="family-role-grid">
                {#each [
                  { role: 'father', label: 'Батько' },
                  { role: 'mother', label: 'Мати' },
                  { role: 'child',  label: 'Дитина' },
                ] as { role, label }}
                  <div class="family-role-field">
                    <span>{label}</span>
                    {#if familyKits[role]}
                      <div class="family-kit-loaded">
                        <div class="family-kit-info">
                          <div class="family-kit-name">{familyKits[role].name}</div>
                          <div class="family-kit-meta">{familyKits[role].snpCount.toLocaleString()} SNP · {familyKits[role].format}</div>
                        </div>
                        <button type="button" class="family-kit-remove" on:click={() => { familyKits = { ...familyKits, [role]: null }; invalidateFamilyReport() }}>×</button>
                      </div>
                    {:else if familyKitLoading[role]}
                      <div class="family-kit-status">Парсинг файлу…</div>
                    {:else}
                      <label class="family-kit-upload-label">
                        <input type="file" accept=".csv,.txt,.zip" on:change={(e) => handleFamilyRoleFile(role, e)} />
                        <span class="upload-btn family-upload-btn">Завантажити kit {label === 'Батько' ? 'батька' : label === 'Мати' ? 'матері' : 'дитини'}</span>
                      </label>
                      {#if familyKitError[role]}
                        <div class="family-kit-error">{familyKitError[role]}</div>
                      {/if}
                    {/if}
                  </div>
                {/each}
              </div>
              <div class="family-toolbar">
                <div class="family-toolbar-actions">
                  <button type="button" class="primary-action-btn" on:click={runFamilyReport} disabled={familyLoading || !familyKits.mother || !familyKits.father || !familyKits.child}>
                    {familyLoading ? 'Обчислюю…' : 'Порахувати family report'}
                  </button>
                </div>
              </div>
            </section>

            {#if familyLoading}
              <div class="empty-panel" in:fade={{ duration: 220 }}>
                <div class="loading-icon">⏳</div>
                <div class="empty-title">Будую trio family report</div>
                <div class="empty-copy">Trio-based segment analysis по інформативних SNP дитини, мами і тата.</div>
              </div>
            {:else if !familyReport.ready}
              <div class="empty-panel" in:fade={{ duration: 220 }}>
                <div class="empty-icon">∿</div>
                <div class="empty-title">Family report ще не готовий</div>
                <div class="empty-copy">{familyReport.message}</div>
              </div>
            {:else}
              <section class="family-canvas" in:fly={{ y: 10, duration: 220 }}>
                <aside class="family-summary-card">
                  <div class="family-summary-kicker">Family summary</div>
                  <div class="family-summary-headline">{familyReport.headline}</div>
                  <div class="family-summary-note">{familyReport.note}</div>

                  <div class="family-metric-grid">
                    <div class="family-metric">
                      <div class="family-metric-value">≈{familySummary.maternalTotalCm} cM</div>
                      <div class="family-metric-label">мати ↔ дитина (total)</div>
                    </div>
                    <div class="family-metric">
                      <div class="family-metric-value">≈{familySummary.paternalTotalCm} cM</div>
                      <div class="family-metric-label">тато ↔ дитина (total)</div>
                    </div>
                    <div class="family-metric">
                      <div class="family-metric-value">{familySummary.maternalSegments}</div>
                      <div class="family-metric-label">сегментів від мами</div>
                    </div>
                    <div class="family-metric">
                      <div class="family-metric-value">{familySummary.paternalSegments}</div>
                      <div class="family-metric-label">сегментів від тата</div>
                    </div>
                    <div class="family-metric">
                      <div class="family-metric-value">{familySummary.totalSegments}</div>
                      <div class="family-metric-label">всього сегментів</div>
                    </div>
                    <div class="family-metric">
                      <div class="family-metric-value">≈{familySummary.bestApproxCm} cM</div>
                      <div class="family-metric-label">найбільший сегмент</div>
                    </div>
                  </div>

                  <div class="family-summary-list">
                    <div>• {familyReport.maternalNarrative}</div>
                    <div>• {familyReport.paternalNarrative}</div>
                  </div>

                  <div class="family-pairwise-grid">
                    {#each familyReport.pairwise as pair}
                      <div class="family-pairwise-card">
                        <div class="family-pairwise-label">{pair.label}</div>
                        <div class="family-pairwise-distance">≈{pair.totalCm} cM · {pair.segmentCount} сегментів</div>
                        <div class="family-pairwise-meta">{pair.overlap.toLocaleString()} SNP · {pair.exactMatchPercent}% exact · {pair.mismatchPercent}% mismatch</div>
                      </div>
                    {/each}
                  </div>
                </aside>

                <div class="family-insight-grid">
                  <article class="family-highlight-card">
                    <div class="family-highlight-kicker">Найбільший блок від мами</div>
                    {#if familyReport.biggestMaternal}
                      <div class="family-highlight-title">Хромосома {familyReport.biggestMaternal.chromosome}</div>
                      <div class="family-highlight-meta">{familyReport.biggestMaternal.spanMb} млн · ≈{familyReport.biggestMaternal.approxCm} cM · {familyReport.biggestMaternal.startMb} млн – {familyReport.biggestMaternal.endMb} млн</div>
                      <div class="family-highlight-copy">{familyReport.biggestMaternal.snpCount} SNP · {familyReport.biggestMaternal.matchRate}% match</div>
                      <div class="family-highlight-bar">
                        <div class="family-highlight-fill" style={`width:${Math.min(100, familyReport.biggestMaternal.percentWidth + 10)}%; background:${withAlpha(motherPerson?.color, 0.9)}`}></div>
                      </div>
                    {:else}
                      <div class="family-highlight-empty">Немає IBD сегментів від мами.</div>
                    {/if}
                  </article>

                  <article class="family-highlight-card">
                    <div class="family-highlight-kicker">Найбільший блок від тата</div>
                    {#if familyReport.biggestPaternal}
                      <div class="family-highlight-title">Хромосома {familyReport.biggestPaternal.chromosome}</div>
                      <div class="family-highlight-meta">{familyReport.biggestPaternal.spanMb} млн · ≈{familyReport.biggestPaternal.approxCm} cM · {familyReport.biggestPaternal.startMb} млн – {familyReport.biggestPaternal.endMb} млн</div>
                      <div class="family-highlight-copy">{familyReport.biggestPaternal.snpCount} SNP · {familyReport.biggestPaternal.matchRate}% match</div>
                      <div class="family-highlight-bar">
                        <div class="family-highlight-fill" style={`width:${Math.min(100, familyReport.biggestPaternal.percentWidth + 10)}%; background:${withAlpha(fatherPerson?.color, 0.9)}`}></div>
                      </div>
                    {:else}
                      <div class="family-highlight-empty">Немає IBD сегментів від тата.</div>
                    {/if}
                  </article>
                </div>
              </section>

              <section class="family-segment-panel" in:fade={{ duration: 220 }}>
                <div class="family-segment-topbar">
                  <div class="section-title">
                    Покриття хромосом по батькам
                    <span class="count-badge">{familyReport.chromosomes.length} хромосом</span>
                  </div>
                  <div class="family-toggle">
                    <button class="family-toggle-btn" class:active={familyFocusParent === 'father'} on:click={() => familyFocusParent = 'father'}>
                      Від тата ({fatherPerson?.name})
                    </button>
                    <button class="family-toggle-btn" class:active={familyFocusParent === 'mother'} on:click={() => familyFocusParent = 'mother'}>
                      Від мами ({motherPerson?.name})
                    </button>
                  </div>
                </div>

                <div class="family-segment-list">
                  {#each (familyFocusParent === 'father' ? familyFatherChromosomes : familyMotherChromosomes) as chr, idx (familyFocusParent + '-' + chr.chromosome)}
                    {@const selfCoverage  = familyFocusParent === 'father' ? chr.fatherCoveragePercent : chr.motherCoveragePercent}
                    {@const otherCoverage = familyFocusParent === 'father' ? chr.motherCoveragePercent : chr.fatherCoveragePercent}
                    {@const selfTotalCm   = familyFocusParent === 'father' ? chr.fatherTotalChromCm   : chr.motherTotalChromCm}
                    {@const selfSegCount  = familyFocusParent === 'father' ? chr.fatherSegCount        : chr.motherSegCount}
                    {@const otherTotalCm  = familyFocusParent === 'father' ? chr.motherTotalChromCm   : chr.fatherTotalChromCm}
                    <article class="family-segment-card" in:fly={{ y: 8, duration: 180, delay: Math.min(idx, 12) * 16 }}>
                      <div class="family-segment-badge">{chr.chromosome}</div>
                      <div class="family-segment-main">
                        <div class="family-segment-title">Хромосома {chr.chromosome}</div>
                        <div class="family-segment-meta">
                          ≈{selfTotalCm} cM · {selfSegCount} {selfSegCount === 1 ? 'сегмент' : 'сегм.'} · {selfCoverage}% покриття
                        </div>
                        <div class="family-segment-progress">
                          <div class="family-segment-progress-fill" style={`width:${selfCoverage}%; background:${familyFocusParent === 'father' ? withAlpha(fatherPerson?.color, 0.88) : withAlpha(motherPerson?.color, 0.88)}`}></div>
                        </div>
                        <div class="family-segment-copy">інший батько: ≈{otherTotalCm} cM · {otherCoverage}% покриття</div>
                      </div>
                    </article>
                  {/each}
                </div>
              </section>

              <section class="family-chromosome-panel" in:fade={{ duration: 220 }}>
                <div class="section-head">
                  <div class="section-title">
                    IBD по хромосомах
                    <span class="count-badge">{familyReport.chromosomes.length} хромосом</span>
                  </div>
                </div>

                <div class="family-chromosome-note">
                  Кожна хромосома — скільки cM дитина ділить з мамою і татом. Для батько/дитина очікується ≈100% генетичної довжини хромосоми від кожного батька. Менше cM = прогалини у даних.
                </div>

                <div class="family-painter-grid">
                  {#each familyReport.chromosomes as chromosome, idx (chromosome.chromosome)}
                    <article class="painter-card" in:fly={{ y: 8, duration: 180, delay: Math.min(idx, 12) * 16 }}>
                      <div class="painter-head">
                        <div>
                          <div class="painter-title">Хромосома {chromosome.chromosome}</div>
                          <div class="painter-meta">
                            <span style="color:{withAlpha(motherPerson?.color, 0.9)}">мама ≈{chromosome.motherTotalChromCm} cM</span>
                            {' · '}
                            <span style="color:{withAlpha(fatherPerson?.color, 0.9)}">тато ≈{chromosome.fatherTotalChromCm} cM</span>
                            {' · '}{chromosome.spanMb} млн
                          </div>
                        </div>
                        <div class="chromosome-chip">{chromosome.motherSegCount + chromosome.fatherSegCount} сегм.</div>
                      </div>

                      <div class="painter-row">
                        <div class="painter-label">Від мами</div>
                        <div class="painter-track">
                          {#if (chromosome.motherSegments[0]?.percentStart ?? 0) > 5}
                            <div class="painter-no-snp" style={`width:${(chromosome.motherSegments[0].percentStart - 0.5)}%`} title="Немає SNP на чіпі (p-рамено / центромера)"></div>
                          {/if}
                          {#each chromosome.motherSegments as segment}
                            <div class="painter-segment" title={`Від мами · chr${segment.chromosome} · ${segment.startMb}–${segment.endMb} млн · ≈${segment.approxCm} cM · ${segment.snpCount} SNP · ${segment.matchRate}% match`} style={`left:${segment.percentStart}%; width:${segment.percentWidth}%; background:${withAlpha(motherPerson?.color, 0.9)}`}></div>
                          {/each}
                        </div>
                      </div>

                      <div class="painter-row">
                        <div class="painter-label">Від тата</div>
                        <div class="painter-track">
                          {#if (chromosome.fatherSegments[0]?.percentStart ?? 0) > 5}
                            <div class="painter-no-snp" style={`width:${(chromosome.fatherSegments[0].percentStart - 0.5)}%`} title="Немає SNP на чіпі (p-рамено / центромера)"></div>
                          {/if}
                          {#each chromosome.fatherSegments as segment}
                            <div class="painter-segment" title={`Від тата · chr${segment.chromosome} · ${segment.startMb}–${segment.endMb} млн · ≈${segment.approxCm} cM · ${segment.snpCount} SNP · ${segment.matchRate}% match`} style={`left:${segment.percentStart}%; width:${segment.percentWidth}%; background:${withAlpha(fatherPerson?.color, 0.9)}`}></div>
                          {/each}
                        </div>
                      </div>
                    </article>
                  {/each}
                </div>
              </section>

              <section class="family-violations-panel" in:fade={{ duration: 220 }}>
                <div class="section-head">
                  <div class="section-title">
                    Interpretation caveats
                    <span class="count-badge">{(familyReport.warnings ?? familyReport.violations ?? []).length}</span>
                  </div>
                </div>

                <div class="family-violations-list">
                  {#each (familyReport.warnings ?? familyReport.violations ?? []) as item}
                    <div class="family-violation-row">
                      <div class="family-violation-main">
                        <div class="family-violation-rsid">{typeof item === 'string' ? 'note' : (item.rsid ?? 'note')}</div>
                        <div class="family-violation-meta">
                          {#if typeof item === 'string'}
                            pairwise family mode
                          {:else}
                            chr{item.chromosome} · {item.position?.toLocaleString?.() ?? 'n/a'}
                          {/if}
                        </div>
                      </div>
                      <div class="family-violation-genotypes">
                        {#if typeof item === 'string'}
                          <span>{item}</span>
                        {:else}
                          <span>мати: {item.motherGenotype}</span>
                          <span>тато: {item.fatherGenotype}</span>
                          <span>дитина: {item.childGenotype}</span>
                        {/if}
                      </div>
                    </div>
                  {/each}
                </div>
              </section>
            {/if}
          </div>

        {:else if activeView === 'single' && activePerson}
          <div in:fade={{ duration: 220 }}>
            <div class="summary-bar">
              <div class="sum-card" in:fly={{ y: 10, duration: 220, delay: 0 }}>
                <div class="sum-val" style="color:#ff6b6b">{activePerson.summary.hom_risk}</div>
                <div class="sum-lbl">Гомозиготних мутацій</div>
              </div>
              <div class="sum-card" in:fly={{ y: 10, duration: 220, delay: 40 }}>
                <div class="sum-val" style="color:#f2a93b">{activePerson.summary.het}</div>
                <div class="sum-lbl">Гетерозиготних</div>
              </div>
              <div class="sum-card" in:fly={{ y: 10, duration: 220, delay: 80 }}>
                <div class="sum-val" style="color:#1dd1a1">{activePerson.summary.normal}</div>
                <div class="sum-lbl">Норма</div>
              </div>
              <div class="sum-card" in:fly={{ y: 10, duration: 220, delay: 120 }}>
                <div class="sum-val" style="color:#9cb1d4">{activePerson.snpCount.toLocaleString()}</div>
                <div class="sum-lbl">SNP у файлі</div>
              </div>
            </div>

            <div class="section-head">
              <div class="section-title">
                Результати — {activePerson.name}
                <span class="count-badge">{filteredResults.length} маркерів</span>
              </div>
            </div>

            {#if filteredResults.length === 0}
              <div class="empty-panel" in:fade={{ duration: 220 }}>
                <div class="empty-icon">∅</div>
                <div class="empty-title">Немає результатів</div>
                <div class="empty-copy">Для цієї категорії в поточній людині не знайдено маркерів із внутрішньої бази.</div>
              </div>
            {:else}
              <div class="results-grid">
                {#each filteredResults.sort((a, b) => b.severity - a.severity) as r, idx (r.rsid)}
                  <details in:fly={{ y: 14, duration: 220, delay: Math.min(idx, 10) * 22 }}>
                    <summary>
                      <div class="result-card" style="border-left-color:{severityColor[r.severity] ?? '#ddd'}">
                        <div class="rc-header">
                          <div class="rc-copy">
                            <div class="rc-gene">{r.gene}</div>
                            <div class="rc-variant">{r.variant}</div>
                          </div>
                          <span class="rc-geno">{r.genotype}</span>
                          <span class="rc-badge" style="background:{statusBg[r.status]};color:{statusFg[r.status]}">
                            {r.label}
                          </span>
                        </div>
                      </div>
                    </summary>
                    <div class="expanded-panel">
                      <div class="rc-desc">{r.description}</div>
                      {#if r.effect}
                        <div class="rc-effect">💡 {r.effect}</div>
                      {/if}
                      {#if r.recs?.length > 0}
                        <div class="rc-recs">
                          {#each r.recs as rec}
                            <span class="rc-rec">{rec}</span>
                          {/each}
                        </div>
                      {/if}
                    </div>
                  </details>
                {/each}
              </div>
            {/if}
          </div>

        {:else if activeView === 'compare'}
          <div in:fade={{ duration: 220 }}>
            <div class="section-head">
              <div class="section-title">
                Порівняння {persons.length} осіб
                <span class="count-badge">{filteredComparison.length} маркерів</span>
              </div>
            </div>

            {#if filteredComparison.length === 0}
              <div class="empty-panel" in:fade={{ duration: 220 }}>
                <div class="empty-icon">∅</div>
                <div class="empty-title">Немає спільних маркерів</div>
                <div class="empty-copy">У вибраній категорії немає спільних записів для порівняння.</div>
              </div>
            {:else}
              <div class="compare-table" style="--people-count:{persons.length}" in:scale={{ duration: 260, start: 0.985 }}>
                <div class="ct-header" style="grid-template-columns: 200px repeat({persons.length}, 1fr)">
                  <div>Ген / Варіант</div>
                  {#each persons as p}
                    <div style="color:{p.color}">{p.name}</div>
                  {/each}
                </div>
                {#each filteredComparison as row, idx (row.rsid)}
                  <details in:fly={{ y: 10, duration: 200, delay: Math.min(idx, 10) * 18 }}>
                    <summary>
                      <div class="ct-row" style="grid-template-columns: 200px repeat({persons.length}, 1fr)">
                        <div>
                          <div class="ct-gene">{row.gene}</div>
                          <div class="ct-var">{row.variant}</div>
                        </div>
                        {#each row.persons as p}
                          {#if p}
                            <div class="ct-geno-cell" style="background:{statusBg[p.status]};color:{statusFg[p.status]}">
                              {p.genotype} — {p.label.split(' ')[0]}
                            </div>
                          {:else}
                            <div class="ct-geno-cell" style="background:#182334;color:#7c8ba8">—</div>
                          {/if}
                        {/each}
                      </div>
                    </summary>
                    <div class="compare-note">
                      <div>{row.description}</div>
                      {#if row.effect}
                        <div class="rc-effect">💡 {row.effect}</div>
                      {/if}
                      {#if row.recs?.length > 0}
                        <div class="rc-recs">
                          {#each row.recs as rec}
                            <span class="rc-rec">{rec}</span>
                          {/each}
                        </div>
                      {/if}
                    </div>
                  </details>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </main>
  </div>
</div>
