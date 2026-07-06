import DOMPurify from 'dompurify'

export const sanitizeText = (value) => {
  return DOMPurify.sanitize(String(value ?? ''), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] })
}
