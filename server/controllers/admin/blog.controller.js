import db from '../../config/db.js'
import slugify from 'slugify'
import { analyzeSEO } from '../../helpers/seoAnalyzer.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { formatAuthorName } from '../../utils/authorFormatter.js'
import { invalidateBlogCache } from '../../services/blogSeoRenderer.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const MEDIA_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/media')

// Helper function to calculate reading time
export const calculateReadingTime = (content) => {
  if (!content) return 1
  const wordsPerMinute = 200
  const wordCount = content.trim().split(/\s+/).length
  return Math.max(1, Math.ceil(wordCount / wordsPerMinute))
}

// Helper to save base64 data image to disk in uploads/media and return relative URL
export const saveImageIfBase64 = (imageData) => {
  if (!imageData || typeof imageData !== 'string') return imageData
  if (!imageData.startsWith('data:image/')) return imageData

  try {
    if (!fs.existsSync(MEDIA_UPLOAD_DIR)) {
      fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true })
    }

    const matches = imageData.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/)
    if (!matches || matches.length !== 3) return imageData

    const mimeType = matches[1]
    const base64Data = matches[2]
    const ext = mimeType.split('/')[1] || 'png'
    const cleanExt = ext === 'jpeg' ? 'jpg' : ext.split('+')[0]
    const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}.${cleanExt}`
    const filePath = path.join(MEDIA_UPLOAD_DIR, filename)

    fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'))
    return `/uploads/media/${filename}`
  } catch (err) {
    console.error('Failed to save base64 image:', err)
    return imageData
  }
}

// Helper function to generate slug
const generateSlug = (title, existingSlugs = []) => {
  let slug = slugify(title, { lower: true, strict: true })
  let counter = 1
  let finalSlug = slug
  
  while (existingSlugs.includes(finalSlug)) {
    finalSlug = `${slug}-${counter}`
    counter++
  }
  
  return finalSlug
}

// Helper function to create blog revision
const createRevision = async (blogId, blogData, userId, notes = null) => {
  // Get current version number
  const [versionResult] = await db.execute(
    'SELECT COALESCE(MAX(version), 0) as max_version FROM blog_revisions WHERE blog_id = ?',
    [blogId]
  )
  
  const version = versionResult[0].max_version + 1
  
  await db.execute(`
    INSERT INTO blog_revisions 
    (blog_id, version, title, content, excerpt, featured_image, seo_title, seo_description, seo_keywords, canonical_url, created_by, change_notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    blogId,
    version,
    blogData.title,
    blogData.content,
    blogData.excerpt,
    blogData.featured_image,
    blogData.seo_title,
    blogData.seo_description,
    blogData.seo_keywords,
    blogData.canonical_url,
    userId,
    notes
  ])
}

// Helper function to publish any scheduled blogs whose scheduled_at has arrived
export const publishScheduledBlogs = async () => {
  try {
    const [result] = await db.execute(`
      UPDATE blogs 
      SET status = 'published', 
          published_at = COALESCE(scheduled_at, published_at, NOW()),
          updated_at = NOW()
      WHERE status = 'scheduled' 
        AND scheduled_at IS NOT NULL 
        AND scheduled_at <= NOW()
    `)
    if (result.affectedRows > 0) {
      console.log(`⏰ [Scheduler] Published ${result.affectedRows} scheduled blog post(s) whose scheduled time arrived.`)
      invalidateBlogCache()
    }
    return result.affectedRows
  } catch (err) {
    console.error('❌ [Scheduler] Error publishing scheduled blogs:', err.message)
    return 0
  }
}

// @desc    Get all blogs with filtering and pagination
// @route   GET /api/admin/blogs
export const getAllBlogs = async (req, res) => {
  try {
    // Auto-publish any scheduled blogs whose scheduled_at has arrived
    await publishScheduledBlogs()

    const { page = 1, limit = 10, status, category, author, search } = req.query
    const offset = (page - 1) * limit

    let whereClause = 'WHERE 1=1'
    const params = []

    if (status && status !== '') {
      whereClause += ' AND b.status = ?'
      params.push(status)
    }

    if (category && category !== '') {
      whereClause += ' AND b.category_id = ?'
      params.push(category)
    }

    if (author && author !== '') {
      whereClause += ' AND b.author_id = ?'
      params.push(author)
    }

    if (search && search !== '') {
      whereClause += ' AND (b.title LIKE ? OR b.content LIKE ? OR b.excerpt LIKE ?)'
      const searchPattern = `%${search}%`
      params.push(searchPattern, searchPattern, searchPattern)
    }

    // RBAC: Standard users can only see their own blogs; Admins see all blogs
    if (req.user && req.user.role === 'user') {
      whereClause += ' AND b.created_by = ?'
      params.push(req.user.id)
    }

    const [blogs] = await db.execute(`
      SELECT 
        b.*,
        c.name as category_name,
        CASE
          WHEN u.name IS NOT NULL AND u.name != '' AND u.name NOT LIKE '%@%' THEN u.name
          WHEN a.name IS NOT NULL AND a.name != '' AND a.name NOT LIKE '%@%' THEN a.name
          WHEN b.author IS NOT NULL AND b.author != '' AND b.author NOT LIKE '%@%' THEN b.author
          ELSE COALESCE(u.name, a.name, b.author)
        END as author_name
      FROM blogs b
      LEFT JOIN categories c ON b.category_id = c.id
      LEFT JOIN authors a ON b.author_id = a.id
      LEFT JOIN users u ON u.id = IFNULL(b.created_by, a.user_id)
      ${whereClause}
      ORDER BY b.updated_at DESC, b.created_at DESC 
      LIMIT ${parseInt(limit) || 10} OFFSET ${parseInt(offset) || 0}
    `, params)
    
    const [countResult] = await db.execute(`SELECT COUNT(*) as total FROM blogs b ${whereClause}`, params)
    
    res.json({
      success: true,
      data: {
        blogs: blogs.map(blog => {
          let score = blog.seo_score
          if (!score || score <= 0) {
            const calculated = analyzeSEO(blog)
            score = calculated.score
          }
          return {
            ...blog,
            author_name: formatAuthorName(blog.author_name || blog.author),
            tags: [],
            status: blog.status || 'draft',
            featured_image: blog.featured_image || blog.image,
            image: blog.image || blog.featured_image,
            seo_score: score
          }
        }),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: countResult[0].total,
          totalPages: Math.ceil(countResult[0].total / limit)
        }
      }
    })
  } catch (error) {
    console.error('Get all blogs error:', error)
    res.json({
      success: true,
      data: {
        blogs: [],
        pagination: {
          page: 1,
          limit: 10,
          total: 0,
          totalPages: 0
        }
      }
    })
  }
}

// @desc    Get single blog by ID
// @route   GET /api/admin/blogs/:id
export const getBlogById = async (req, res) => {
  try {
    await publishScheduledBlogs()
    const { id } = req.params

    const [blogs] = await db.execute(`
      SELECT 
        b.*,
        c.name as category_name,
        CASE
          WHEN u.name IS NOT NULL AND u.name != '' AND u.name NOT LIKE '%@%' THEN u.name
          WHEN a.name IS NOT NULL AND a.name != '' AND a.name NOT LIKE '%@%' THEN a.name
          WHEN b.author IS NOT NULL AND b.author != '' AND b.author NOT LIKE '%@%' THEN b.author
          ELSE COALESCE(u.name, a.name, b.author)
        END as author_name,
        COALESCE(u.avatar, a.profile_photo) as author_photo,
        COALESCE(a.designation, u.department) as author_designation,
        COALESCE(u.bio, a.bio) as author_bio,
        COALESCE(u.linkedin_url, a.linkedin_url) as author_linkedin,
        COALESCE(u.linkedin_url, a.linkedin_url) as author_linkedin_url,
        COALESCE(u.twitter_url, a.twitter_url) as author_twitter,
        COALESCE(u.twitter_url, a.twitter_url) as author_twitter_url
      FROM blogs b
      LEFT JOIN categories c ON b.category_id = c.id
      LEFT JOIN authors a ON b.author_id = a.id
      LEFT JOIN users u ON u.id = IFNULL(b.created_by, a.user_id)
      WHERE b.id = ?
    `, [id])

    if (blogs.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Blog not found' 
      })
    }

    const blog = blogs[0];

    // RBAC: Standard user can only view their own blogs
    if (req.user && req.user.role === 'user' && blog.created_by && blog.created_by !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only access your own blogs.'
      })
    }
    blog.author_name = formatAuthorName(blog.author_name || blog.author)
    blog.featured_image = blog.featured_image || blog.image
    blog.image = blog.image || blog.featured_image
    try { blog.tags = blog.tags ? (typeof blog.tags === 'string' ? JSON.parse(blog.tags) : blog.tags) : [] } catch(e) { blog.tags = [] }
    blog.tag_ids = blog.tag_ids ? blog.tag_ids.split(',').map(Number) : []

    res.json({
      success: true,
      data: blog
    })
  } catch (error) {
    console.error('Get blog error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Create new blog
// @route   POST /api/admin/blogs
export const createBlog = async (req, res) => {
  try {
    const {
      title,
      slug: customSlug,
      content,
      excerpt,
      category_id,
      author_id,
      tags,
      status = 'draft',
      featured = false,
      featured_image,
      seo_title,
      seo_description,
      seo_keywords,
      canonical_url,
      og_title,
      og_description,
      og_image,
      twitter_title,
      twitter_description,
      twitter_image,
      robots,
      seo_score,
      seo_analysis,
      scheduled_at,
      published_at,
      publish_date,
      created_at
    } = req.body
    // Check which columns exist in the blogs table
    const [columns] = await db.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'blogs'
    `)
    const columnNames = columns.map(c => c.COLUMN_NAME)

    // Generate slug if slug column exists
    let slug = null
    if (columnNames.includes('slug')) {
      const [existingBlogs] = await db.execute('SELECT slug FROM blogs WHERE slug IS NOT NULL')
      const existingSlugs = existingBlogs.map(b => b.slug).filter(Boolean)
      if (customSlug) {
        const cleanedSlug = slugify(customSlug, { lower: true, strict: true })
        if (existingSlugs.includes(cleanedSlug)) {
          return res.status(409).json({ success: false, message: 'This slug already exists. Please choose another unique slug.' })
        }
        slug = cleanedSlug
      } else {
        slug = generateSlug(title, existingSlugs)
      }
    }

    // Calculate reading time if column exists
    let reading_time = null
    if (columnNames.includes('reading_time')) {
      reading_time = calculateReadingTime(content)
    }

    // Build dynamic INSERT query based on available columns
    const insertColumns = ['title', 'content', 'excerpt']
    const insertValues = [title, content, excerpt || null]
    const valuePlaceholders = ['?', '?', '?']

    // Determine back date / publish date
    let effectivePublishDate = published_at || publish_date || null
    if (status === 'scheduled' && scheduled_at && !effectivePublishDate) {
      effectivePublishDate = scheduled_at
    }

    // Add timestamp columns (support backdating created_at and published_at)
    if (columnNames.includes('created_at')) {
      insertColumns.push('created_at')
      if (status === 'published' && effectivePublishDate) {
        insertValues.push(effectivePublishDate)
        valuePlaceholders.push('?')
      } else if (created_at) {
        insertValues.push(created_at)
        valuePlaceholders.push('?')
      } else {
        valuePlaceholders.push('NOW()')
      }
    }
    if (columnNames.includes('updated_at')) {
      insertColumns.push('updated_at')
      valuePlaceholders.push('NOW()')
    }
    if (columnNames.includes('published_at')) {
      if (status === 'published' || status === 'scheduled' || effectivePublishDate) {
        insertColumns.push('published_at')
        if (effectivePublishDate) {
          insertValues.push(effectivePublishDate)
          valuePlaceholders.push('?')
        } else {
          valuePlaceholders.push('NOW()')
        }
      }
    }

    if (columnNames.includes('slug') && slug) {
      insertColumns.push('slug')
      insertValues.push(slug)
      valuePlaceholders.push('?')
    }

    const rawImage = featured_image || req.body.image
    const processedImage = saveImageIfBase64(rawImage)

    if (columnNames.includes('image') && processedImage) {
      insertColumns.push('image')
      insertValues.push(processedImage)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('featured_image') && processedImage) {
      insertColumns.push('featured_image')
      insertValues.push(processedImage)
      valuePlaceholders.push('?')
    }

    // Determine effective author:
    // If standard user: author MUST automatically be that user only!
    // If admin: can pick an author, or default to admin themselves if none selected.
    let effectiveAuthorId = author_id || null
    let effectiveAuthorName = null

    const resolveAuthorForUser = async (userId, userEmail, userName) => {
      try {
        const [existing] = await db.execute('SELECT id, name FROM authors WHERE user_id = ? OR email = ?', [userId, userEmail || ''])
        const [uRows] = await db.execute('SELECT * FROM users WHERE id = ?', [userId])
        const u = uRows[0] || {}
        const rawName = userName || u.name || userEmail || 'User'
        const cleanName = formatAuthorName(rawName)

        if (existing.length > 0) {
          if (existing[0].name && (existing[0].name.includes('@') || existing[0].name !== cleanName)) {
            await db.execute('UPDATE authors SET name = ? WHERE id = ?', [cleanName, existing[0].id])
            existing[0].name = cleanName
          }
          return existing[0]
        }
        let aSlug = slugify(cleanName, { lower: true, strict: true }) || 'author'
        const [slugCheck] = await db.execute('SELECT id FROM authors WHERE slug = ?', [aSlug])
        if (slugCheck.length > 0) {
          aSlug = `${aSlug}-${Date.now().toString().slice(-4)}`
        }
        const [ins] = await db.execute(
          'INSERT INTO authors (user_id, name, email, slug, profile_photo, bio, linkedin_url, twitter_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [userId, cleanName, userEmail || null, aSlug, u.avatar || null, u.bio || null, u.linkedin_url || null, u.twitter_url || null, 'active']
        )
        return { id: ins.insertId, name: cleanName }
      } catch (e) {
        console.error('Error resolving author for user:', e)
        return { id: null, name: formatAuthorName(userName || 'Author') }
      }
    }

    if (req.user?.role === 'user') {
      const userAuthor = await resolveAuthorForUser(req.user.id, req.user.email, req.user.name)
      effectiveAuthorId = userAuthor.id
      effectiveAuthorName = userAuthor.name
    } else {
      if (effectiveAuthorId) {
        const [aRows] = await db.execute('SELECT name FROM authors WHERE id = ?', [effectiveAuthorId])
        if (aRows.length > 0) effectiveAuthorName = formatAuthorName(aRows[0].name)
      } else if (req.user) {
        const adminAuthor = await resolveAuthorForUser(req.user.id, req.user.email, req.user.name)
        effectiveAuthorId = adminAuthor.id
        effectiveAuthorName = formatAuthorName(adminAuthor.name)
      }
    }
    if (effectiveAuthorName) {
      effectiveAuthorName = formatAuthorName(effectiveAuthorName)
    }

    if (columnNames.includes('author_id') && effectiveAuthorId) {
      insertColumns.push('author_id')
      insertValues.push(effectiveAuthorId)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('author') && effectiveAuthorName) {
      insertColumns.push('author')
      insertValues.push(effectiveAuthorName)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('category_id') && category_id) {
      insertColumns.push('category_id')
      insertValues.push(category_id)
      valuePlaceholders.push('?')
    } else if (columnNames.includes('category') && category_id) {
      insertColumns.push('category')
      insertValues.push(category_id)
      valuePlaceholders.push('?')
    }

    // Ensure status column is present
    if (!columnNames.includes('status')) {
      try {
        await db.execute("ALTER TABLE blogs ADD COLUMN status ENUM('draft', 'published', 'archived', 'scheduled') DEFAULT 'draft'")
        columnNames.push('status')
      } catch (alterError) {}
    }

    if (columnNames.includes('status')) {
      insertColumns.push('status')
      insertValues.push(status || 'draft')
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('featured') && featured !== undefined) {
      insertColumns.push('featured')
      insertValues.push(featured ? 1 : 0)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('seo_title') && seo_title) {
      insertColumns.push('seo_title')
      insertValues.push(seo_title)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('seo_description') && seo_description) {
      insertColumns.push('seo_description')
      insertValues.push(seo_description)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('seo_keywords') && seo_keywords) {
      insertColumns.push('seo_keywords')
      insertValues.push(seo_keywords)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('canonical_url') && canonical_url) {
      insertColumns.push('canonical_url')
      insertValues.push(canonical_url)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('og_title') && og_title) {
      insertColumns.push('og_title')
      insertValues.push(og_title)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('og_description') && og_description) {
      insertColumns.push('og_description')
      insertValues.push(og_description)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('og_image') && og_image) {
      insertColumns.push('og_image')
      insertValues.push(og_image)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('twitter_title') && twitter_title) {
      insertColumns.push('twitter_title')
      insertValues.push(twitter_title)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('twitter_description') && twitter_description) {
      insertColumns.push('twitter_description')
      insertValues.push(twitter_description)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('twitter_image') && twitter_image) {
      insertColumns.push('twitter_image')
      insertValues.push(twitter_image)
      valuePlaceholders.push('?')
    }
    if (columnNames.includes('robots') && robots) {
      insertColumns.push('robots')
      insertValues.push(robots)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('reading_time')) {
      insertColumns.push('reading_time')
      insertValues.push(calculateReadingTime(content))
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('scheduled_at') && scheduled_at) {
      insertColumns.push('scheduled_at')
      insertValues.push(scheduled_at)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('tags') && tags) {
      insertColumns.push('tags')
      insertValues.push(JSON.stringify(tags))
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('views')) {
      insertColumns.push('views')
      insertValues.push(0)
      valuePlaceholders.push('?')
    }

    // Add SEO score columns if they exist
    if (columnNames.includes('seo_score') && seo_score !== undefined) {
      insertColumns.push('seo_score')
      insertValues.push(seo_score)
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('seo_analysis') && seo_analysis) {
      insertColumns.push('seo_analysis')
      insertValues.push(JSON.stringify(seo_analysis))
      valuePlaceholders.push('?')
    }

    if (columnNames.includes('created_by') && req.user?.id) {
      insertColumns.push('created_by')
      insertValues.push(req.user.id)
      valuePlaceholders.push('?')
    }

    // Insert blog
    const query = `INSERT INTO blogs (${insertColumns.join(', ')}) VALUES (${valuePlaceholders.join(', ')})`
    const [result] = await db.execute(query, insertValues)
    const blogId = result.insertId

    // Sync to seo_metadata table for both blogId and slug
    try {
      const cleanVal = (v) => (v === undefined || v === '' ? null : v)
      const seoParams = [
        cleanVal(seo_title),
        cleanVal(seo_description),
        cleanVal(seo_keywords),
        cleanVal(canonical_url),
        cleanVal(og_title),
        cleanVal(og_description),
        cleanVal(og_image),
        cleanVal(twitter_title),
        cleanVal(twitter_description),
        cleanVal(twitter_image),
        cleanVal(robots)
      ]

      await db.execute(`
        INSERT INTO seo_metadata 
        (entity_type, entity_id, meta_title, meta_description, meta_keywords, canonical_url, og_title, og_description, og_image, twitter_title, twitter_description, twitter_image, robots)
        VALUES ('blog', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          meta_title = VALUES(meta_title),
          meta_description = VALUES(meta_description),
          meta_keywords = VALUES(meta_keywords),
          canonical_url = VALUES(canonical_url),
          og_title = VALUES(og_title),
          og_description = VALUES(og_description),
          og_image = VALUES(og_image),
          twitter_title = VALUES(twitter_title),
          twitter_description = VALUES(twitter_description),
          twitter_image = VALUES(twitter_image),
          robots = VALUES(robots),
          updated_at = NOW()
      `, [String(blogId), ...seoParams])

      if (slug) {
        await db.execute(`
          INSERT INTO seo_metadata 
          (entity_type, entity_id, meta_title, meta_description, meta_keywords, canonical_url, og_title, og_description, og_image, twitter_title, twitter_description, twitter_image, robots)
          VALUES ('blog', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            meta_title = VALUES(meta_title),
            meta_description = VALUES(meta_description),
            meta_keywords = VALUES(meta_keywords),
            canonical_url = VALUES(canonical_url),
            og_title = VALUES(og_title),
            og_description = VALUES(og_description),
            og_image = VALUES(og_image),
            twitter_title = VALUES(twitter_title),
            twitter_description = VALUES(twitter_description),
            twitter_image = VALUES(twitter_image),
            robots = VALUES(robots),
            updated_at = NOW()
        `, [slug, ...seoParams])
      }
    } catch (metaErr) {
      console.warn('⚠️ [createBlog] Notice: seo_metadata sync:', metaErr.message)
    }

    // Invalidate SEO cache immediately
    invalidateBlogCache(slug)
    invalidateBlogCache(blogId)

    res.status(201).json({
      success: true,
      message: 'Blog created successfully',
      data: { id: blogId, slug }
    })
  } catch (error) {
    console.error('Create blog error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Update blog
// @route   PUT /api/admin/blogs/:id
export const updateBlog = async (req, res) => {
  try {
    const { id } = req.params
    const {
      title,
      slug: customSlug,
      content,
      excerpt,
      category_id,
      author_id,
      tags,
      status,
      featured,
      seo_title,
      seo_description,
      seo_keywords,
      canonical_url,
      og_title,
      og_description,
      og_image,
      twitter_title,
      twitter_description,
      twitter_image,
      robots,
      seo_score,
      seo_analysis,
      scheduled_at,
      published_at,
      publish_date,
      created_at
    } = req.body

    // Get current blog with all existing attributes
    const [currentBlogs] = await db.execute('SELECT * FROM blogs WHERE id = ?', [id])
    if (currentBlogs.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Blog not found' 
      })
    }

    const currentBlog = currentBlogs[0]

    // RBAC: Standard user can ONLY edit their own blogs!
    if (req.user && req.user.role === 'user') {
      if (!currentBlog.created_by || currentBlog.created_by !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only edit your own blogs.'
        })
      }
    }

    // Handle slug generation/update
    let slug = currentBlog.slug
    const [existingBlogs] = await db.execute('SELECT slug FROM blogs WHERE id != ? AND slug IS NOT NULL', [id])
    const existingSlugs = existingBlogs.map(b => b.slug).filter(Boolean)

    if (customSlug) {
      const cleanedSlug = slugify(customSlug, { lower: true, strict: true })
      if (cleanedSlug !== currentBlog.slug) {
        if (existingSlugs.includes(cleanedSlug)) {
          return res.status(409).json({ success: false, message: 'This slug already exists. Please choose another unique slug.' })
        }
        slug = cleanedSlug
      }
    } else if (title && title !== currentBlog.title && !currentBlog.slug) {
      slug = generateSlug(title, existingSlugs)
    }

    // Build update query dynamically
    const updates = []
    const values = []

    if (title !== undefined) { updates.push('title = ?'); values.push(title) }
    if (slug !== currentBlog.slug) { updates.push('slug = ?'); values.push(slug) }
    if (content !== undefined) { updates.push('content = ?'); values.push(content) }
    if (excerpt !== undefined) { updates.push('excerpt = ?'); values.push(excerpt) }
    if (category_id !== undefined) { updates.push('category_id = ?'); values.push(category_id || null) }
    // Only admins can change author_id on update
    if (author_id !== undefined && req.user?.role !== 'user') { 
      updates.push('author_id = ?')
      values.push(author_id || null)
      if (author_id) {
        const [aRows] = await db.execute('SELECT name FROM authors WHERE id = ?', [author_id])
        if (aRows.length > 0) {
          updates.push('author = ?')
          values.push(formatAuthorName(aRows[0].name))
        }
      }
    } else if (req.body.author !== undefined) {
      updates.push('author = ?')
      values.push(formatAuthorName(req.body.author))
    }
    if (req.user?.id) {
      updates.push('updated_by = ?')
      values.push(req.user.id)
    }
    
    // Always include status if provided in request
    if (status !== undefined) { 
      updates.push('status = ?')
      values.push(status)
    }

    if (scheduled_at !== undefined && 'scheduled_at' in currentBlog) {
      updates.push('scheduled_at = ?')
      values.push(scheduled_at || null)
    }

    // Support updating back dates and scheduling dates
    let effectivePublishDate = published_at !== undefined ? published_at : publish_date
    if (status === 'scheduled' && scheduled_at && !effectivePublishDate) {
      effectivePublishDate = scheduled_at
    }

    if (effectivePublishDate !== undefined) {
      if ('published_at' in currentBlog) {
        updates.push('published_at = ?')
        values.push(effectivePublishDate || null)
      }
      if (status === 'published' && effectivePublishDate && 'created_at' in currentBlog && created_at !== undefined) {
        updates.push('created_at = ?')
        values.push(effectivePublishDate)
      }
    } else if (status === 'published' && !currentBlog.published_at && 'published_at' in currentBlog) {
      updates.push('published_at = NOW()')
    }

    if (created_at !== undefined && status === 'published' && effectivePublishDate === undefined && 'created_at' in currentBlog) {
      updates.push('created_at = ?')
      values.push(created_at)
    }
    
    const rawImage = req.body.featured_image !== undefined ? req.body.featured_image : req.body.image
    const featImage = saveImageIfBase64(rawImage)
    if (featImage !== undefined) { 
      updates.push('image = ?')
      values.push(featImage || null) 
      updates.push('featured_image = ?')
      values.push(featImage || null) 
    }

    if (featured !== undefined) {
      updates.push('featured = ?')
      values.push(featured ? 1 : 0)
    }

    if (seo_title !== undefined) {
      updates.push('seo_title = ?')
      values.push(seo_title || null)
    }

    if (seo_description !== undefined) {
      updates.push('seo_description = ?')
      values.push(seo_description || null)
    }

    if (seo_keywords !== undefined) {
      updates.push('seo_keywords = ?')
      values.push(seo_keywords || null)
    }

    if (tags !== undefined && currentBlog.tags !== undefined) {
      updates.push('tags = ?')
      values.push(JSON.stringify(tags))
    }

    if (canonical_url !== undefined) {
      updates.push('canonical_url = ?')
      values.push(canonical_url || null)
    }

    if (og_title !== undefined) {
      updates.push('og_title = ?')
      values.push(og_title || null)
    }
    if (og_description !== undefined) {
      updates.push('og_description = ?')
      values.push(og_description || null)
    }
    if (og_image !== undefined) {
      updates.push('og_image = ?')
      values.push(og_image || null)
    }
    if (twitter_title !== undefined) {
      updates.push('twitter_title = ?')
      values.push(twitter_title || null)
    }
    if (twitter_description !== undefined) {
      updates.push('twitter_description = ?')
      values.push(twitter_description || null)
    }
    if (twitter_image !== undefined) {
      updates.push('twitter_image = ?')
      values.push(twitter_image || null)
    }
    if (robots !== undefined) {
      updates.push('robots = ?')
      values.push(robots || null)
    }

    if (content !== undefined) {
      updates.push('reading_time = ?')
      values.push(calculateReadingTime(content))
    }

    // Determine SEO score and analysis
    let finalSeoScore = seo_score
    let finalSeoAnalysis = seo_analysis

    if (finalSeoScore === undefined || finalSeoScore === null || Number(finalSeoScore) <= 0) {
      const blogForSeo = {
        title: title !== undefined ? title : currentBlog.title,
        slug: slug,
        content: content !== undefined ? content : currentBlog.content,
        excerpt: excerpt !== undefined ? excerpt : currentBlog.excerpt,
        featured_image: featImage !== undefined ? featImage : currentBlog.image
      }
      const calculated = analyzeSEO(blogForSeo)
      finalSeoScore = calculated.score
      finalSeoAnalysis = calculated
    }

    updates.push('seo_score = ?')
    values.push(finalSeoScore)

    if (finalSeoAnalysis !== undefined && finalSeoAnalysis !== null) {
      updates.push('seo_analysis = ?')
      values.push(typeof finalSeoAnalysis === 'string' ? finalSeoAnalysis : JSON.stringify(finalSeoAnalysis))
    }

    updates.push('updated_at = NOW()')
    values.push(id)

    await db.execute(
      `UPDATE blogs SET ${updates.join(', ')} WHERE id = ?`,
      values
    )

    // Create revision if content changed (optional - table may not exist)
    if (content || title || excerpt) {
      try {
        await createRevision(id, {
          title: title || currentBlog.title,
          content: content || currentBlog.content,
          excerpt: excerpt || currentBlog.excerpt,
          featured_image: featImage || currentBlog.image,
          seo_title: seo_title || currentBlog.seo_title,
          seo_description: seo_description || currentBlog.seo_description,
          seo_keywords: seo_keywords || currentBlog.seo_keywords,
          canonical_url: canonical_url || currentBlog.canonical_url
        }, req.user?.id || 1, 'Content updated')
      } catch (revisionError) {
      }
    }

    // Update tags if provided
    if (tags !== undefined) {
      try {
        await db.execute('DELETE FROM blog_tags WHERE blog_id = ?', [id])
        for (const tagId of tags) {
          await db.execute('INSERT INTO blog_tags (blog_id, tag_id) VALUES (?, ?)', [id, tagId])
        }
        await db.execute('UPDATE tags SET post_count = (SELECT COUNT(*) FROM blog_tags WHERE tag_id = tags.id)')
      } catch (tagErr) {
      }
    }

    // Safely update category post count if changed
    try {
      if (category_id !== undefined && category_id !== currentBlog.category_id) {
        if (currentBlog.category_id) {
          await db.execute('UPDATE categories SET post_count = GREATEST(0, post_count - 1) WHERE id = ?', [currentBlog.category_id])
        }
        if (category_id) {
          await db.execute('UPDATE categories SET post_count = post_count + 1 WHERE id = ?', [category_id])
        }
      }
    } catch (catErr) {
    }

    // Sync to seo_metadata table
    try {
      const cleanVal = (v, fallback) => (v !== undefined ? (v === '' ? null : v) : fallback || null)
      const seoParams = [
        cleanVal(seo_title, currentBlog.seo_title),
        cleanVal(seo_description, currentBlog.seo_description),
        cleanVal(seo_keywords, currentBlog.seo_keywords),
        cleanVal(canonical_url, currentBlog.canonical_url),
        cleanVal(og_title, currentBlog.og_title),
        cleanVal(og_description, currentBlog.og_description),
        cleanVal(og_image, currentBlog.og_image),
        cleanVal(twitter_title, currentBlog.twitter_title),
        cleanVal(twitter_description, currentBlog.twitter_description),
        cleanVal(twitter_image, currentBlog.twitter_image),
        cleanVal(robots, currentBlog.robots)
      ]

      await db.execute(`
        INSERT INTO seo_metadata 
        (entity_type, entity_id, meta_title, meta_description, meta_keywords, canonical_url, og_title, og_description, og_image, twitter_title, twitter_description, twitter_image, robots)
        VALUES ('blog', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          meta_title = VALUES(meta_title),
          meta_description = VALUES(meta_description),
          meta_keywords = VALUES(meta_keywords),
          canonical_url = VALUES(canonical_url),
          og_title = VALUES(og_title),
          og_description = VALUES(og_description),
          og_image = VALUES(og_image),
          twitter_title = VALUES(twitter_title),
          twitter_description = VALUES(twitter_description),
          twitter_image = VALUES(twitter_image),
          robots = VALUES(robots),
          updated_at = NOW()
      `, [String(id), ...seoParams])

      if (slug) {
        await db.execute(`
          INSERT INTO seo_metadata 
          (entity_type, entity_id, meta_title, meta_description, meta_keywords, canonical_url, og_title, og_description, og_image, twitter_title, twitter_description, twitter_image, robots)
          VALUES ('blog', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            meta_title = VALUES(meta_title),
            meta_description = VALUES(meta_description),
            meta_keywords = VALUES(meta_keywords),
            canonical_url = VALUES(canonical_url),
            og_title = VALUES(og_title),
            og_description = VALUES(og_description),
            og_image = VALUES(og_image),
            twitter_title = VALUES(twitter_title),
            twitter_description = VALUES(twitter_description),
            twitter_image = VALUES(twitter_image),
            robots = VALUES(robots),
            updated_at = NOW()
        `, [slug, ...seoParams])
      }
    } catch (metaErr) {
      console.warn('⚠️ [updateBlog] Notice: seo_metadata sync:', metaErr.message)
    }

    // Invalidate SEO cache immediately
    invalidateBlogCache(slug)
    if (currentBlog.slug && currentBlog.slug !== slug) {
      invalidateBlogCache(currentBlog.slug)
    }
    invalidateBlogCache(id)

    res.json({
      success: true,
      message: 'Blog updated successfully',
      data: { id, slug, status: status || currentBlog.status, seo_score: finalSeoScore }
    })
  } catch (error) {
    console.error('Update blog error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Delete blog
// @route   DELETE /api/admin/blogs/:id
export const deleteBlog = async (req, res) => {
  try {
    const { id } = req.params

    // RBAC: Only administrators can delete blogs
    if (req.user && req.user.role === 'user') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Only administrators can delete blogs.'
      })
    }

    // Get blog before deletion for cleanup
    const [blogs] = await db.execute('SELECT * FROM blogs WHERE id = ?', [id])
    if (blogs.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Blog not found' 
      })
    }

    const blog = blogs[0]

    // Delete related records safely before deleting the blog
    try {
      await db.execute('DELETE FROM blog_tags WHERE blog_id = ?', [id])
    } catch (tagErr) {
    }

    try {
      await db.execute('DELETE FROM blog_revisions WHERE blog_id = ?', [id])
    } catch (revErr) {
    }

    // Delete blog
    await db.execute('DELETE FROM blogs WHERE id = ?', [id])

    // Cleanup seo_metadata and invalidate cache
    try {
      await db.execute('DELETE FROM seo_metadata WHERE entity_type = "blog" AND (entity_id = ? OR entity_id = ?)', [String(id), blog.slug])
    } catch (seoErr) {}
    invalidateBlogCache(blog.slug)
    invalidateBlogCache(id)

    // Update category post count safely
    if (blog.category_id) {
      try {
        await db.execute(
          'UPDATE categories SET post_count = GREATEST(0, post_count - 1) WHERE id = ?',
          [blog.category_id]
        )
      } catch (catErr) {
      }
    }

    // Update tag post counts safely
    try {
      await db.execute('UPDATE tags SET post_count = (SELECT COUNT(*) FROM blog_tags WHERE tag_id = tags.id)')
    } catch (tagCountErr) {
    }

    res.json({
      success: true,
      message: 'Blog deleted successfully'
    })
  } catch (error) {
    console.error('Delete blog error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Update blog status
// @route   PATCH /api/admin/blogs/:id/status
export const updateBlogStatus = async (req, res) => {
  try {
    const { id } = req.params
    const { status } = req.body

    const [blogs] = await db.execute('SELECT * FROM blogs WHERE id = ?', [id])
    if (blogs.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Blog not found' 
      })
    }

    const currentBlog = blogs[0]

    // RBAC: Standard user can only update status of their own blogs
    if (req.user && req.user.role === 'user') {
      if (currentBlog.created_by && currentBlog.created_by !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only update status of your own blogs.'
        })
      }
    }
    let seoScore = currentBlog.seo_score
    let seoAnalysis = currentBlog.seo_analysis

    if (!seoScore || Number(seoScore) <= 0) {
      const calculated = analyzeSEO(currentBlog)
      seoScore = calculated.score
      seoAnalysis = JSON.stringify(calculated)
    }

    let pubUpdate = ''
    if (status === 'published') {
      pubUpdate = ', published_at = COALESCE(published_at, NOW())'
    } else if (status === 'scheduled') {
      pubUpdate = ', published_at = COALESCE(scheduled_at, published_at, NOW())'
    }

    await db.execute(
      `UPDATE blogs SET status = ?, seo_score = ?, seo_analysis = ?, updated_at = NOW()${pubUpdate} WHERE id = ?`,
      [status, seoScore, typeof seoAnalysis === 'string' ? seoAnalysis : JSON.stringify(seoAnalysis), id]
    )

    // Invalidate SEO cache immediately
    invalidateBlogCache(currentBlog.slug)
    invalidateBlogCache(id)

    res.json({
      success: true,
      message: 'Blog status updated successfully',
      data: { id, status, seo_score: seoScore }
    })
  } catch (error) {
    console.error('Update blog status error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Duplicate blog
// @route   POST /api/admin/blogs/:id/duplicate
export const duplicateBlog = async (req, res) => {
  try {
    const { id } = req.params

    const [blogs] = await db.execute('SELECT * FROM blogs WHERE id = ?', [id])
    if (blogs.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Blog not found' 
      })
    }

    const original = blogs[0]

    // Generate new slug
    const [existingBlogs] = await db.execute('SELECT slug FROM blogs')
    const existingSlugs = existingBlogs.map(b => b.slug)
    const slug = generateSlug(original.title + ' copy', existingSlugs)

    // Insert duplicate
    const [result] = await db.execute(`
      INSERT INTO blogs 
      (title, slug, content, excerpt, image, featured_image, category_id, author_id, status, featured, seo_title, seo_description, seo_keywords, canonical_url, seo_score, seo_analysis, reading_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      original.title + ' (Copy)',
      slug,
      original.content,
      original.excerpt,
      original.image,
      original.featured_image || original.image,
      original.category_id,
      original.author_id,
      'draft',
      false,
      original.seo_title,
      original.seo_description,
      original.seo_keywords,
      original.canonical_url,
      original.seo_score,
      original.seo_analysis,
      original.reading_time || calculateReadingTime(original.content)
    ])

    const blogId = result.insertId

    // Copy tags
    const [tags] = await db.execute('SELECT tag_id FROM blog_tags WHERE blog_id = ?', [id])
    for (const tag of tags) {
      await db.execute(
        'INSERT INTO blog_tags (blog_id, tag_id) VALUES (?, ?)',
        [blogId, tag.tag_id]
      )
    }

    res.status(201).json({
      success: true,
      message: 'Blog duplicated successfully',
      data: { id: blogId, slug }
    })
  } catch (error) {
    console.error('Duplicate blog error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Get blog revision history
// @route   GET /api/admin/blogs/:id/revisions
export const getBlogRevisions = async (req, res) => {
  try {
    const { id } = req.params

    const [revisions] = await db.execute(`
      SELECT 
        br.*,
        u.name as created_by_name
      FROM blog_revisions br
      LEFT JOIN users u ON br.created_by = u.id
      WHERE br.blog_id = ?
      ORDER BY br.version DESC
    `, [id])

    res.json({
      success: true,
      data: revisions
    })
  } catch (error) {
    console.error('Get blog revisions error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Restore blog to specific revision
// @route   POST /api/admin/blogs/:id/revisions/:versionId/restore
export const restoreBlogRevision = async (req, res) => {
  try {
    const { id, versionId } = req.params

    // Get revision
    const [revisions] = await db.execute(
      'SELECT * FROM blog_revisions WHERE id = ? AND blog_id = ?',
      [versionId, id]
    )

    if (revisions.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'Revision not found' 
      })
    }

    const revision = revisions[0]

    // Restore blog content
    await db.execute(`
      UPDATE blogs 
      SET title = ?, content = ?, excerpt = ?, featured_image = ?, seo_title = ?, seo_description = ?, seo_keywords = ?, canonical_url = ?, updated_by = ?
      WHERE id = ?
    `, [
      revision.title,
      revision.content,
      revision.excerpt,
      revision.featured_image,
      revision.seo_title,
      revision.seo_description,
      revision.seo_keywords,
      revision.canonical_url,
      req.user.id,
      id
    ])

    // Create new revision for the restore action
    await createRevision(id, {
      title: revision.title,
      content: revision.content,
      excerpt: revision.excerpt,
      featured_image: revision.featured_image,
      seo_title: revision.seo_title,
      seo_description: revision.seo_description,
      seo_keywords: revision.seo_keywords,
      canonical_url: revision.canonical_url
    }, req.user.id, `Restored from version ${revision.version}`)

    res.json({
      success: true,
      message: 'Blog restored successfully'
    })
  } catch (error) {
    console.error('Restore blog revision error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}

// @desc    Bulk actions on blogs
// @route   POST /api/admin/blogs/bulk
export const bulkBlogAction = async (req, res) => {
  try {
    const { action, blog_ids, category_id } = req.body

    if (!blog_ids || blog_ids.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'Blog IDs are required' 
      })
    }

    const placeholders = blog_ids.map(() => '?').join(',')

    switch (action) {
      case 'delete':
        await db.execute(`DELETE FROM blogs WHERE id IN (${placeholders})`, blog_ids)
        // Update category and tag counts
        await db.execute('UPDATE categories SET post_count = (SELECT COUNT(*) FROM blogs WHERE category_id = categories.id)')
        await db.execute('UPDATE tags SET post_count = (SELECT COUNT(*) FROM blog_tags WHERE tag_id = tags.id)')
        break

      case 'publish':
        await db.execute(
          `UPDATE blogs SET status = 'published', published_at = COALESCE(published_at, NOW()), updated_by = ? WHERE id IN (${placeholders})`,
          [req.user.id, ...blog_ids]
        )
        break

      case 'archive':
        await db.execute(
          `UPDATE blogs SET status = 'archived', updated_by = ? WHERE id IN (${placeholders})`,
          [req.user.id, ...blog_ids]
        )
        break

      case 'category':
        if (!category_id) {
          return res.status(400).json({ 
            success: false, 
            message: 'Category ID is required for category action' 
          })
        }
        await db.execute(
          `UPDATE blogs SET category_id = ?, updated_by = ? WHERE id IN (${placeholders})`,
          [category_id, req.user.id, ...blog_ids]
        )
        break

      default:
        return res.status(400).json({ 
          success: false, 
          message: 'Invalid action' 
        })
    }

    res.json({
      success: true,
      message: `Bulk ${action} completed successfully`
    })
  } catch (error) {
    console.error('Bulk blog action error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Duplicate entry detected (likely slug).' })
    }
    res.status(500).json({ success: false, message: 'Internal server error' })
  }
}
