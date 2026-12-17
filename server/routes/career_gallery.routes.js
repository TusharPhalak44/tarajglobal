import express from 'express'
import db from '../config/db.js'
import { authenticate, authorize } from '../middleware/auth.middleware.js'

const router = express.Router()

const formatPhoto = (p) => ({
  id: p.id,
  event_id: p.event_id,
  src: p.src,
  title: p.title || '',
  caption: p.caption || '',
  tag: p.tag || '',
  date: p.date || ''
})

const buildGalleryTree = (events, photos) => {
  const photosByEvent = new Map()
  for (const photo of photos) {
    if (!photosByEvent.has(photo.event_id)) {
      photosByEvent.set(photo.event_id, [])
    }
    photosByEvent.get(photo.event_id).push(formatPhoto(photo))
  }

  const childrenByParent = new Map()
  const eventIds = new Set(events.map((e) => e.id))

  for (const event of events) {
    const key = event.parent_id && eventIds.has(event.parent_id) ? event.parent_id : '__root__'
    if (!childrenByParent.has(key)) {
      childrenByParent.set(key, [])
    }
    childrenByParent.get(key).push(event)
  }

  const buildNode = (event, index, visited = new Set()) => {
    if (visited.has(event.id)) return null
    const nextVisited = new Set(visited)
    nextVisited.add(event.id)

    const directPhotos = photosByEvent.get(event.id) || []
    const rawChildren = childrenByParent.get(event.id) || []
    const subfolders = rawChildren
      .map((child, idx) => buildNode(child, idx, nextVisited))
      .filter(Boolean)

    const totalPhotoCount =
      directPhotos.length + subfolders.reduce((sum, sub) => sum + sub.photoCount, 0)
    const totalSubfolderCount =
      subfolders.length + subfolders.reduce((sum, sub) => sum + sub.totalSubfolderCount, 0)

    const firstSubCover = subfolders.find((s) => s.cover && s.cover !== '/pk2.jpeg')?.cover
    const resolvedCover =
      event.cover_image ||
      (directPhotos.length > 0 ? directPhotos[0].src : '') ||
      firstSubCover ||
      '/pk2.jpeg'

    const stats =
      subfolders.length > 0
        ? `${subfolders.length} ${subfolders.length === 1 ? 'Folder' : 'Folders'} · ${totalPhotoCount} ${totalPhotoCount === 1 ? 'Photo' : 'Photos'}`
        : `${totalPhotoCount} Captured Moments`

    return {
      id: event.id,
      parent_id: event.parent_id || null,
      num: event.num || String(index + 1).padStart(2, '0'),
      title: event.title,
      tag: event.tag || '',
      category: event.category || '',
      quarter: event.quarter || '',
      desc: event.description || '',
      description: event.description || '',
      color: event.color || '#00A6FF',
      cover_image: event.cover_image || '',
      cover: resolvedCover,
      src: resolvedCover,
      stats,
      photoCount: totalPhotoCount,
      directPhotoCount: directPhotos.length,
      subfolderCount: subfolders.length,
      totalSubfolderCount,
      photos: directPhotos,
      subfolders
    }
  }

  const roots = childrenByParent.get('__root__') || []
  return roots.map((event, idx) => buildNode(event, idx)).filter(Boolean)
}

const collectDescendantIds = (events, rootId) => {
  const ids = [rootId]
  const queue = [rootId]
  while (queue.length > 0) {
    const current = queue.shift()
    for (const ev of events) {
      if (ev.parent_id === current && !ids.includes(ev.id)) {
        ids.push(ev.id)
        queue.push(ev.id)
      }
    }
  }
  return ids
}

// @route   GET /api/career-gallery
// @desc    Get all career gallery folders/albums (nested tree) with photos
// @access  Public
router.get('/', async (req, res) => {
  try {
    const [events] = await db.execute(
      "SELECT * FROM career_events WHERE id != 'monthly-performers-8137' ORDER BY num ASC, created_at ASC"
    )
    const [photos] = await db.execute('SELECT * FROM career_event_photos ORDER BY created_at ASC')

    const albums = buildGalleryTree(events, photos)
    res.json({ success: true, data: albums })
  } catch (error) {
    console.error('Error fetching career gallery:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   POST /api/career-gallery
// @desc    Create a new career event folder or sub-folder
// @access  Private/Admin
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { title, tag, category, quarter, description, color, num, parent_id, cover_image } = req.body

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Folder title is required' })
    }

    let parentEvent = null
    const cleanParentId = parent_id ? String(parent_id).trim() : null
    if (cleanParentId) {
      const [parents] = await db.execute('SELECT * FROM career_events WHERE id = ?', [cleanParentId])
      if (parents.length === 0) {
        return res.status(404).json({ success: false, message: 'Parent folder not found' })
      }
      parentEvent = parents[0]
    }

    const baseSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'folder'
    const id = `${baseSlug}-${Date.now().toString().slice(-6)}`

    // Auto-generate num among siblings if not provided
    let eventNum = num
    if (!eventNum) {
      const [rows] = cleanParentId
        ? await db.execute('SELECT COUNT(*) as count FROM career_events WHERE parent_id = ?', [cleanParentId])
        : await db.execute('SELECT COUNT(*) as count FROM career_events WHERE parent_id IS NULL')
      eventNum = String(rows[0].count + 1).padStart(2, '0')
    }

    const resolvedTag = tag !== undefined && tag !== '' ? tag : (parentEvent?.tag || 'Life at Taraj')
    const resolvedCategory = category !== undefined && category !== '' ? category : (parentEvent?.category || 'Office Life')
    const resolvedColor = color || parentEvent?.color || '#00A6FF'
    const resolvedCover = cover_image ? String(cover_image).trim() : null

    await db.execute(
      `INSERT INTO career_events (id, parent_id, num, title, tag, category, quarter, description, color, cover_image) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        cleanParentId,
        eventNum,
        title.trim(),
        resolvedTag,
        resolvedCategory,
        quarter || '',
        description || '',
        resolvedColor,
        resolvedCover
      ]
    )

    if (!cleanParentId) {
      await db.execute(
        `INSERT INTO career_gallery (id, num, title, tag, image, count, description)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE num = VALUES(num), title = VALUES(title), tag = VALUES(tag), image = VALUES(image), description = VALUES(description)`,
        [id, eventNum, title.trim(), resolvedTag, resolvedCover || '/pk2.jpeg', '0 Captured Moments', description || '']
      ).catch(() => {})
    }

    res.status(201).json({
      success: true,
      message: cleanParentId ? 'Sub-folder created successfully' : 'Album folder created successfully',
      data: {
        id,
        parent_id: cleanParentId,
        num: eventNum,
        title: title.trim(),
        tag: resolvedTag,
        category: resolvedCategory,
        quarter: quarter || '',
        description: description || '',
        color: resolvedColor,
        cover_image: resolvedCover || ''
      }
    })
  } catch (error) {
    console.error('Error creating career event:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   PUT /api/career-gallery/:id
// @desc    Update a career event folder or sub-folder (including cover_image)
// @access  Private/Admin
router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params
    const { title, tag, category, quarter, description, color, cover_image } = req.body

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Folder title is required' })
    }

    const [existing] = await db.execute('SELECT * FROM career_events WHERE id = ?', [id])
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Folder not found' })
    }

    const nextCover =
      cover_image !== undefined
        ? (cover_image ? String(cover_image).trim() : null)
        : existing[0].cover_image

    await db.execute(
      `UPDATE career_events SET title = ?, tag = ?, category = ?, quarter = ?, description = ?, color = ?, cover_image = ? WHERE id = ?`,
      [
        title.trim(),
        tag || '',
        category || '',
        quarter || '',
        description || '',
        color || '#00A6FF',
        nextCover,
        id
      ]
    )

    if (!existing[0].parent_id) {
      await db.execute(
        `UPDATE career_gallery SET title = ?, tag = ?, description = ?, image = COALESCE(?, image) WHERE id = ?`,
        [title.trim(), tag || '', description || '', nextCover, id]
      ).catch(() => {})
    }

    res.json({
      success: true,
      message: 'Folder updated successfully',
      data: { id, cover_image: nextCover || '' }
    })
  } catch (error) {
    console.error('Error updating career event:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   PATCH /api/career-gallery/:id/cover
// @desc    Set or clear cover photo for a folder/sub-folder
// @access  Private/Admin
router.patch('/:id/cover', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params
    const { cover_image } = req.body

    const cleanCover = cover_image ? String(cover_image).trim() : null
    const [result] = await db.execute(
      'UPDATE career_events SET cover_image = ? WHERE id = ?',
      [cleanCover, id]
    )

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Folder not found' })
    }

    await db.execute(
      'UPDATE career_gallery SET image = COALESCE(?, image) WHERE id = ?',
      [cleanCover, id]
    ).catch(() => {})

    res.json({
      success: true,
      message: cleanCover ? 'Cover photo updated' : 'Cover photo cleared',
      data: { id, cover_image: cleanCover || '' }
    })
  } catch (error) {
    console.error('Error updating folder cover:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   POST /api/career-gallery/:id/photos
// @desc    Add photos to a career folder or sub-folder
// @access  Private/Admin
router.post('/:id/photos', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params
    const { photos } = req.body // array of { src, title, caption, tag, date }

    if (!photos || !Array.isArray(photos) || photos.length === 0) {
      return res.status(400).json({ success: false, message: 'Photos array is required' })
    }

    const [events] = await db.execute('SELECT * FROM career_events WHERE id = ?', [id])
    if (events.length === 0) {
      return res.status(404).json({ success: false, message: 'Folder not found' })
    }

    const insertPromises = photos.map((photo, idx) => {
      const photoId = `photo-${Date.now()}-${idx}-${Math.round(Math.random() * 10000)}`
      return db.execute(
        `INSERT INTO career_event_photos (id, event_id, src, title, caption, tag, date) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [photoId, id, photo.src, photo.title || '', photo.caption || '', photo.tag || '', photo.date || '']
      )
    })

    await Promise.all(insertPromises)

    res.status(201).json({
      success: true,
      message: `${photos.length} photos added successfully`
    })
  } catch (error) {
    console.error('Error adding photos:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   DELETE /api/career-gallery/:id
// @desc    Delete a career folder, all nested sub-folders, and their photos
// @access  Private/Admin
router.delete('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params

    const [allEvents] = await db.execute('SELECT id, parent_id FROM career_events')
    if (!allEvents.some((e) => e.id === id)) {
      return res.status(404).json({ success: false, message: 'Folder not found' })
    }

    const idsToDelete = collectDescendantIds(allEvents, id)
    const placeholders = idsToDelete.map(() => '?').join(', ')

    await db.execute(`DELETE FROM career_event_photos WHERE event_id IN (${placeholders})`, idsToDelete)
    await db.execute(`DELETE FROM career_events WHERE id IN (${placeholders})`, idsToDelete)
    await db.execute(`DELETE FROM career_gallery WHERE id IN (${placeholders})`, idsToDelete).catch(() => {})

    res.json({ success: true, message: 'Folder deleted successfully' })
  } catch (error) {
    console.error('Error deleting folder:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   PUT /api/career-gallery/photos/:id
// @desc    Update a single photo
// @access  Private/Admin
router.put('/photos/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params
    const { title, caption, tag } = req.body

    const [result] = await db.execute(
      'UPDATE career_event_photos SET title = ?, caption = ?, tag = ? WHERE id = ?',
      [title || '', caption || '', tag || '', id]
    )

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Photo not found' })
    }

    res.json({ success: true, message: 'Photo updated successfully' })
  } catch (error) {
    console.error('Error updating photo:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   DELETE /api/career-gallery/photos/:id
// @desc    Delete a single photo
// @access  Private/Admin
router.delete('/photos/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { id } = req.params

    const [result] = await db.execute('DELETE FROM career_event_photos WHERE id = ?', [id])

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Photo not found' })
    }

    res.json({ success: true, message: 'Photo deleted successfully' })
  } catch (error) {
    console.error('Error deleting photo:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
