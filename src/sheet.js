import { maxNoteLength, setupCharacter } from './character.js'
import { setupRolls } from './rolls.js'
import { setupSpells } from './spells.js'

const limit = (value, min, max, fallback) => (Number.isInteger(value) ? Math.max(min, Math.min(max, value)) : fallback)

function normalize(record, bootstrap) {
  if (record?.version !== 1 || !record.fields || typeof record.fields !== 'object' || Array.isArray(record.fields)) {
    throw new Error('Choose a version 1 character JSON file.')
  }

  const source = record.fields
  const profile = {}
  const suppliedProfile = source.profile || {}
  for (const key of ['name', 'background']) {
    const value = suppliedProfile[key]
    if (typeof value === 'string' && (key === 'background' || value.trim())) profile[key] = value.slice(0, 40)
  }
  for (const key of ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma', 'maxHp']) {
    const value = Number(suppliedProfile[key])
    const valid = key === 'maxHp' ? limit(value, 1, 200, undefined) : limit(value, 3, 20, undefined)
    if (valid !== undefined) profile[key] = String(valid)
  }
  for (const [key, value] of Object.entries(suppliedProfile)) {
    if (/^[A-Z][a-zA-Z ]{2,30}$/.test(key) && ['0', '1', '2'].includes(value)) profile[key] = value
  }
  const slots = [4, 3, 3].map((max, index) => limit(source.slots?.[index], 0, max, max))
  const known = Array.isArray(source.known) ? [...new Set(source.known)] : []
  const levels = known.map((name) => bootstrap.catalog.spells.find((spell) => spell.name === name)?.level)
  const validKnown =
    known.length === 12 &&
    !levels.includes(undefined) &&
    levels.filter((level) => level === 0).length === 3 &&
    levels.includes(1) &&
    levels.filter((level) => level === 3).length <= 4
  const notes = {}
  for (const [key, value] of Object.entries(source.notes || {})) {
    if (typeof value === 'string') notes[key] = value.slice(0, maxNoteLength)
  }

  return {
    profile,
    notes,
    history: Array.isArray(source.history)
      ? source.history
          .filter(
            (entry) =>
              typeof entry?.label === 'string' && Number.isInteger(entry.total) && typeof entry.breakdown === 'string',
          )
          .slice(0, 8)
          .map(({ label, total, breakdown }) => ({
            label: label.slice(0, 100),
            total,
            breakdown: breakdown.slice(0, 500),
          }))
      : [],
    slots,
    known: validKnown ? known : bootstrap.catalog.known,
    race: ['human', 'centaur', 'half-elf'].includes(source.race) ? source.race : undefined,
    college: Object.hasOwn(bootstrap.colleges, source.college) ? source.college : 'glamour',
    hp: limit(source.hp, 0, 200, undefined),
    hitDice: limit(source.hitDice, 0, 6, undefined),
    inspiration: limit(source.inspiration, 0, 5, undefined),
    concentration: typeof source.concentration === 'string' ? source.concentration.slice(0, 100) : '',
    deathSaves: Array.isArray(source.deathSaves) ? source.deathSaves.slice(0, 6).map(Boolean) : [],
  }
}

export function mountSheet(root, bootstrap, record = bootstrap.character) {
  const { catalog, colleges } = bootstrap
  if (!Array.isArray(catalog?.spells) || catalog.known?.length !== 12 || !colleges?.glamour || !colleges?.eloquence) {
    throw new Error('The private rules catalog is unavailable.')
  }
  const fields = record ? normalize(record, bootstrap) : {}
  const spellState = setupSpells(root, catalog, fields)
  const rolls = setupRolls(root, fields)
  const character = setupCharacter(root, colleges, bootstrap.races || {}, fields)
  return { snapshot: () => ({ version: 1, fields: { ...character(), ...rolls(), known: spellState() } }) }
}
