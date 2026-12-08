import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { registerCatalogRoutes } from '../dist/catalog-routes.js'
import { HttpError } from '../dist/item.js'

test('HTTP catalog: route list/search/categories, validation and route precedence (fake store)', async () => {
  const received = []
  const item = { id: '4a80af55-553b-4485-a1bd-7ea2d5da521b', name: 'Tumbler', category: 'Botol minum', description: 'Tutup abu-abu', found_location: 'Koridor', floor: 7, found_at: '2026-12-06', status: 'AVAILABLE', image_url: '/uploads/items/3f4a7da2-9006-4ce3-972d-b2c71b56a0cf.webp' }
  const app = express()
  registerCatalogRoutes(app, {
    async listItems(query) { received.push(query); return { items: [item], total: 1 } },
    async listCategories() { return ['Botol minum'] }
  })
  app.get('/api/items/:id', (_req, res) => res.status(404).json({ error: 'Detail stub' }))
  app.use((err, _req, res, _next) => res.status(err instanceof HttpError ? err.status : 500).json({ error: err.message }))
  const server = app.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port
    const a = await fetch(base + '/api/items?keyword=TUM&floor=7')
    const b = await fetch(base + '/api/items/search?keyword=TUM&floor=7')
    assert.equal(a.status, 200)
    assert.equal(b.status, 200)
    const expected = { data: [item], pagination: { page: 1, limit: 12, total: 1, total_pages: 1 } }
    assert.deepEqual(await a.json(), expected)
    assert.deepEqual(await b.json(), expected)
    assert.deepEqual(received[0], received[1])
    assert.equal(received[0].keyword, 'TUM')
    assert.equal(received[0].floor, 7)
    const categories = await fetch(base + '/api/categories')
    assert.equal(categories.status, 200)
    assert.deepEqual(await categories.json(), { data: ['Botol minum'] })
    const invalid = await fetch(base + '/api/items?floor=7&floor=8')
    assert.equal(invalid.status, 400)
    assert.equal(typeof (await invalid.json()).error, 'string')
    assert.equal(received.length, 2)
    assert.equal((await fetch(base + '/api/items/not-an-id')).status, 404)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})
