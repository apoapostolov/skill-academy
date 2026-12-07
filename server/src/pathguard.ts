import fs from 'node:fs'
import path from 'node:path'

function comparable(value: string): string {
  return process.platform === 'win32' ? value.toLowerCase() : value
}

/** Compares two paths with the host's case rules. */
export function samePath(a: string, b: string): boolean {
  return comparable(path.resolve(a)) === comparable(path.resolve(b))
}

function exists(target: string): boolean {
  try {
    fs.lstatSync(target)
    return true
  } catch {
    return false
  }
}

/** Resolves existing symlinked components and keeps any suffix that does not exist yet. */
function canonical(target: string): string {
  let current = path.resolve(target)
  const suffix: string[] = []
  while (!exists(current)) {
    const parent = path.dirname(current)
    if (parent === current) break
    suffix.unshift(path.basename(current))
    current = parent
  }
  let resolved = current
  try {
    resolved = fs.realpathSync.native(current)
  } catch {
    resolved = current
  }
  return suffix.length ? path.join(resolved, ...suffix) : resolved
}

/**
 * Resolves a path supplied by a caller only when it stays inside an expected owner.
 * Use `exact` for a known file or package path, and the default for a directory tree.
 */
export function trustedPath(candidate: string, roots: string[], exact = false): string | null {
  const target = canonical(candidate)
  const allowed = roots.some((root) => {
    const base = canonical(root)
    const value = comparable(target)
    const prefix = comparable(base)
    return exact ? value === prefix : value === prefix || value.startsWith(`${prefix}${path.sep}`)
  })
  return allowed ? target : null
}

/** A GitHub ref is one path inside the repository. It never carries a URL or a query. */
export function validRef(ref: string): boolean {
  if (!ref || ref.length > 200 || ref.trim() !== ref) return false
  if (!/^[A-Za-z0-9._+/-]+$/.test(ref)) return false
  return ref.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}
