export function setupSpells(app, { spells, known: startingSpells }, fields) {
  const find = (selector) => app.querySelector(selector)
  const picks = find('#spell-picks')
  const select = find('#spell-slot')
  const cast = find('#spell-cast')
  const status = find('[data-spell-status]')
  const edit = find('[data-edit]')
  const dialog = find('#spell-swap')
  const search = find('#swap-search')
  const results = find('#swap-results')
  const picker = find('#swap-picker')
  const preview = find('#swap-preview')
  const savedSpells = fields.known?.filter((name) => spells.some((spell) => spell.name === name))
  const known = new Set(savedSpells?.length === startingSpells.length ? savedSpells : startingSpells)
  let editing = false
  let replacing = null
  let slots = [0, ...[...app.querySelectorAll('[data-slot-current]')].map((counter) => Number(counter.textContent))]
  let charisma = 4
  let chosen =
    spells.find((spell) => spell.name === 'Healing Word' && known.has(spell.name)) ||
    spells.find((spell) => known.has(spell.name))
  const signed = (value) => (value >= 0 ? '+' + value : String(value))
  const levelLabel = (level) => (level ? 'Level ' + level : 'Cantrip')

  function renderList() {
    picks.replaceChildren()
    for (const level of [0, 1, 2, 3]) {
      const heading = document.createElement('h3')
      heading.className = 'spell-level'
      heading.textContent = level ? levelLabel(level) : 'Cantrips'
      picks.append(heading)
      for (const spell of spells.filter((item) => known.has(item.name) && item.level === level)) {
        const row = document.createElement('div')
        row.className = 'spell-action'
        const details = document.createElement('button')
        details.type = 'button'
        details.className = 'spell-pick'
        details.textContent = spell.name
        details.onclick = () => showSpell(spell)
        const quick = document.createElement('button')
        quick.type = 'button'
        quick.textContent = editing ? 'Swap' : 'Cast'
        quick.setAttribute('aria-label', quick.textContent + ' ' + spell.name)
        if (editing) {
          quick.onclick = () => openSwap(spell)
        } else {
          quick.dataset.castLevel = spell.level
          quick.onclick = () => {
            showSpell(spell)
            cast.click()
          }
        }
        row.append(details, quick)
        picks.append(row)
      }
    }
  }

  function updateCastControls() {
    for (const option of select.options) {
      const level = Number(option.value)
      option.disabled = level > 0 && !slots[level]
    }
    cast.disabled = select.selectedIndex < 0 || select.selectedOptions[0].disabled
    for (const button of picks.querySelectorAll('[data-cast-level]')) {
      const level = Number(button.dataset.castLevel)
      button.disabled = level > 0 && !slots.slice(level).some(Boolean)
    }
  }

  function showGuidance() {
    const guidance = find('[data-spell-guidance]')
    if (chosen.saveAbility) guidance.textContent = 'DM rolls · ' + chosen.saveAbility + ' save · DC ' + (11 + charisma)
    else if (chosen.attackRoll) guidance.textContent = 'You roll · Spell attack ' + signed(3 + charisma)
    else if (chosen.roll) guidance.textContent = 'You roll · ' + (chosen.name === 'Sleep' ? 'HP affected' : 'Healing')
    else guidance.textContent = ''
  }

  function showSpell(spell) {
    chosen = spell
    find('#spell-kind').textContent = levelLabel(spell.level)
    find('#spell-title').textContent = spell.name
    find('#spell-meta').textContent = spell.meta
    find('#spell-desc').textContent = spell.description
    find('#spell-source').href = spell.url
    status.textContent = ''
    showGuidance()
    for (const button of picks.querySelectorAll('.spell-pick')) {
      button.setAttribute('aria-pressed', String(button.textContent === spell.name))
    }
    select.replaceChildren()
    if (!spell.level) select.add(new Option('Cantrip · no slot', '0'))
    for (let level = spell.level; level > 0 && level <= 3; level++) {
      const label = levelLabel(level) + (level > spell.level ? ' · upcast' : '')
      select.add(new Option(label, String(level)))
    }
    const firstAvailable = [...select.options].findIndex(
      (option) => !Number(option.value) || slots[Number(option.value)],
    )
    select.selectedIndex = firstAvailable
    updateCastControls()
  }

  function openSwap(spell) {
    replacing = spell
    search.value = ''
    showSwapPicker()
    dialog.showModal()
    search.focus()
  }

  function showSwapPicker() {
    find('#swap-title').textContent = 'Swap ' + replacing.name
    picker.hidden = false
    preview.hidden = true
    renderReplacements()
  }

  function previewReplacement(spell) {
    find('#swap-title').textContent = spell.name
    find('#swap-meta').textContent = levelLabel(spell.level) + ' · ' + spell.meta + ' · Replaces ' + replacing.name
    const description = find('#swap-description')
    description.textContent = spell.description
    description.scrollTop = 0
    picker.hidden = true
    preview.hidden = false
    find('#swap-confirm').onclick = () => {
      known.delete(replacing.name)
      known.add(spell.name)
      dialog.close()
      renderList()
      showSpell(spell)
      picks.querySelector('.spell-pick[aria-pressed="true"]').focus()
    }
    find('#swap-back').focus()
  }

  function renderReplacements() {
    const current = spells.filter((spell) => known.has(spell.name) && spell !== replacing)
    const hasFirstLevel = current.some((spell) => spell.level === 1)
    const thirdLevelCount = current.filter((spell) => spell.level === 3).length
    const query = search.value.trim().toLowerCase()
    const choices = spells
      .filter(
        (spell) =>
          !known.has(spell.name) &&
          Boolean(spell.level) === Boolean(replacing.level) &&
          (!spell.level || hasFirstLevel || spell.level === 1) &&
          (spell.level !== 3 || thirdLevelCount < 4) &&
          spell.name.toLowerCase().includes(query),
      )
      .sort((first, second) => first.level - second.level || first.name.localeCompare(second.name))

    results.replaceChildren()
    let previousLevel = -1
    for (const spell of choices) {
      if (spell.level !== previousLevel) {
        const heading = document.createElement('h3')
        heading.className = 'spell-level'
        heading.textContent = spell.level ? levelLabel(spell.level) : 'Cantrips'
        results.append(heading)
        previousLevel = spell.level
      }
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = spell.name
      button.onclick = () => previewReplacement(spell)
      results.append(button)
    }
    if (!choices.length) results.textContent = 'No matching spells'
  }

  edit.onclick = () => {
    editing = !editing
    edit.setAttribute('aria-pressed', String(editing))
    edit.textContent = editing ? 'Done' : 'Edit spells'
    renderList()
    showSpell(chosen)
  }
  find('#swap-back').onclick = () => {
    showSwapPicker()
    search.focus()
  }
  search.oninput = renderReplacements
  select.onchange = updateCastControls
  cast.onclick = () => {
    const level = Number(select.value)
    const detail = { name: chosen.name, level, concentration: chosen.concentration }
    if (!chosen.saveAbility && chosen.roll) {
      detail.dice = chosen.roll
        .replace('{level}', level)
        .replace('{cha}', signed(charisma))
        .replace('{sleepDice}', 5 + 2 * (level - 1))
    }
    if (!chosen.saveAbility && chosen.attackRoll) detail.attackMod = 3 + charisma
    app.dispatchEvent(new CustomEvent('bard:cast', { detail }))
    status.textContent = 'Cast · ' + chosen.name + (level ? ' · ' + levelLabel(level) + ' slot used' : '')
  }
  app.addEventListener('bard:slots', (event) => {
    slots = event.detail.slots
    updateCastControls()
  })
  app.addEventListener('bard:character', (event) => {
    charisma = event.detail.charisma
    find('[data-save-dc]').textContent = 11 + charisma
    find('[data-attack]').textContent = signed(3 + charisma)
    showGuidance()
  })
  renderList()
  showSpell(chosen)
  return () => [...known]
}
