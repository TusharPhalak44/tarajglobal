import express from 'express'
import { checkPermission } from '../../middleware/permission.middleware.js'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import db from '../../config/db.js'
import crypto from 'crypto'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const MEDIA_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/media')

const router = express.Router()

const ALLOWED_EXTENSIONS = new Set(['jpeg', 'jpg', 'png', 'webp', 'svg', 'gif', 'mp4', 'webm', 'mov', 'pdf'])
const MIME_MAP = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/x-gif': 'gif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'application/pdf': 'pdf'
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(MEDIA_UPLOAD_DIR)) {
      fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true })
    }
    cb(null, MEDIA_UPLOAD_DIR)
  },
  filename: (req, file, cb) => {
    // Use crypto + validated MIME/extension — never trust raw user-supplied filename
    const mime = (file.mimetype || '').toLowerCase()
    const origExt = path.extname(file.originalname || '').toLowerCase().replace('.', '')
    const normalizedOrigExt = origExt === 'jpeg' ? 'jpg' : origExt
    const ext = MIME_MAP[mime] || (ALLOWED_EXTENSIONS.has(normalizedOrigExt) ? normalizedOrigExt : 'bin')
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`)
  }
})

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB for GIFs/videos
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace('.', '')
    const mime = (file.mimetype || '').toLowerCase()
    const hasValidExt = ALLOWED_EXTENSIONS.has(ext)
    const hasValidMime =
      mime.startsWith('image/') ||
      mime.startsWith('video/') ||
      mime === 'application/pdf' ||
      (mime === 'application/octet-stream' && hasValidExt)

    if ((hasValidExt && hasValidMime) || Boolean(MIME_MAP[mime])) {
      return cb(null, true)
    }
    cb(new Error('Invalid file type. Allowed: JPG, PNG, WEBP, GIF, SVG, MP4, WEBM, MOV, PDF'))
  }
})

// @route   GET /api/admin/media
// @desc    Get all media
// @access  Private
router.get('/', checkPermission('media.view'), async (req, res) => {
  try {
    const { type, search, page = 1, limit = 20 } = req.query
    const offset = (page - 1) * limit
    
    let whereClause = 'WHERE 1=1'
    const params = []
    
    if (type) {
      whereClause += ' AND mime_type LIKE ?'
      params.push(`${type}%`)
    }
    
    if (search) {
      whereClause += ' AND (filename LIKE ? OR original_name LIKE ?)'
      params.push(`%${search}%`, `%${search}%`)
    }
    
    const [media] = await db.query(`
      SELECT m.*, u.name as uploaded_by_name
      FROM media m
      LEFT JOIN users u ON m.uploaded_by = u.id
      ${whereClause}
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), offset])
    
    const [countResult] = await db.execute(`
      SELECT COUNT(*) as total FROM media ${whereClause}
    `, params)
    
    res.json({
      success: true,
      data: {
        media,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult[0].total,
          totalPages: Math.ceil(countResult[0].total / limit)
        }
      }
    })
  } catch (error) {
    console.error('Get media error:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   POST /api/admin/media/upload
// @desc    Upload media
// @access  Private
router.post('/upload', checkPermission('media.upload'), (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? 'File size exceeds 50MB limit'
        : (err.message || 'File upload failed')
      return res.status(400).json({ success: false, message: msg })
    }
    next()
  })
}, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' })
    }
    
    const { filename, originalname, mimetype, size, path: filePath } = req.file
    const fileUrl = `/uploads/media/${filename}`
    
    // Check if status column exists
    const [columns] = await db.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'media' AND COLUMN_NAME = 'status'
    `)
    
    // Add status column if it doesn't exist
    if (columns.length === 0) {
      try {
        await db.execute(`ALTER TABLE media ADD COLUMN status ENUM('active', 'deleted') DEFAULT 'active'`)
        console.log('Added status column to media table')
      } catch (alterError) {
        console.log('Could not add status column:', alterError.message)
      }
    }
    
    const [result] = await db.execute(
      'INSERT INTO media (filename, original_name, mime_type, file_size, file_path, file_url, uploaded_by, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [filename, originalname, mimetype, size, filePath, fileUrl, req.user.id, 'active']
    )
    
    res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      data: { id: result.insertId, url: fileUrl }
    })
  } catch (error) {
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   PUT /api/admin/media/:id
// @desc    Update media metadata
// @access  Private
router.put('/:id', checkPermission('media.edit'), async (req, res) => {
  try {
    const { alt_text, caption, description } = req.body
    
    await db.execute(
      'UPDATE media SET alt_text = COALESCE(?, alt_text), caption = COALESCE(?, caption), description = COALESCE(?, description) WHERE id = ?',
      [alt_text, caption, description, req.params.id]
    )
    
    res.json({ success: true, message: 'Media updated successfully' })
  } catch (error) {
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

// @route   DELETE /api/admin/media/:id
// @desc    Delete media
// @access  Private
router.delete('/:id', checkPermission('media.delete'), async (req, res) => {
  try {
    const [media] = await db.execute('SELECT * FROM media WHERE id = ?', [req.params.id])
    
    if (media.length === 0) {
      return res.status(404).json({ success: false, message: 'Media not found' })
    }
    
    const file = media[0]
    
    if (fs.existsSync(file.file_path)) {
      fs.unlinkSync(file.file_path)
    }
    
    await db.execute('DELETE FROM media WHERE id = ?', [req.params.id])
    
    res.json({ success: true, message: 'Media deleted successfully' })
  } catch (error) {
    console.error('Delete media error:', error)
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
})

export default router
