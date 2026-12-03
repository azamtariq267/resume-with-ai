import OpenAI from 'openai'

let ai
const client = () => ai ??= new OpenAI({ maxRetries: 0, timeout: 45_000 })

const prompts = {
  'enhance-pro-sum': 'Rewrite this professional resume summary in 1–2 concise, ATS-friendly sentences. Preserve the facts and return only the revised text.',
  'enhance-job-description': 'Rewrite this resume job description using action verbs. Preserve the facts and never invent metrics. Return only the revised text.',
  'upload-resume': `Extract the supplied resume into a JSON object. Do not invent details. Use these keys: professional_summary (string), skills (string array), personal_info (full_name, profession, email, phone, location, linkedin, website), experience (array of company, position, start_date, end_date, description, is_current), education (array of institution, degree, field, graduation_date, gpa), and project (array of name, type, description). Use strings for fields except is_current, which is a boolean.`,
}

export function aiInputLimit(action) {
  return Object.hasOwn(prompts, action) ? (action === 'upload-resume' ? 35_000 : 8_000) : 0
}

export async function generateResumeContent(action, input) {
  const response = await client().chat.completions.create({
    model: 'gpt-4.1-mini',
    messages: [{ role: 'system', content: prompts[action] }, { role: 'user', content: input }],
    max_completion_tokens: action === 'upload-resume' ? 4000 : 500,
    ...(action === 'upload-resume' && { response_format: { type: 'json_object' } }),
  })
  const content = response.choices[0]?.message.content?.trim()
  if (!content) throw new Error('Empty AI response')
  return action === 'upload-resume' ? JSON.parse(content) : content
}

export async function removePhotoBackground(image) {
  const result = await client().images.edit({
    model: 'gpt-image-1.5',
    image,
    background: 'transparent',
    output_format: 'png',
    input_fidelity: 'high',
    size: '1024x1024',
    prompt: 'Remove only the background of this profile photo. Keep the subject, face, clothing, and colors unchanged. Output the subject on a transparent background.',
  })
  const encoded = result.data?.[0]?.b64_json
  if (!encoded) throw new Error('Empty AI image response')
  return new Blob([Buffer.from(encoded, 'base64')], { type: 'image/png' })
}
