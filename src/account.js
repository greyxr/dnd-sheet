import { mountSheet } from './sheet.js'

const tokenKey = 'dnd-sheet:token'
const maxCharacters = 12
const migratedId = '00000000-0000-0000-0000-000000000001'
const config = JSON.parse(document.getElementById('dnd-config').textContent)
const gate = document.getElementById('dnd-gate')
const gateStatus = document.getElementById('gate-status')
const googleHost = document.getElementById('google-button')
let root = document.getElementById('bard-demo')
const template = root.cloneNode(true)
let session = null
let state = null
let authAttempt = 0
let googleReady
let pendingSave = false

function readSession(key) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function writeSession(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {}
}

function request(path, token, body) {
  return fetch(config.apiBase + path, {
    method: body === undefined ? 'GET' : 'PUT',
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
  })
}

async function errorMessage(response) {
  const body = await response.json().catch(() => null)
  return body?.error || body?.message || 'Request failed (' + response.status + ')'
}

function draftKey(subject) {
  return 'dnd-sheet:draft:' + subject
}

function rosterFrom(record) {
  if (
    record?.version === 2 &&
    Array.isArray(record.characters) &&
    record.characters.length <= maxCharacters &&
    record.characters.every(
      (entry) => typeof entry?.id === 'string' && entry.record?.version === 1 && entry.record.fields,
    )
  ) {
    const ids = new Set(record.characters.map(({ id }) => id))
    if (ids.size === record.characters.length && ids.has(record.active)) return record
  }
  const saved = record?.version === 1 ? record : null
  return { version: 2, active: migratedId, characters: [{ id: migratedId, record: saved }] }
}

function syncPicker() {
  const picker = root.querySelector('#character-picker')
  picker.replaceChildren()
  for (const [index, entry] of session.roster.characters.entries()) {
    const name = entry.record?.fields?.profile?.name || 'Bard ' + (index + 1)
    picker.add(new Option(name, entry.id))
  }
  picker.value = session.roster.active
}

function activeEntry() {
  return session.roster.characters.find(({ id }) => id === session.roster.active)
}

function replaceSheet(record) {
  const next = template.cloneNode(true)
  const nextState = mountSheet(next, session.data, record)
  root.replaceWith(next)
  root = next
  state = nextState
  root.hidden = false
  root.querySelector('#save-preview').disabled = pendingSave
  root.querySelector('#reload-characters').hidden = !session.conflict
  gate.hidden = true
  syncPicker()
}

function captureActive() {
  activeEntry().record = state.snapshot()
  return session.roster
}

function persistDraft() {
  if (session && state && !root.hidden) {
    writeSession(
      draftKey(session.data.subject),
      JSON.stringify({
        roster: captureActive(),
        revision: session.revision,
      }),
    )
  }
}

async function signIn(token, discardDraft = false) {
  const attempt = ++authAttempt
  gateStatus.textContent = 'Checking account…'
  try {
    const response = await request('/dnd/bootstrap', token)
    if (!response.ok) throw new Error(await errorMessage(response))
    const data = await response.json()
    if (attempt !== authAttempt) return
    if (typeof data.subject !== 'string' || !data.subject) throw new Error('Missing account identity.')
    const serverRoster = rosterFrom(data.character)
    const draft = discardDraft ? null : parseDraft(data.subject)
    session = {
      token,
      data,
      roster: draft ? rosterFrom(draft.roster || draft) : serverRoster,
      revision: draft && Object.hasOwn(draft, 'revision') ? draft.revision : data.revision,
      conflict: false,
    }
    try {
      replaceSheet(activeEntry().record)
      if (discardDraft) writeSession(draftKey(data.subject), null)
    } catch (error) {
      if (!draft) throw error
      writeSession(draftKey(data.subject), null)
      session.roster = serverRoster
      session.revision = data.revision
      replaceSheet(activeEntry().record)
    }
    writeSession(tokenKey, token)
  } catch (error) {
    if (attempt !== authAttempt) return
    lock(error.message)
  }
}

function parseDraft(subject) {
  try {
    return JSON.parse(readSession(draftKey(subject)))
  } catch {
    return null
  }
}

function showGoogle() {
  if (googleReady) return
  if (!config.apiBase || !config.googleClientId) {
    gateStatus.textContent = 'Google sign-in and the API need to be configured.'
    return
  }
  googleReady = true
  const script = document.createElement('script')
  script.src = 'https://accounts.google.com/gsi/client'
  script.async = true
  script.onload = () => {
    google.accounts.id.initialize({
      client_id: config.googleClientId,
      auto_select: false,
      callback: ({ credential }) => signIn(credential),
    })
    google.accounts.id.renderButton(googleHost, {
      theme: 'filled_black',
      size: 'large',
      width: googleHost.clientWidth,
    })
  }
  script.onerror = () => {
    googleReady = false
    gateStatus.textContent = 'Could not load Google sign-in.'
    script.remove()
  }
  document.head.append(script)
}

function lock(message) {
  authAttempt++
  session = null
  state = null
  writeSession(tokenKey, null)
  const next = template.cloneNode(true)
  root.replaceWith(next)
  root = next
  gate.hidden = false
  gateStatus.textContent = message
  showGoogle()
}

async function save() {
  if (!session || pendingSave) return
  const owner = session
  pendingSave = true
  root.querySelector('#save-preview').disabled = true
  root.querySelector('#preview-status').textContent = 'Saving…'
  try {
    const roster = captureActive()
    const snapshot = JSON.stringify(roster)
    const response = await request('/dnd/character', owner.token, {
      ...roster,
      revision: owner.revision ?? null,
    })
    if (session !== owner) return
    if (response.status === 401 || response.status === 403) {
      persistDraft()
      lock('Sign in again to save your edits.')
    } else if (response.status === 409) {
      owner.conflict = true
      root.querySelector('#reload-characters').hidden = false
      root.querySelector('#preview-status').textContent =
        'Another session saved changes. Export your edits before reloading.'
    } else if (!response.ok) {
      throw new Error(await errorMessage(response))
    } else {
      const { revision } = await response.json()
      if (session !== owner) return
      owner.revision = revision
      owner.conflict = false
      root.querySelector('#reload-characters').hidden = true
      if (snapshot === JSON.stringify(captureActive())) {
        writeSession(draftKey(owner.data.subject), null)
      } else {
        persistDraft()
      }
      root.querySelector('#preview-status').textContent = 'Saved'
    }
  } catch (error) {
    if (session === owner) root.querySelector('#preview-status').textContent = error.message
  } finally {
    pendingSave = false
    root.querySelector('#save-preview').disabled = false
  }
}

function selectCharacter(id) {
  if (id === session.roster.active || !session.roster.characters.some((entry) => entry.id === id)) return
  captureActive()
  session.roster.active = id
  replaceSheet(activeEntry().record)
  persistDraft()
}

function newCharacter() {
  const count = session.roster.characters.length
  if (count >= maxCharacters) {
    root.querySelector('#preview-status').textContent = 'Roster is full (12 characters).'
    return
  }
  const id = crypto.randomUUID()
  const record = { version: 1, fields: { profile: { name: 'Bard ' + (count + 1) } } }
  session.roster.characters.push({ id, record })
  selectCharacter(id)
  const editor = root.querySelector('.character-editor')
  editor.open = true
  editor.querySelector('[name="name"]').select()
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (!session || !state || !button || !root.contains(button)) return

  if (button.id === 'sign-out') {
    writeSession(draftKey(session.data.subject), null)
    window.google?.accounts.id.disableAutoSelect()
    lock('Signed out')
  } else if (button.id === 'save-preview') {
    save()
  } else if (button.id === 'reload-characters') {
    signIn(session.token, true)
  } else if (button.id === 'new-character') {
    newCharacter()
  } else if (button.id === 'import-character') {
    root.querySelector('#character-file').click()
  } else if (button.id === 'export-character') {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state.snapshot(), null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'bard-character.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  } else {
    persistDraft()
  }
})

document.addEventListener('submit', (event) => {
  if (!session || !root.contains(event.target)) return
  if (event.target.matches('[data-character-form], #custom-roll')) {
    persistDraft()
    syncPicker()
  }
})

document.addEventListener('change', async (event) => {
  if (!session || !state || !root.contains(event.target)) return
  if (event.target.id === 'character-picker') {
    selectCharacter(event.target.value)
    return
  }
  if (event.target.id !== 'character-file') {
    persistDraft()
    return
  }
  const file = event.target.files[0]
  if (!file) return
  const owner = session
  try {
    if (file.size > 100_000) throw new Error('Character file is too large.')
    const id = owner.roster.active
    const record = JSON.parse(await file.text())
    if (session !== owner || owner.roster.active !== id) return
    replaceSheet(record)
    persistDraft()
    syncPicker()
    root.querySelector('#preview-status').textContent = 'Imported'
  } catch (error) {
    if (session === owner) root.querySelector('#preview-status').textContent = error.message
  } finally {
    event.target.value = ''
  }
})

const cachedToken = readSession(tokenKey)
if (cachedToken) signIn(cachedToken)
else showGoogle()
