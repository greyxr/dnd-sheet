export function setupRolls(root, fields) {
  const history = root.querySelector('#history')
  const recentRolls = []
  const maxSlots = [0, 4, 3, 3]
  let slots = fields.slots ? [0, ...fields.slots] : [...maxSlots]
  let concentration = fields.concentration || ''
  let maxInspiration = Math.max(1, Math.floor((Number(fields.profile?.charisma || 16) - 10) / 2))
  let inspiration = fields.inspiration ?? maxInspiration
  let hitDice = fields.hitDice ?? 6
  const hpInput = root.querySelector('[data-hp-input]')
  let hp = fields.hp ?? hpInput.valueAsNumber
  let maxHp = Number(hpInput.max)
  let mode = 'normal'
  const casts = []

  function refreshSheet() {
    for (const node of root.querySelectorAll('[data-slot-current]'))
      node.textContent = slots[Number(node.dataset.slotCurrent)]
    for (const node of root.querySelectorAll('[data-concentration]')) node.textContent = concentration || 'None'
    if (document.activeElement !== hpInput) hpInput.value = hp
    hpInput.max = maxHp
    root.querySelector('[data-hp-max]').textContent = maxHp
    root.querySelector('[data-hit-dice]').textContent = hitDice
    root.querySelector('[data-hit-die]').disabled = hitDice === 0
    root.querySelector('[data-inspiration-max]').textContent = maxInspiration
    for (const node of root.querySelectorAll('[data-inspiration-current]')) node.textContent = inspiration
    for (const node of root.querySelectorAll('[data-inspire]')) node.disabled = inspiration === 0
    for (const node of root.querySelectorAll('[data-undo]')) node.disabled = casts.length === 0
    root.dispatchEvent(new CustomEvent('bard:slots', { detail: { slots: [...slots], concentration } }))
  }

  function addRoll(label, total, breakdown) {
    recentRolls.unshift({ label, total, breakdown })
    if (recentRolls.length > 8) recentRolls.pop()
    const row = document.createElement('li')
    for (const [tag, value] of [
      ['span', label],
      ['strong', total],
      ['small', breakdown],
    ]) {
      const element = document.createElement(tag)
      element.textContent = value
      row.append(element)
    }
    history.prepend(row)
    if (history.children.length > 8) history.lastElementChild.remove()
  }

  function roll(label, expression, applyMode = false) {
    const pattern = /^(\d*)d(\d+)([+-]\d+)?$/i
    const match = expression.replace(/\s+/g, '').match(pattern)
    if (!match) throw new Error('Use a dice expression like 1d20 or 2d6+3.')
    const count = Number(match[1] || 1)
    const sides = Number(match[2])
    const bonus = Number(match[3] || 0)
    if (count < 1 || count > 50 || sides < 2 || sides > 100 || Math.abs(bonus) > 999) {
      throw new Error('Use 1 to 50 dice, 2 to 100 sides, and a modifier between −999 and +999.')
    }
    const withMode = applyMode && count === 1 && sides === 20 && mode !== 'normal'
    const faces = Array.from({ length: withMode ? 2 : count }, () => Math.floor(Math.random() * sides) + 1)
    const subtotal = withMode
      ? mode === 'advantage'
        ? Math.max(...faces)
        : Math.min(...faces)
      : faces.reduce((sum, face) => sum + face, 0)
    const modifier = bonus ? (bonus > 0 ? ' + ' : ' − ') + Math.abs(bonus) : ''
    const selection = withMode ? ' → ' + subtotal : ''
    addRoll(label, subtotal + bonus, count + 'd' + sides + ' [' + faces.join(', ') + ']' + selection + modifier)
  }

  function selectView(view) {
    for (const button of root.querySelectorAll('[data-tab]')) {
      const selected = button.dataset.tab === view
      button.setAttribute('aria-pressed', String(selected))
      root.querySelector('#' + button.dataset.tab).hidden = !selected
    }
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    const data = button.dataset
    if (data.tab) selectView(data.tab)
    if (data.mode) {
      mode = data.mode
      for (const choice of root.querySelectorAll('[data-mode]'))
        choice.setAttribute('aria-pressed', String(choice === button))
    }
    if ('hitDie' in data) hitDice--
    if (data.roll) {
      const bonus = Number(data.mod || 0)
      roll(data.roll, data.dice || '1d20' + (bonus >= 0 ? '+' : '') + bonus, !data.dice)
    }
    if ('inspire' in data && inspiration > 0) inspiration--
    if (data.rest) {
      inspiration = maxInspiration
      casts.length = 0
      if (data.rest === 'long') {
        slots = [...maxSlots]
        concentration = ''
        hp = maxHp
        hitDice = Math.min(6, hitDice + 3)
        clearDeathSaves()
      }
    }
    if ('undo' in data && casts.length) {
      const previous = casts.pop()
      slots = previous.slots
      concentration = previous.concentration
    }
    refreshSheet()
  })

  root.addEventListener('bard:cast', (event) => {
    const { name, level, concentration: needsConcentration, dice, attackMod } = event.detail
    if (level > 0 && !slots[level]) return
    casts.push({ slots: [...slots], concentration })
    if (level > 0) slots[level]--
    if (needsConcentration) concentration = name
    if (Number.isInteger(attackMod)) {
      const modifier = attackMod >= 0 ? '+' + attackMod : attackMod
      roll(name + ' attack', '1d20' + modifier, true)
    }
    if (dice) roll(name, dice)
    refreshSheet()
  })

  function clearDeathSaves() {
    for (const mark of root.querySelectorAll('[data-death-save]')) mark.checked = false
  }

  hpInput.addEventListener('change', () => {
    const previousHp = hp
    if (Number.isFinite(hpInput.valueAsNumber)) {
      hp = Math.min(maxHp, Math.max(0, Math.trunc(hpInput.valueAsNumber)))
    }
    hpInput.value = hp
    if (previousHp === 0 && hp > 0) clearDeathSaves()
  })

  root.addEventListener('bard:character', (event) => {
    const { name, dexterity, maxHp: sheetMaxHp, charisma } = event.detail
    const spentInspiration = maxInspiration - inspiration
    maxInspiration = Math.max(1, charisma)
    inspiration = Math.max(0, maxInspiration - spentInspiration)
    maxHp = sheetMaxHp
    hp = Math.min(hp, maxHp)
    root.querySelector('[data-character-name]').textContent = name
    root.querySelector('[data-ac]').textContent = 11 + dexterity
    refreshSheet()
  })

  root.querySelector('#custom-roll').addEventListener('submit', (event) => {
    event.preventDefault()
    const error = root.querySelector('#roll-error')
    try {
      roll('Custom roll', new FormData(event.target).get('dice'), true)
      error.hidden = true
    } catch (problem) {
      error.textContent = problem.message
      error.hidden = false
    }
  })

  for (const [index, checkbox] of [...root.querySelectorAll('[data-death-save]')].entries()) {
    checkbox.checked = Boolean(fields.deathSaves?.[index])
  }
  for (const { label, total, breakdown } of [...(fields.history || [])].reverse()) addRoll(label, total, breakdown)
  refreshSheet()
  return () => ({
    history: [...recentRolls],
    hp,
    slots: slots.slice(1),
    inspiration,
    hitDice,
    concentration,
    deathSaves: [...root.querySelectorAll('[data-death-save]')].map((checkbox) => checkbox.checked),
  })
}
