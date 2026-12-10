import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import test from 'node:test'

const assets = new URL('../supabase/assets/', import.meta.url)
const manifest = JSON.parse(await fs.readFile(new URL('manifest.json', assets), 'utf8'))

test('all three preserved template images match their manifest', async () => {
  assert.equal(manifest.templateId, '01a25699-75a0-7592-b78e-970f28857b7f')
  assert.equal(manifest.assets.length, 3)
  for (const asset of manifest.assets) {
    const bytes = await fs.readFile(new URL(asset.file, assets))
    assert.equal(bytes.length, asset.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256)
    assert.equal(new URL(asset.sourceUrl).hostname, `${manifest.projectRef}.supabase.co`)
    assert.equal(new URL(asset.sourceUrl).pathname, `/storage/v1/object/public/${asset.bucket}/${asset.path}`)
  }
})

test('the single baseline references only backed-up Supabase template assets', async () => {
  const directory = new URL('../supabase/migrations/', import.meta.url)
  const files = (await fs.readdir(directory)).filter((file) => file.endsWith('.sql'))
  assert.deepEqual(files, ['20261210000000_initial_schema.sql'])
  const sql = await fs.readFile(new URL(files[0], directory), 'utf8')
  const urls = new Set(sql.match(/https:\/\/[^"\s]+\/storage\/v1\/object\/public\/[^"\s]+/g))
  assert.deepEqual([...urls].sort(), manifest.assets.map((asset) => asset.sourceUrl).sort())
})
