import type { Express, RequestHandler } from 'express'
import { getCatalogPage, type CatalogStore } from './catalog.js'

// Register before /api/items/:id and the application's final 404/error middleware.
export function registerCatalogRoutes(app: Express, store: CatalogStore): void {
  const list: RequestHandler = async (req, res) => {
    res.json(await getCatalogPage(store, req.query))
  }
  app.get('/api/items', list)
  app.get('/api/items/search', list)
  app.get('/api/categories', async (_req, res) => {
    res.json({ data: await store.listCategories() })
  })
}
