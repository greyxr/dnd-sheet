export const maxNoteLength = 3000

export function setupCharacter(app, collegeData, raceFeatures, fields) {
  const sheet = app.querySelector('#character')
  const form = sheet.querySelector('[data-character-form]')
  const choices = form.querySelector('[data-expertise-options]')
  const status = form.querySelector('[data-character-status]')
  const abilityForSkill = {
    Acrobatics: 'dexterity',
    'Animal Handling': 'wisdom',
    Arcana: 'intelligence',
    Athletics: 'strength',
    Deception: 'charisma',
    History: 'intelligence',
    Insight: 'wisdom',
    Intimidation: 'charisma',
    Investigation: 'intelligence',
    Medicine: 'wisdom',
    Nature: 'intelligence',
    Perception: 'wisdom',
    Performance: 'charisma',
    Persuasion: 'charisma',
    Religion: 'intelligence',
    'Sleight of Hand': 'dexterity',
    Stealth: 'dexterity',
    Survival: 'wisdom',
  }
  const proficient = ['Acrobatics', 'Deception', 'Insight', 'Perception', 'Performance', 'Persuasion', 'Stealth']
  const expertise = ['Performance', 'Persuasion']
  const abilities = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma']
  const signed = (value) => (value >= 0 ? '+' : '−') + Math.abs(value)
  const proficiency = 3
  const raceSelect = app.querySelector('[data-race]')
  const races = { human: { speed: 30, skills: 6 }, centaur: { speed: 40, skills: 6 }, 'half-elf': { speed: 30, skills: 7 } }

  function showRace() {
    const { speed, skills } = races[raceSelect.value]
    sheet.querySelector('[data-speed]').textContent = speed + ' ft'
    const traits = raceFeatures[raceSelect.value] || []
    const racialTraits = sheet.querySelector('[data-racial-traits]')
    racialTraits.hidden = traits.length === 0
    racialTraits.querySelector('h2').textContent = raceSelect.selectedOptions[0].textContent + ' traits'
    fillFeatureButtons(racialTraits.querySelector('[data-racial-features]'), traits)
    sheet.querySelector('[data-skill-limit]').textContent = 'Up to ' + skills + ' trained skills · 2 expertise'
  }

  raceSelect.addEventListener('change', showRace)
  raceSelect.value = fields.race || raceSelect.value
  showRace()

  for (const skill of Object.keys(abilityForSkill)) {
    const label = document.createElement('label')
    const select = document.createElement('select')
    select.name = skill
    select.add(new Option('Untrained', '0'))
    select.add(new Option('Proficient', '1'))
    select.add(new Option('Expertise', '2'))
    select.value = expertise.includes(skill) ? '2' : proficient.includes(skill) ? '1' : '0'
    label.append(skill, select)
    choices.append(label)
  }

  function apply(values) {
    const mods = Object.fromEntries(abilities.map((name) => [name, Math.floor((Number(values[name]) - 10) / 2)]))
    for (const button of sheet.querySelectorAll('[data-roll]')) {
      const label = button.dataset.roll
      const [ability] = label.toLowerCase().split(' ')
      if (label === 'Initiative') {
        button.dataset.mod = mods.dexterity + 1
        button.querySelector('strong').textContent = signed(mods.dexterity + 1)
      } else if (label === 'Hit Die') {
        button.dataset.dice = '1d8' + (mods.constitution >= 0 ? '+' : '') + mods.constitution
      } else if (label.endsWith(' check')) {
        button.dataset.mod = mods[ability] + 1
        button.querySelector('strong').textContent = values[ability] + ' (' + signed(mods[ability]) + ')'
      } else if (label.endsWith(' saving throw')) {
        const trained = ability === 'dexterity' || ability === 'charisma'
        const bonus = mods[ability] + (trained ? proficiency : 0)
        button.dataset.mod = bonus
        button.textContent = label.replace(' saving throw', '') + ' ' + signed(bonus) + (trained ? ' · proficient' : '')
      } else if (abilityForSkill[label]) {
        const rank = Number(values[label])
        const bonus = mods[abilityForSkill[label]] + (rank ? rank * proficiency : 1)
        button.dataset.mod = bonus
        button.textContent = label + ' ' + signed(bonus) + ['', ' · proficient', ' · expertise'][rank]
      } else if (label.endsWith(' attack')) {
        const bonus = (label.startsWith('Longsword') ? mods.strength : mods.dexterity) + proficiency
        button.dataset.mod = bonus
        button.textContent = label.replace(' attack', '') + ' · ' + signed(bonus) + ' to hit'
      } else if (label.endsWith(' damage')) {
        const sword = label.startsWith('Longsword')
        const die = sword ? '1d8' : '1d4'
        const modifier = sword ? mods.strength : mods.dexterity
        button.dataset.dice = die + (modifier >= 0 ? '+' : '') + modifier
        button.textContent = label + ' · ' + die + ' ' + signed(modifier)
      }
    }
    const perceptionRank = Number(values.Perception)
    sheet.querySelector('[data-passive]').textContent = 10 + mods.wisdom + perceptionRank * proficiency
    app.querySelector('[data-background]').textContent = values.background
    app.dispatchEvent(
      new CustomEvent('bard:character', { detail: { name: values.name, maxHp: Number(values.maxHp), ...mods } }),
    )
  }

  const featureCard = sheet.querySelector('.feature-card')
  const featureTitle = featureCard.querySelector('h2')
  const featureCopy = featureCard.querySelector('[data-feature-copy]')

  function openFeature(name, content) {
    featureTitle.textContent = name
    featureCopy.replaceChildren(content)
    featureCard.showModal()
  }

  for (const button of sheet.querySelectorAll('[data-feature]')) {
    button.addEventListener('click', () => {
      openFeature(button.textContent, button.nextElementSibling.content.cloneNode(true))
    })
  }

  const collegeSelect = app.querySelector('[data-college]')
  const collegeFeatures = sheet.querySelector('[data-college-features]')

  function showCollege() {
    const college = collegeData[collegeSelect.value]
    sheet.querySelector('#features-title').textContent = college.name
    fillFeatureButtons(collegeFeatures, college.features)
  }

  function fillFeatureButtons(container, features) {
    container.replaceChildren()
    for (const feature of features) {
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-haspopup', 'dialog')
      button.textContent = feature.name
      button.onclick = () => openFeature(feature.name, feature.description)
      container.append(button)
    }
  }

  raceSelect.addEventListener('change', showRace)
  showRace()
  collegeSelect.value = fields.college || 'glamour'
  collegeSelect.addEventListener('change', showCollege)
  showCollege()

  const notes = [...sheet.querySelectorAll('[data-note]')]
  for (const input of notes) {
    input.maxLength = maxNoteLength
    input.value = fields.notes?.[input.dataset.note] || ''
  }
  for (const [name, value] of Object.entries(fields.profile || {})) {
    if (
      form.elements.namedItem(name) instanceof HTMLInputElement ||
      form.elements.namedItem(name) instanceof HTMLSelectElement
    ) {
      form.elements.namedItem(name).value = value
    }
  }
  let profile = Object.fromEntries(new FormData(form))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(form))
    values.name = values.name.trim()
    if (!values.name) {
      status.textContent = 'Enter a character name.'
      return
    }
    const ranks = Object.keys(abilityForSkill).map((skill) => values[skill])
    const limit = races[raceSelect.value].skills
    if (ranks.filter((rank) => rank !== '0').length > limit || ranks.filter((rank) => rank === '2').length !== 2) {
      status.textContent = 'Up to ' + limit + ' trained skills · exactly 2 expertise'
      return
    }
    profile = values
    apply(profile)
    form.closest('details').open = false
    status.textContent = ''
  })
  apply(profile)
  return () => ({
    profile,
    race: raceSelect.value,
    college: collegeSelect.value,
    notes: Object.fromEntries(notes.map((input) => [input.dataset.note, input.value])),
  })
}
