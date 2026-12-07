import fs from 'node:fs/promises'

const metadataUrl = 'https://fonts.google.com/metadata/fonts'
const batchSize = 150

function readEnv(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((line) => line && !line.trimStart().startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=')
        return [line.slice(0, index), line.slice(index + 1).trim()]
      }),
  )
}

function sqlString(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}

function getVariants(fonts) {
  const variants = Object.keys(fonts ?? [])
    .map((key) => {
      const match = key.match(/^(\d{3})(i)?$/)
      if (!match) return null
      return {
        weight: Number(match[1]),
        style: match[2] ? 'italic' : 'normal',
      }
    })
    .filter((variant) => variant && variant.weight >= 100 && variant.weight <= 900)
  const unique = new Map(variants.map((variant) => [`${variant.style}-${variant.weight}`, variant]))
  return [...unique.values()]
}

async function main() {
  const env = readEnv(await fs.readFile('.env', 'utf8'))
  if (!env.VITE_SUPABASE_URL || !env.SUPABASE_ACCESS_TOKEN) {
    throw new Error('Faltan VITE_SUPABASE_URL o SUPABASE_ACCESS_TOKEN en .env')
  }

  const projectRef = new URL(env.VITE_SUPABASE_URL).hostname.split('.')[0]
  const endpoint = `https://api.supabase.com/v1/projects/${projectRef}/database/query`
  const response = await fetch(metadataUrl)
  if (!response.ok) throw new Error(`Google Fonts respondió ${response.status}`)
  const metadata = await response.json()
  const families = (metadata.familyMetadataList ?? [])
    .map((font) => ({
      family: font.family,
      variants: getVariants(font.fonts),
    }))
    .filter((font) => font.family && font.variants.length > 0)

  async function runQuery(query) {
    const result = await fetch(endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ query }),
    })
    const body = await result.text()
    if (!result.ok) throw new Error(`Supabase respondió ${result.status}: ${body}`)
    return body
  }

  const businessRows = JSON.parse(await runQuery('select "id" from public."Negocios";'))
  const businessIds = businessRows.map((row) => row.id)
  if (businessIds.length === 0) {
    console.log('No hay negocios para sincronizar.')
    return
  }

  for (const businessId of businessIds) {
    for (let offset = 0; offset < families.length; offset += batchSize) {
      const batch = families.slice(offset, offset + batchSize)
      const familyValues = batch
        .map((font) => `(${sqlString(businessId)}, 'GOOGLE', ${sqlString(font.family)}, ${sqlString(font.family)}, ${sqlString(font.family)})`)
        .join(',\n')
      await runQuery(`
        insert into public."FuentesTipograficas" (
          "negocioId", "proveedor", "claveProveedor", "nombre", "familiaCss"
        )
        values ${familyValues}
        on conflict ("negocioId", "proveedor", "claveProveedor") do update
          set "nombre" = excluded."nombre",
              "familiaCss" = excluded."familiaCss",
              "fechaActualizacion" = now();
      `)

      const variantValues = batch
        .flatMap((font) => font.variants.map((variant) => `(${sqlString(businessId)}, ${sqlString(font.family)}, ${variant.weight}, ${sqlString(variant.style)})`))
        .join(',\n')
      if (variantValues.length > 0) {
        await runQuery(`
          insert into public."VariantesFuentes" ("fuenteId", "peso", "estilo")
          select fuente."id", catalogo."peso", catalogo."estilo"
          from (values ${variantValues}) as catalogo("negocioId", "familia", "peso", "estilo")
          join public."FuentesTipograficas" fuente
            on fuente."negocioId" = catalogo."negocioId"::uuid
           and fuente."proveedor" = 'GOOGLE'
           and fuente."claveProveedor" = catalogo."familia"
          on conflict ("fuenteId", "peso", "estilo") do nothing;
        `)
      }
      console.log(`${businessId}: ${Math.min(offset + batchSize, families.length)}/${families.length} familias`)
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
