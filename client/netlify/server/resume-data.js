const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const personalKeys = ['full_name', 'profession', 'email', 'phone', 'location', 'linkedin', 'website']
const sectionKeys = {
  experience: ['company', 'position', 'start_date', 'end_date', 'description', 'is_current'],
  education: ['institution', 'degree', 'field', 'graduation_date', 'gpa'],
  project: ['name', 'type', 'description'],
}

function pickFields(input, keys) {
  if (!object(input)) return {}
  return Object.fromEntries(keys.flatMap((key) => {
    const value = input[key]
    if (key === 'is_current') return typeof value === 'boolean' ? [[key, value]] : []
    return typeof value === 'string' ? [[key, value.slice(0, 8000)]] : []
  }))
}

export function resumeContent(input) {
  if (!object(input)) return {}
  const result = pickFields(input, ['professional_summary'])
  if (object(input.personal_info)) result.personal_info = pickFields(input.personal_info, personalKeys)
  for (const [section, keys] of Object.entries(sectionKeys)) {
    if (Array.isArray(input[section])) {
      result[section] = input[section].slice(0, 100).filter(object).map((entry) => pickFields(entry, keys))
    }
  }
  if (Array.isArray(input.skills)) result.skills = input.skills.slice(0, 200).filter((skill) => typeof skill === 'string').map((skill) => skill.slice(0, 250))
  if (['classic', 'modern', 'minimal', 'minimal-image'].includes(input.template)) result.template = input.template
  if (typeof input.accent_color === 'string' && /^#[0-9a-f]{6}$/i.test(input.accent_color)) result.accent_color = input.accent_color
  return result
}

export function resumeResponse(row) {
  return {
    template: 'classic',
    accent_color: '#3B82F6',
    professional_summary: '',
    experience: [],
    education: [],
    project: [],
    skills: [],
    ...row.content,
    personal_info: {
      ...row.content.personal_info,
      image: row.photoKey ? `/api/resumes/photo/${row.id}?v=${row.photoKey}` : '',
    },
    _id: row.id,
    title: row.title,
    public: row.public,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export function resumeTitle(title) {
  return typeof title === 'string' ? title.trim().slice(0, 200) : ''
}
