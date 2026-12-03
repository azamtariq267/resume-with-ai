import { randomUUID } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import { verifyRequestOrigin } from '@netlify/identity'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { getDb } from '../../db/index.ts'
import { resumes } from '../../db/schema.ts'
import { aiInputLimit, generateResumeContent, removePhotoBackground } from './ai.js'
import { resumeContent, resumeResponse, resumeTitle } from './resume-data.js'

export const config = { path: '/api/*' }

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const apiHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const json = (data, status = 200) => Response.json(data, { status, headers: apiHeaders })
const error = (message, status) => json({ message }, status)
const notFound = () => error('Resume not found', 404)
const photoStore = () => getStore({ name: 'resume-photos', consistency: 'strong' })
const defaultTitle = 'Untitled Resume'

async function getOwnerId(context) {
  const token = context.cookies.get('nf_jwt')
  const siteUrl = context.site.url || process.env.URL
  if (!token || !siteUrl) return null
  const userUrl = new URL('/.netlify/identity/user', siteUrl)
  userUrl.protocol = 'https:'
  const response = await fetch(userUrl, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  })
  if (response.status === 401 || response.status === 403) return null
  if (!response.ok) throw new Error('Identity user lookup failed')
  const user = await response.json()
  return typeof user.id === 'string' && uuid.test(user.id) ? user.id : null
}

const owned = (id, ownerId) => and(eq(resumes.id, id), eq(resumes.ownerId, ownerId))

async function findResume(filter) {
  const [resume] = await getDb().select().from(resumes).where(filter).limit(1)
  return resume
}

async function createResume(ownerId, title, content = {}) {
  const [resume] = await getDb().insert(resumes).values({ ownerId, title, content }).returning()
  return resumeResponse(resume)
}

async function photoResponse(resume) {
  if (!resume?.photoKey) return notFound()
  const photo = await photoStore().getWithMetadata(resume.photoKey, { type: 'stream' })
  if (!photo) return notFound()
  return new Response(photo.data, { headers: { ...apiHeaders, 'Content-Type': photo.metadata.contentType } })
}

async function photoIsValid(photo) {
  if (!(photo instanceof File) || !photo.size || photo.size > 4 * 1024 * 1024) return false
  const bytes = new Uint8Array(await photo.slice(0, 8).arrayBuffer())
  if (photo.type === 'image/png') return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)
  return photo.type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
}

async function removePhoto(key) {
  if (key) await photoStore().delete(key).catch(() => console.warn('Could not remove an unused resume photo'))
}

async function updateResume(request, ownerId) {
  let form
  let data
  try {
    form = await request.formData()
    data = JSON.parse(form.get('resumeData'))
  } catch {
    return error('Invalid resume data', 400)
  }

  const id = form.get('resumeId')
  if (typeof id !== 'string' || !uuid.test(id) || !data || typeof data !== 'object' || Array.isArray(data)) {
    return error('Invalid resume data', 400)
  }

  const content = resumeContent(data)
  const title = resumeTitle(data.title)
  const changes = {
    updatedAt: new Date(),
    content: sql`${resumes.content} || ${JSON.stringify(content)}::jsonb`,
    ...(title && { title }),
    ...(typeof data.public === 'boolean' && { public: data.public }),
  }
  const filter = owned(id, ownerId)
  let updateFilter = filter
  let photoKey
  let oldKey
  const file = form.get('image')
  if (file !== null) {
    if (!(await photoIsValid(file))) return error('Upload a PNG or JPEG photo no larger than 4 MB', 400)
    const current = await findResume(filter)
    if (!current) return notFound()
    oldKey = current.photoKey
    updateFilter = and(filter, oldKey ? eq(resumes.photoKey, oldKey) : isNull(resumes.photoKey))
    let photo = file
    if (form.get('removeBackground') === 'yes') {
      try {
        photo = await removePhotoBackground(file)
      } catch {
        return error('Background removal is unavailable. Try saving without it.', 502)
      }
    }
    photoKey = randomUUID()
    await photoStore().set(photoKey, photo, { metadata: { contentType: photo.type } })
    changes.photoKey = photoKey
  }

  const [resume] = await getDb().update(resumes).set(changes).where(updateFilter).returning()
  if (!resume) {
    await removePhoto(photoKey)
    return photoKey && await findResume(filter) ? error('The photo changed while saving. Try again.', 409) : notFound()
  }
  await removePhoto(oldKey)
  return json({ message: 'Saved successfully', resume: resumeResponse(resume) })
}

async function aiResponse(request, action, ownerId) {
  const limit = aiInputLimit(action)
  if (!limit) return error('Endpoint not found', 404)
  const body = await request.json().catch(() => null)
  const importing = action === 'upload-resume'
  const input = body?.[importing ? 'resumeText' : 'userContent']
  if (typeof input !== 'string' || !input.trim() || input.length > limit) {
    return error(`Enter between 1 and ${limit.toLocaleString('en-US')} characters`, 400)
  }
  let generated
  try {
    generated = await generateResumeContent(action, input)
  } catch {
    return error('AI assistance is temporarily unavailable', 502)
  }
  if (!importing) return json({ enhancedContent: generated })
  const resume = await createResume(ownerId, resumeTitle(body.title) || defaultTitle, resumeContent(generated))
  return json({ resumeId: resume._id }, 201)
}

export default async function handle(request, context) {
  const { pathname } = new URL(request.url)
  const method = request.method
  if (!pathname.startsWith('/api/')) return error('Endpoint not found', 404)
  const match = pathname.match(/^\/api\/resumes\/(get|public|photo|delete)\/([^/]+)$/)
  const [, operation, id] = match ?? []
  if (id && !uuid.test(id)) return notFound()

  try {
    if (method === 'GET' && operation === 'public') {
      const resume = await findResume(and(eq(resumes.id, id), eq(resumes.public, true)))
      return resume ? json({ resume: resumeResponse(resume) }) : notFound()
    }
    if (method === 'GET' && operation === 'photo') {
      const resume = await findResume(eq(resumes.id, id))
      if (!resume || (!resume.public && resume.ownerId !== await getOwnerId(context))) return notFound()
      return await photoResponse(resume)
    }

    const ownerId = await getOwnerId(context)
    if (!ownerId) return error('Sign in to continue', 401)
    if (method !== 'GET') {
      try {
        verifyRequestOrigin(request)
      } catch {
        return error('Cross-origin request refused', 403)
      }
    }

    if (method === 'GET' && pathname === '/api/users/resumes') {
      const rows = await getDb().select().from(resumes).where(eq(resumes.ownerId, ownerId)).orderBy(desc(resumes.updatedAt))
      return json({ resumes: rows.map(resumeResponse) })
    }
    if (method === 'POST' && pathname === '/api/resumes/create') {
      const body = await request.json().catch(() => null)
      if (!body) return error('Invalid resume data', 400)
      const resume = await createResume(ownerId, resumeTitle(body.title) || defaultTitle)
      return json({ message: 'Resume created successfully', resume }, 201)
    }
    if (method === 'PUT' && pathname === '/api/resumes/update') return await updateResume(request, ownerId)
    if (method === 'GET' && operation === 'get') {
      const resume = await findResume(owned(id, ownerId))
      return resume ? json({ resume: resumeResponse(resume) }) : notFound()
    }
    if (method === 'DELETE' && operation === 'delete') {
      const [resume] = await getDb().delete(resumes).where(owned(id, ownerId)).returning({ photoKey: resumes.photoKey })
      if (!resume) return notFound()
      await removePhoto(resume.photoKey)
      return json({ message: 'Resume deleted successfully' })
    }
    if (method === 'POST' && pathname.startsWith('/api/ai/')) return await aiResponse(request, pathname.slice('/api/ai/'.length), ownerId)
    return error('Endpoint not found', 404)
  } catch {
    console.error(`Resume API request failed (${method}, ${operation || 'api'})`)
    return error('The resume service is temporarily unavailable', 500)
  }
}
