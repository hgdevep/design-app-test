import fs from 'node:fs/promises'
import { createHash } from 'node:crypto'

const directory = new URL('../supabase/assets/', import.meta.url)
const manifest = JSON.parse(await fs.readFile(new URL('manifest.json', directory), 'utf8'))
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const apply = process.argv.includes('--apply')
const projectIndex = process.argv.indexOf('--project-ref')
const project = projectIndex < 0 ? null : process.argv[projectIndex + 1]

async function main() {
  const files = []
  for (const asset of manifest.assets) {
    const bytes = await fs.readFile(new URL(asset.file, directory))
    if (hash(bytes) !== asset.sha256 || bytes.length !== asset.bytes) {
      throw new Error(`Archivo alterado: ${asset.file}`)
    }
    files.push({ asset, bytes })
  }
  if (!apply) {
    console.log(`${files.length} imágenes verificadas. Sin llamadas de red ni escrituras remotas.`)
    return
  }
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Faltan VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY')
  const target = new URL(url)
  if (project !== manifest.projectRef || target.hostname !== `${project}.supabase.co` || target.protocol !== 'https:') {
    throw new Error('El proyecto confirmado, .env y las URLs de la baseline deben coincidir.')
  }
  for (const { asset, bytes } of files) {
    const path = [asset.bucket, ...asset.path.split('/')].map(encodeURIComponent).join('/')
    const existing = await fetch(new URL(`/storage/v1/object/public/${path}`, target))
    if (existing.ok) {
      const remoteBytes = Buffer.from(await existing.arrayBuffer())
      if (hash(remoteBytes) !== asset.sha256) throw new Error(`No se sobrescribe un objeto distinto: ${asset.path}`)
      console.log(`Ya existe y coincide: ${asset.path}`)
      continue
    }
    // Storage may report missing public objects as HTTP 400 with statusCode 404.
    const error = await existing.json().catch(() => null)
    if (existing.status !== 404 && String(error?.statusCode) !== '404') {
      throw new Error(`No se pudo verificar ${asset.path}: HTTP ${existing.status}`)
    }
    const response = await fetch(new URL(`/storage/v1/object/${path}`, target), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key}`,
        apikey: key,
        'content-type': asset.contentType,
        'x-upsert': 'false',
      },
      body: bytes,
    })
    if (!response.ok) throw new Error(`No se pudo subir ${asset.path}: HTTP ${response.status}`)
    console.log(`Restaurado: ${asset.path}`)
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
