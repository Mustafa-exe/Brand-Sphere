import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, beforeEach, test } from 'node:test'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

const projectId = 'demo-brand-sphere-rules'
const emulatorAddress = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'
const [host, port] = emulatorAddress.split(':')
const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')
const environment = await initializeTestEnvironment({
  projectId,
  firestore: { rules, host, port: Number(port) },
})

const onboardingProfile = {
  company: 'Example Company',
  domain: 'example.com',
  sector: 'B2B Enterprise SaaS',
  size: '51–250 employees',
  region: 'North America',
  audiences: 'Marketing leadership',
  offerings: 'Market intelligence',
  differentiators: 'Evidence-led insights',
  competitors: 'Example Competitor',
  goals: ['Increase category awareness'],
}

function accountContext(uid = 'owner-1', email = 'owner@example.com') {
  const firestore = environment.authenticatedContext(uid, { email }).firestore()
  return {
    firestore,
    userRef: doc(firestore, 'users', uid),
  }
}

async function provisionOwner(firestore, uid = 'owner-1', email = 'owner@example.com') {
  const userRef = doc(firestore, 'users', uid)
  const workspaceRef = doc(collection(firestore, 'workspaces'))
  const memberRef = doc(firestore, 'workspaces', workspaceRef.id, 'members', uid)
  const workspaceName = 'Example Workspace'
  const name = 'Example Owner'

  await runTransaction(firestore, async (transaction) => {
    await transaction.get(userRef)
    const timestamp = serverTimestamp()
    transaction.set(workspaceRef, {
      name: workspaceName,
      ownerUid: uid,
      createdAt: timestamp,
    })
    transaction.set(memberRef, {
      uid,
      email,
      name,
      role: 'owner',
      joinedAt: timestamp,
    })
    transaction.set(userRef, {
      uid,
      email,
      name,
      workspaceId: workspaceRef.id,
      workspaceName,
      role: 'owner',
      onboardingComplete: false,
      createdAt: timestamp,
    })
  })

  return { userRef, workspaceRef, memberRef }
}

before(async () => environment.clearFirestore())
beforeEach(async () => environment.clearFirestore())
after(async () => environment.cleanup())

test('allows atomic owner, membership, and workspace creation', async () => {
  const { firestore } = accountContext()
  const refs = await provisionOwner(firestore)
  const userSnapshot = await assertSucceeds(getDoc(refs.userRef))

  assert.equal(userSnapshot.data().role, 'owner')
  assert.equal(userSnapshot.data().workspaceId, refs.workspaceRef.id)
})

test('rejects partial provisioning and client-side role escalation', async () => {
  const { firestore, userRef } = accountContext()
  await assertFails(setDoc(userRef, {
    uid: 'owner-1',
    email: 'owner@example.com',
    name: 'Example Owner',
    workspaceId: 'unprovisioned',
    workspaceName: 'Fake Workspace',
    role: 'owner',
    onboardingComplete: false,
    createdAt: serverTimestamp(),
  }))

  await provisionOwner(firestore)
  await assertFails(updateDoc(userRef, { role: 'admin' }))
})

test('allows validated onboarding and rejects a malformed company domain', async () => {
  const { firestore } = accountContext()
  const { userRef, workspaceRef } = await provisionOwner(firestore)

  await assertSucceeds(runTransaction(firestore, async (transaction) => {
    await transaction.get(userRef)
    await transaction.get(doc(firestore, 'workspaces', workspaceRef.id, 'members', 'owner-1'))
    await transaction.get(workspaceRef)
    transaction.update(workspaceRef, {
      name: onboardingProfile.company,
      profile: onboardingProfile,
      setupComplete: true,
      updatedAt: serverTimestamp(),
    })
    transaction.update(userRef, {
      workspaceName: onboardingProfile.company,
      onboardingComplete: true,
      onboardingCompletedAt: serverTimestamp(),
    })
  }))

  const invalidProfile = { ...onboardingProfile, domain: 'not a domain' }
  await assertFails(runTransaction(firestore, async (transaction) => {
    await transaction.get(userRef)
    await transaction.get(doc(firestore, 'workspaces', workspaceRef.id, 'members', 'owner-1'))
    await transaction.get(workspaceRef)
    transaction.update(workspaceRef, {
      name: invalidProfile.company,
      profile: invalidProfile,
      setupComplete: true,
      updatedAt: serverTimestamp(),
    })
    transaction.update(userRef, {
      workspaceName: invalidProfile.company,
      onboardingComplete: true,
      onboardingCompletedAt: serverTimestamp(),
    })
  }))
})

test('allows workspace feature records for members and rejects outsiders', async () => {
  const { firestore } = accountContext()
  const { workspaceRef } = await provisionOwner(firestore)
  const paths = ['trends/topic-1', 'competitors/company-1', 'newsArticles/article-1', 'reports/report-1', 'library/item-1', 'alerts/alert-1']

  for (const path of paths) {
    await assertSucceeds(setDoc(doc(firestore, 'workspaces', workspaceRef.id, ...path.split('/')), { title: 'Workspace record' }))
  }

  const outsiderDb = environment.authenticatedContext('outsider', { email: 'outsider@example.com' }).firestore()
  await assertFails(getDoc(doc(outsiderDb, 'workspaces', workspaceRef.id, 'reports', 'report-1')))
  await assertFails(setDoc(doc(outsiderDb, 'workspaces', workspaceRef.id, 'trends', 'outsider-topic'), { title: 'Unauthorized record' }))
})
