import { useEffect, useState } from 'react'
import { getClubLogoBlob } from './api'

// INC-73: the club's logo or photo. The browser makes the picture small before it is sent
// (at most 512 px and 1 MB), and every logo is fetched once and shared by all avatars.

/** Pictures that can be chosen, and how large they may be before compressing. */
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const MAX_LOGO_UPLOAD_BYTES = 5 * 1024 * 1024
export const MAX_LOGO_BYTES = 1024 * 1024
const MAX_SIDE = 512

export type LogoProblem = 'type' | 'size'

/** Why a chosen file cannot be a logo, or null when it can. */
export function logoProblem(file: File): LogoProblem | null {
  if (!LOGO_TYPES.includes(file.type)) return 'type'
  if (file.size > MAX_LOGO_UPLOAD_BYTES) return 'size'
  return null
}

/** Scales the picture to at most 512 px and encodes it until it is at most 1 MB. */
export async function compressLogo(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  const encode = (quality: number) =>
    new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be read.'))), 'image/webp', quality),
    )
  for (const quality of [0.9, 0.8, 0.65, 0.5]) {
    const blob = await encode(quality)
    if (blob.size <= MAX_LOGO_BYTES) return blob
  }
  throw new Error('The picture could not be made smaller than 1 MB.')
}

// Shared logo cache: "clubId:version" → object URL.
const cache = new Map<string, Promise<string>>()

/** The logo of a club as an image URL, or null while it loads, fails, or when there is none. */
export function useClubLogo(clubId: string, logoVersion?: string | null, token?: string): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!logoVersion || !token) return
    const key = `${clubId}:${logoVersion}`
    let promise = cache.get(key)
    if (!promise) {
      promise = getClubLogoBlob(clubId, token).then((blob) => URL.createObjectURL(blob))
      promise.catch(() => cache.delete(key))
      cache.set(key, promise)
    }
    let active = true
    promise.then((u) => active && setUrl(u)).catch(() => active && setUrl(null))
    return () => {
      active = false
    }
  }, [clubId, logoVersion, token])
  return logoVersion && token ? url : null
}
