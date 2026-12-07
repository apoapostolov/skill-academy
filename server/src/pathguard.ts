import path from 'node:path'

/**
 * Resolves a path supplied by a caller only when it stays inside an expected owner.
 * Use `exact` for a known file or package path, and the default for a directory tree.
 */
export function trustedPath(candidate: string, roots: string[], exact = false): string | null {
  const target = path.resolve(candidate)
  const allowed = roots.some((root) => {
    const base = path.resolve(root).toLowerCase()
    const value = target.toLowerCase()
    return exact ? value === base : value.startsWith(`${base}${path.sep}`)
  })
  return allowed ? target : null
}

/** A GitHub ref is one path inside the repository. It never carries a URL or a query. */
export function validRef(ref: string): boolean {
  if (!ref || ref.length > 200 || ref.trim() !== ref) return false
  if (!/^[A-Za-z0-9._/-]+$/.test(ref)) return false
  return ref.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}
