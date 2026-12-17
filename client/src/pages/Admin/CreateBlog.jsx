import React, { useEffect, useState, useRef, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  ArrowLeft,
  Save,
  Clock,
  FileText,
  TrendingUp,
  X,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Globe,
  Image,
  Layers,
  HelpCircle,
  Eye,
  Table,
  Link2,
  AlignJustify
} from 'lucide-react'
import { adminAPI } from '@api'
import FeaturedMedia from '@components/admin/FeaturedMedia'
import TableEditorModal from '@components/admin/TableEditorModal'
import LinkEditorModal from '@components/admin/LinkEditorModal'
import { analyzeSEO, getSEOStatusColor, getSEOStatusBg } from '@utils/seoAnalyzer'
import { useAuth } from '@context/AuthContext'
import PageHeader from '@components/admin/PageHeader'

import ReactQuill from 'react-quill-new'
import 'react-quill-new/dist/quill.snow.css'

const cleanPastedDarkColors = (html) => {
  if (!html || typeof html !== 'string') return html
  let cleaned = html
  let prev
  do {
    prev = cleaned
    cleaned = cleaned.replace(/<p[^>]*>\s*(?:<br\s*\/?>|&nbsp;|\u00A0)?\s*<\/p>/gi, '')
  } while (cleaned !== prev)
  // Strip ql-align-justify from headings so titles are never stretched
  cleaned = cleaned.replace(/<(h[1-6])([^>]*)class="([^"]*)\bql-align-justify\b([^"]*)"([^>]*)>/gi, (match, tag, before, c1, c2, after) => {
    const remainingClasses = `${c1} ${c2}`.replace(/\s+/g, ' ').trim()
    return remainingClasses ? `<${tag}${before}class="${remainingClasses}"${after}>` : `<${tag}${before}${after}>`
  })
  return cleaned
    .replace(/&nbsp;/g, ' ')
    .replace(/\u00A0/g, ' ')
    .replace(/color:\s*(rgb\(\s*17\s*,\s*85\s*,\s*204\s*\)|#1155cc)[;]?/gi, '')
    .replace(/<u>\s*(<a\b[^>]*>.*?<\/a>)\s*<\/u>/gi, '$1')
    .replace(/(<a\b[^>]*>)\s*<u>(.*?)<\/u>\s*(<\/a>)/gi, '$1$2$3')
    .replace(/color:\s*(rgb\(\s*(?:0|1[0-9]|2[0-9]|3[0-9]|4[0-9]|50)\s*,\s*(?:0|1[0-9]|2[0-9]|3[0-9]|4[0-9]|50)\s*,\s*(?:0|1[0-9]|2[0-9]|3[0-9]|4[0-9]|50)\s*\)|#000000|#000|black|#111111|#111|#1a1a1a|#222222|#222|#333333|#333)[;]?/gi, '')
    .replace(/background-color:\s*(rgb\(\s*(?:24[5-9]|25[0-5])\s*,\s*(?:24[5-9]|25[0-5])\s*,\s*(?:24[5-9]|25[0-5])\s*\)|#ffffff|#fff|white)[;]?/gi, '')
    .replace(/style="\s*"/gi, '')
}

const CreateBlog = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const basePath = location.pathname.startsWith('/user') || user?.role === 'user' ? '/user' : '/admin'
  const [saving, setSaving] = useState(false)
  const [mediaUploading, setMediaUploading] = useState(false)
  const [showTableModal, setShowTableModal] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [categories, setCategories] = useState([])
  const [authors, setAuthors] = useState([])
  const [seoAnalysis, setSeoAnalysis] = useState(null)
  const [showSeoPanel, setShowSeoPanel] = useState(true)
  const [tagsInput, setTagsInput] = useState('')

  const quillRef = useRef(null)
  const lastSelectionRef = useRef(null)
  const [linkModalState, setLinkModalState] = useState({
    isOpen: false,
    initialUrl: '',
    initialText: '',
    range: null
  })

  const quillModules = useMemo(() => ({
    toolbar: {
      container: [
        [{ 'header': [1, 2, 3, false] }],
        ['bold', 'italic', 'underline', 'blockquote'],
        [{ 'align': [] }],
        [{ 'list': 'ordered' }, { 'list': 'bullet' }],
        ['link', 'image'],
        ['clean']
      ],
      handlers: {
        link: function(value) {
          const quill = this.quill
          if (value) {
            let range = quill.getSelection()
            if (!range || range.length === 0) {
              if (lastSelectionRef.current && lastSelectionRef.current.length > 0) {
                range = lastSelectionRef.current
              }
            }
            let initialText = ''
            let initialUrl = ''
            if (range) {
              if (range.length > 0) {
                initialText = quill.getText(range.index, range.length)
                const formats = quill.getFormat(range)
                if (formats.link) {
                  initialUrl = formats.link
                }
              } else {
                const formats = quill.getFormat(range.index, 0)
                if (formats.link) {
                  initialUrl = formats.link
                }
              }
            }
            setLinkModalState({
              isOpen: true,
              initialUrl,
              initialText,
              range
            })
          } else {
            quill.format('link', false)
          }
        }
      }
    },
    table: true
  }), [])

  const handleApplyLink = ({ url, text }) => {
    const quill = quillRef.current?.getEditor()
    if (!quill) return

    quill.focus()
    let range = linkModalState.range || quill.getSelection() || lastSelectionRef.current

    if (range && range.length > 0) {
      if (text && text !== quill.getText(range.index, range.length)) {
        quill.deleteText(range.index, range.length)
        quill.insertText(range.index, text, 'link', url)
        quill.setSelection(range.index + text.length, 0)
      } else {
        quill.formatText(range.index, range.length, 'link', url)
        quill.setSelection(range.index + range.length, 0)
      }
    } else {
      const insertText = text || url
      const index = range ? range.index : Math.max(0, quill.getLength() - 1)
      quill.insertText(index, insertText, 'link', url)
      quill.setSelection(index + insertText.length, 0)
    }
  }

  const handleRemoveLink = () => {
    const quill = quillRef.current?.getEditor()
    if (!quill) return
    quill.focus()
    let range = linkModalState.range || quill.getSelection() || lastSelectionRef.current
    if (range) {
      quill.formatText(range.index, Math.max(1, range.length), 'link', false)
    }
  }

  const [createForm, setCreateForm] = useState({
    title: '',
    slug: '',
    content: '',
    excerpt: '',
    category_id: '',
    author_id: '',
    status: 'draft',
    featured_image: '',
    tags: [],
    meta_title: '',
    meta_description: '',
    focus_keyword: '',
    canonical_url: '',
    og_title: '',
    og_description: '',
    og_image: '',
    twitter_title: '',
    twitter_description: '',
    twitter_image: '',
    robots: 'index, follow',
    publish_date: '',
    publish_time: '',
    scheduled_date: '',
    scheduled_time: ''
  })

  useEffect(() => {
    fetchCategories()
    fetchAuthors()
  }, [])

  // Live SEO scoring
  useEffect(() => {
    if (createForm.title || createForm.content) {
      const analysis = analyzeSEO({
        title: createForm.title,
        slug: createForm.slug,
        content: createForm.content,
        excerpt: createForm.excerpt,
        featured_image: createForm.featured_image
      })
      setSeoAnalysis(analysis)
    }
  }, [createForm.title, createForm.slug, createForm.content, createForm.excerpt, createForm.featured_image])

  const fetchCategories = async () => {
    try {
      const response = await adminAPI.getCategories()
      setCategories(response.data?.data || response.data || [])
    } catch (err) {
      console.error('Failed API:', err)
      if (err.response?.status === 409 || (err.response?.data?.message || '').toLowerCase().includes('duplicate') || (err.response?.data?.message || '').toLowerCase().includes('already exists')) {
        setFieldErrors({ ...fieldErrors, slug: 'This slug already exists. Please choose another.' })
        setError('Slug must be unique.')
      } else if (err.response?.status === 413 || (err.response?.data?.message || '').toLowerCase().includes('too large')) {
        setError('The uploaded image is too large.')
      } else {
        setError(err.response?.data?.message || 'Failed to save blog. Please try again.')
      }
    }
  }

  const fetchAuthors = async () => {
    try {
      const response = await adminAPI.getAuthors()
      setAuthors(response.data?.data || response.data || [])
    } catch (err) {
      console.error('Failed API:', err)
      if (err.response?.status === 409 || (err.response?.data?.message || '').toLowerCase().includes('duplicate') || (err.response?.data?.message || '').toLowerCase().includes('already exists')) {
        setFieldErrors({ ...fieldErrors, slug: 'This slug already exists. Please choose another.' })
        setError('Slug must be unique.')
      } else if (err.response?.status === 413 || (err.response?.data?.message || '').toLowerCase().includes('too large')) {
        setError('The uploaded image is too large.')
      } else {
        setError(err.response?.data?.message || 'Failed to save blog. Please try again.')
      }
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setCreateForm(prev => {
      const updated = { ...prev, [name]: value }
      // Auto generate slug from title if slug not manually customized
      if (name === 'title' && (!prev.slug || prev.slug === generateSlug(prev.title))) {
        updated.slug = generateSlug(value)
      }
      return updated
    })
  }


  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' && tagsInput.trim()) {
      e.preventDefault();
      if (!createForm.tags) createForm.tags = [];
      if (!createForm.tags.includes(tagsInput.trim())) {
        setCreateForm(prev => ({ ...prev, tags: [...(prev.tags || []), tagsInput.trim()] }));
      }
      setTagsInput('');
    }
  }
  const removeTag = (tagToRemove) => {
    setCreateForm(prev => ({ ...prev, tags: (prev.tags || []).filter(t => t !== tagToRemove) }));
  }

  const generateSlug = (text) => {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
  }

  const handleCreateBlog = async (e, overrideStatus = null) => {
    e.preventDefault()
    if (mediaUploading) {
      setError('Please wait for the featured media upload to finish before saving.')
      return
    }
    setError('')
    const newErrors = {}

    if (!createForm.title || !createForm.title.trim()) {
      newErrors.title = 'Title is required.'
    }

    const cleanSlug = generateSlug(createForm.slug || createForm.title || '')
    if (!cleanSlug) {
      newErrors.slug = 'Slug is required.'
    } else if (!/^[a-z0-9-]+$/.test(cleanSlug)) {
      newErrors.slug = 'Slug can only contain lowercase letters, numbers, and hyphens.'
    }

    if (!createForm.content || !createForm.content.trim() || createForm.content === '<p><br></p>') {
      newErrors.content = 'Content is required.'
    }

    if (!createForm.category_id) {
      newErrors.category_id = 'Category is required.'
    }

    const targetStatus = overrideStatus || createForm.status || 'draft'

    if (targetStatus === 'scheduled') {
      if (!createForm.scheduled_date) newErrors.scheduled_date = 'Date is required.'
      if (!createForm.scheduled_time) newErrors.scheduled_time = 'Time is required.'
      // Note: Past dates are explicitly allowed for backdated publication!
    }

    setFieldErrors(newErrors)
    if (Object.keys(newErrors).length > 0) {
      setError('Please fix the errors in the form.')
      return
    }

    setError('')

    if (targetStatus === 'scheduled') {
      if (!createForm.scheduled_date || !createForm.scheduled_time) {
        setError('Please select both a date and time for scheduling.')
        return
      }
    }

    setSaving(true)

    try {
      const currentSeo = analyzeSEO({
        title: createForm.title,
        slug: cleanSlug,
        content: createForm.content,
        excerpt: createForm.excerpt,
        featured_image: createForm.featured_image
      })

      let finalStatus = targetStatus
      let finalScheduledAt = null
      let finalPublishedAt = null

      const formatTimeWithSeconds = (t) => {
        if (!t) return '00:00:00'
        const parts = t.trim().split(':')
        const hh = (parts[0] || '0').padStart(2, '0')
        const mm = (parts[1] || '0').padStart(2, '0')
        const ss = (parts[2] || '00').slice(0, 2).padStart(2, '0')
        return `${hh}:${mm}:${ss}`
      }

      if (targetStatus === 'scheduled' && createForm.scheduled_date && createForm.scheduled_time) {
        const timeWithSec = formatTimeWithSeconds(createForm.scheduled_time)
        const scheduledDateTime = new Date(`${createForm.scheduled_date}T${timeWithSec}`)
        const scheduleFormatted = `${createForm.scheduled_date} ${timeWithSec}`
        if (!isNaN(scheduledDateTime.getTime()) && scheduledDateTime <= new Date()) {
          // Date is in past -> Publish immediately with this backdate!
          finalStatus = 'published'
          finalPublishedAt = scheduleFormatted
          finalScheduledAt = null
        } else {
          finalStatus = 'scheduled'
          finalScheduledAt = scheduleFormatted
          finalPublishedAt = scheduleFormatted // Set publication timestamp to the scheduling time!
        }
      } else if (targetStatus === 'published') {
        if (createForm.publish_date) {
          const timeVal = formatTimeWithSeconds(createForm.publish_time)
          finalPublishedAt = `${createForm.publish_date} ${timeVal}`
        }
      }

      const blogData = {
        title: createForm.title.trim(),
        slug: cleanSlug,
        content: cleanPastedDarkColors(createForm.content),
        excerpt: createForm.excerpt || createForm.content.substring(0, 150),
        category_id: createForm.category_id ? parseInt(createForm.category_id, 10) : null,
        author_id: createForm.author_id ? parseInt(createForm.author_id, 10) : null,
        status: finalStatus,
        scheduled_at: finalScheduledAt,
        published_at: finalPublishedAt,
        publish_date: finalPublishedAt,
        created_at: finalStatus === 'published' && finalPublishedAt ? finalPublishedAt : undefined,
        tags: createForm.tags || [],
        featured_image: createForm.featured_image || null,
        seo_score: currentSeo?.score || 0,
        seo_analysis: currentSeo || null,
        seo_title: createForm.meta_title || null,
        seo_description: createForm.meta_description || null,
        seo_keywords: createForm.focus_keyword || null,
        canonical_url: createForm.canonical_url || null,
        og_title: createForm.og_title || null,
        og_description: createForm.og_description || null,
        og_image: createForm.og_image || null,
        twitter_title: createForm.twitter_title || null,
        twitter_description: createForm.twitter_description || null,
        twitter_image: createForm.twitter_image || null,
        robots: createForm.robots || null
      }

      await adminAPI.createBlog(blogData)
      alert('Article created successfully!')
      navigate(`${basePath}/blogs`)
    } catch (err) {
      console.error('Failed API:', err)
      if (err.response?.status === 409 || (err.response?.data?.message || '').toLowerCase().includes('duplicate') || (err.response?.data?.message || '').toLowerCase().includes('already exists')) {
        setFieldErrors({ ...fieldErrors, slug: 'This slug already exists. Please choose another.' })
        setError('Slug must be unique.')
      } else if (err.response?.status === 413 || (err.response?.data?.message || '').toLowerCase().includes('too large')) {
        setError('The uploaded image is too large.')
      } else {
        setError(err.response?.data?.message || 'Failed to save blog. Please try again.')
      }
      const msg = err.response?.data?.message ||
        (err.response?.data?.errors && err.response.data.errors.map(e => e.msg).join(', ')) ||
        err.message ||
        'Failed to create blog. Please try again.'
      setError(msg)
    } finally {
      setSaving(false)
    }
  }

  const seoScore = seoAnalysis?.score || 0


  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Top Header - Wireframe style */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(`${basePath}/blogs`)} className="p-2 hover:bg-[var(--admin-bg-elevated)] rounded-full text-[var(--admin-text-primary)]">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-2xl font-bold text-[var(--admin-text-primary)] tracking-tight">Create New Blog Post</h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              setCreateForm(p => ({ ...p, status: 'draft' }))
              handleCreateBlog(e, 'draft')
            }}
            className="admin-btn admin-btn-secondary font-semibold"
          >
            Save as Draft
          </button>
          <button
            type="button"
            onClick={(e) => {
              const statusToUse = createForm.status === 'draft' ? 'published' : createForm.status
              handleCreateBlog(e, statusToUse)
            }}
            disabled={saving}
            className="admin-btn admin-btn-primary font-semibold px-6"
          >
            {saving ? <><Clock className="w-4 h-4 animate-spin" /> Saving...</> : (createForm.status === 'scheduled' ? 'Schedule' : 'Publish')}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[var(--admin-danger-soft)] border border-[#F43F5E]/30 text-[#F43F5E] text-sm font-semibold flex items-center justify-between animate-slide-down">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError('')} className="p-1 hover:opacity-80">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleCreateBlog} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT MAIN COLUMN */}
        <div className="space-y-6 lg:col-span-7 xl:col-span-8 order-1 min-w-0">
          <div className="admin-section space-y-5">
            <h3 className="text-base font-bold text-[var(--admin-text-primary)] border-b border-[var(--admin-border-subtle)] pb-4">
              Basic Information
            </h3>

            <div className="space-y-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                    Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="title" value={createForm.title} onChange={handleInputChange} maxLength={200}
                    placeholder="Enter blog post title"
                    className="admin-input w-full shadow-none focus:ring-0 focus:ring-offset-0 border-slate-300 dark:border-slate-700"
                    required
                  />
                  {fieldErrors.title && <span className="text-red-500 text-[13px] mt-1 block">{fieldErrors.title}</span>}
                </div>
                <div>
                  <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                    Slug <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      name="slug" value={createForm.slug} onChange={handleInputChange} onBlur={(e) => setCreateForm(prev => ({ ...prev, slug: generateSlug(e.target.value) }))} maxLength={200}
                      placeholder="enter-blog-slug"
                      className="admin-input w-full pr-8"
                    />
                    <TrendingUp className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[var(--admin-text-muted)]" />
                  </div>
                  {fieldErrors.slug && <span className="text-red-500 text-[13px] mt-1 block">{fieldErrors.slug}</span>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Excerpt
                </label>
                <textarea
                  name="excerpt" value={createForm.excerpt} onChange={handleInputChange} rows={2} maxLength={160}
                  placeholder="Write a short description..."
                  className="admin-textarea w-full resize-none"
                />
                <span className="text-[13px] text-[var(--admin-text-muted)] mt-1 block">
                  {createForm.excerpt?.length || 0}/160 characters
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
                  <label className="block text-sm font-bold text-[var(--admin-text-primary)]">
                    Content <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const quill = quillRef.current?.getEditor()
                        let range = quill?.getSelection() || lastSelectionRef.current
                        let initialText = range && range.length > 0 ? quill.getText(range.index, range.length) : ''
                        let initialUrl = range ? (quill.getFormat(range)?.link || '') : ''
                        setLinkModalState({
                          isOpen: true,
                          initialUrl,
                          initialText,
                          range
                        })
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-[#00A6FF]/10 text-[#00A6FF] border border-[#00A6FF]/30 hover:bg-[#00A6FF] hover:text-white transition-all shadow-xs cursor-pointer"
                      title="Insert or edit hyperlink (#00A6FF)"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>+ Hyperlink</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const quill = quillRef.current?.getEditor()
                        if (!quill) return
                        quill.focus()
                        const range = quill.getSelection() || lastSelectionRef.current
                        if (range && range.length > 0) {
                          const format = quill.getFormat(range)
                          quill.format('align', format.align === 'justify' ? false : 'justify')
                        } else {
                          const format = quill.getFormat(0, quill.getLength())
                          quill.formatText(0, quill.getLength(), 'align', format.align === 'justify' ? false : 'justify')
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-[#00A6FF]/10 text-[#00A6FF] border border-[#00A6FF]/30 hover:bg-[#00A6FF] hover:text-white transition-all shadow-xs cursor-pointer"
                      title="Justify Content: Aligns text cleanly to both left and right margins"
                    >
                      <AlignJustify className="w-3.5 h-3.5" />
                      <span>Justify Content</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTableModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-[var(--admin-primary-soft)] text-[var(--admin-primary)] border border-[var(--admin-primary)]/30 hover:bg-[var(--admin-primary)] hover:text-white transition-all shadow-xs cursor-pointer"
                      title="Insert an empty table or table with content"
                    >
                      <Table className="w-3.5 h-3.5" />
                      <span>+ Table (Empty / Content)</span>
                    </button>
                  </div>
                </div>
                <div className="bg-[var(--admin-bg-canvas)] rounded-lg">
                  <style>{`
                    .quill {
                      display: flex;
                      flex-direction: column;
                      border-radius: 0.5rem;
                      border: 1px solid var(--admin-border-base, #e2e8f0);
                      background-color: var(--admin-bg-surface);
                      overflow: hidden;
                    }
                    .ql-toolbar.ql-snow {
                      position: sticky;
                      top: 0;
                      z-index: 10;
                      border: none;
                      border-bottom: 1px solid var(--admin-border-base, #e2e8f0);
                      border-top-left-radius: 0.5rem;
                      border-top-right-radius: 0.5rem;
                      background-color: var(--admin-bg-elevated, #f8fafc);
                      flex-shrink: 0;
                    }
                    .ql-container.ql-snow {
                      border: none;
                      height: 520px;
                      max-height: 520px;
                      overflow: hidden;
                      position: relative;
                      font-size: 16px;
                      border-bottom-left-radius: 0.5rem;
                      border-bottom-right-radius: 0.5rem;
                      font-family: inherit;
                      background-color: #0f172a;
                      color: #f1f5f9;
                    }
                    .ql-editor {
                      height: 100%;
                      max-height: 520px;
                      overflow-y: auto;
                      padding: 16px 20px;
                      color: #f1f5f9 !important;
                    }

                    /* Force white / light text on all pasted elements and override any inline black color */
                    .ql-editor,
                    .ql-editor * {
                      color: #f1f5f9 !important;
                    }

                    .ql-editor h1,
                    .ql-editor h1 *,
                    .ql-editor h2,
                    .ql-editor h2 *,
                    .ql-editor h3,
                    .ql-editor h3 *,
                    .ql-editor h4,
                    .ql-editor h4 *,
                    .ql-editor h5,
                    .ql-editor h5 *,
                    .ql-editor h6,
                    .ql-editor h6 *,
                    .ql-editor strong,
                    .ql-editor strong *,
                    .ql-editor b,
                    .ql-editor b * {
                      color: #ffffff !important;
                      font-weight: 700;
                    }

                    .ql-editor p {
                      margin-bottom: 1.125rem !important;
                      line-height: 1.65 !important;
                    }

                    .ql-editor p,
                    .ql-editor span,
                    .ql-editor div,
                    .ql-editor li,
                    .ql-editor font {
                      color: #f1f5f9 !important;
                      background-color: transparent !important;
                    }

                    .ql-editor p.ql-align-justify,
                    .ql-editor div.ql-align-justify {
                      text-align: justify !important;
                      text-justify: auto !important;
                      text-align-last: left !important;
                      word-spacing: normal !important;
                    }
                    .ql-editor h1,
                    .ql-editor h2,
                    .ql-editor h3,
                    .ql-editor h4,
                    .ql-editor h5,
                    .ql-editor h6,
                    .ql-editor h1.ql-align-justify,
                    .ql-editor h2.ql-align-justify,
                    .ql-editor h3.ql-align-justify,
                    .ql-editor h4.ql-align-justify {
                      text-align: left !important;
                      text-justify: none !important;
                      word-spacing: normal !important;
                    }
                    .ql-editor h1,
                    .ql-editor h1 * {
                      font-weight: 700 !important;
                      font-synthesis: none !important;
                    }
                    .ql-editor h2,
                    .ql-editor h2 * {
                      font-weight: 700 !important;
                      font-synthesis: none !important;
                    }
                    .ql-editor .ql-align-center,
                    .ql-editor p.ql-align-center {
                      text-align: center !important;
                    }
                    .ql-editor .ql-align-right,
                    .ql-editor p.ql-align-right {
                      text-align: right !important;
                    }
                    .ql-editor .ql-align-left,
                    .ql-editor p.ql-align-left {
                      text-align: left !important;
                    }

                    /* User requested hyperlink color: #00A6FF */
                    .ql-editor a,
                    .ql-editor a * {
                      color: #00A6FF !important;
                      text-decoration: underline !important;
                      text-underline-offset: 3px;
                      cursor: pointer;
                    }

                    .ql-editor blockquote,
                    .ql-editor blockquote * {
                      color: #cbd5e1 !important;
                      border-left-color: #00A6FF !important;
                    }

                    .ql-editor pre,
                    .ql-editor code {
                      background-color: #1e293b !important;
                      color: #00A6FF !important;
                    }

                    .ql-editor.ql-blank::before {
                      color: #94a3b8 !important;
                      font-style: normal;
                    }

                    /* Tooltip styling for link editing */
                    .ql-snow .ql-tooltip {
                      position: absolute;
                      z-index: 50;
                      background-color: #1e293b !important;
                      border: 1px solid #334155 !important;
                      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5) !important;
                      border-radius: 0.5rem !important;
                      color: #f1f5f9 !important;
                      padding: 8px 14px !important;
                    }
                    .ql-snow .ql-tooltip::before {
                      color: #94a3b8 !important;
                      font-weight: 500;
                    }
                    .ql-snow .ql-tooltip input[type=text] {
                      background-color: #0f172a !important;
                      border: 1px solid #475569 !important;
                      color: #00A6FF !important;
                      border-radius: 0.375rem !important;
                      padding: 4px 10px !important;
                      outline: none !important;
                      font-size: 14px !important;
                    }
                    .ql-snow .ql-tooltip input[type=text]:focus {
                      border-color: #00A6FF !important;
                      box-shadow: 0 0 0 2px rgba(0, 166, 255, 0.2) !important;
                    }
                    .ql-snow .ql-tooltip a.ql-action {
                      color: #00A6FF !important;
                      font-weight: 600;
                      margin-left: 8px;
                    }
                    .ql-snow .ql-tooltip a.ql-preview {
                      color: #00A6FF !important;
                    }
                    .ql-snow .ql-tooltip a.ql-remove {
                      color: #ef4444 !important;
                      margin-left: 8px;
                    }

                    /* Scrollbar Styling for Editor */
                    .ql-editor::-webkit-scrollbar {
                      width: 8px;
                    }
                    .ql-editor::-webkit-scrollbar-track {
                      background: #1e293b;
                      border-bottom-right-radius: 0.5rem;
                    }
                    .ql-editor::-webkit-scrollbar-thumb {
                      background: #475569;
                      border-radius: 4px;
                    }
                    .ql-editor::-webkit-scrollbar-thumb:hover {
                      background: #00E5FF;
                    }

                    /* Table styling in content */
                    .ql-editor table {
                      border-collapse: collapse;
                      width: 100%;
                      margin: 1.25rem 0;
                      border: 1px solid #334155;
                    }
                    .ql-editor table th,
                    .ql-editor table td {
                      border: 1px solid #334155;
                      padding: 8px 12px;
                      min-width: 60px;
                      color: #f1f5f9 !important;
                    }
                    .ql-editor table th,
                    .ql-editor table th * {
                      background-color: #1e293b !important;
                      font-weight: 700;
                      color: #ffffff !important;
                    }
                    .ql-editor table tr:nth-child(even) td {
                      background-color: #0f172a !important;
                    }
                    .ql-editor table tr:nth-child(odd) td {
                      background-color: #141f36 !important;
                    }

                    /* Dark theme support */
                    .dark .quill {
                      border-color: #334155;
                    }
                    .dark .ql-toolbar.ql-snow {
                      background-color: #1e293b;
                      border-color: #334155;
                    }
                    .dark .ql-container.ql-snow {
                      background-color: #0f172a;
                      border-color: #334155;
                      color: #f1f5f9 !important;
                    }
                    .dark .ql-snow .ql-toolbar button, .dark .ql-snow .ql-toolbar .ql-picker-label {
                      color: #cbd5e1;
                    }
                    .dark .ql-snow .ql-stroke { stroke: #cbd5e1; }
                    .dark .ql-snow .ql-fill { fill: #cbd5e1; }
                    .dark .ql-picker-options { background-color: #1e293b; color: #cbd5e1; }
                  `}</style>
                  <ReactQuill
                    ref={quillRef}
                    theme="snow"
                    value={createForm.content}
                    onChange={(val) => setCreateForm(prev => ({ ...prev, content: val }))}
                    onChangeSelection={(range) => {
                      if (range) {
                        lastSelectionRef.current = range
                      }
                    }}
                    modules={quillModules}
                    placeholder="Start writing your content here..."
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR COLUMN */}
        <div className="space-y-6 lg:col-span-5 xl:col-span-4 order-2 min-w-0">
          <div className="admin-section space-y-4">
            <h3 className="text-base font-bold text-[var(--admin-text-primary)] border-b border-[var(--admin-border-subtle)] pb-4">
              Post Settings
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Featured Image <span className="text-[12px] text-[var(--admin-text-muted)] font-normal ml-2">(Max 50MB)</span>
                </label>
                <FeaturedMedia
                  value={createForm.featured_image || createForm.image}
                  onChange={(url) => setCreateForm(prev => ({ ...prev, featured_image: url, image: url }))}
                  onUploadingChange={setMediaUploading}
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Categories <span className="text-red-500">*</span>
                </label>
                <select
                  name="category_id"
                  value={createForm.category_id}
                  onChange={handleInputChange}
                  className="admin-select w-full text-sm"
                >
                  <option value="">Select categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {fieldErrors.category_id && <span className="text-red-500 text-[13px] mt-1 block">{fieldErrors.category_id}</span>}
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Tags
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder="Add tags (press enter)"
                  className="admin-input w-full mb-2 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  {createForm.tags?.map(tag => (
                    <span key={tag} className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--admin-text-primary)]">
                      {tag}
                      <button type="button" onClick={() => removeTag(tag)} className="hover:text-red-500"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Author
                </label>
                {user?.role === 'user' ? (
                  <div className="admin-input w-full text-sm bg-[var(--admin-bg-elevated)] text-[var(--admin-text-primary)] cursor-not-allowed flex items-center justify-between border border-[var(--admin-border-subtle)]">
                    <span className="font-semibold">{user?.name || user?.email || 'Current User'}</span>
                    <span className="text-[12px] bg-blue-500/10 text-blue-500 font-bold px-2 py-0.5 rounded">You (Auto-assigned)</span>
                  </div>
                ) : (
                  <select
                    name="author_id"
                    value={createForm.author_id}
                    onChange={handleInputChange}
                    className="admin-select w-full text-sm"
                  >
                    <option value="">Select Author (Default: You)</option>
                    {authors.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Status
                </label>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--admin-text-primary)]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="status" value="draft" checked={createForm.status === 'draft'} onChange={handleInputChange} className="accent-blue-600" />
                    <span className="whitespace-nowrap">Draft</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="status" value="published" checked={createForm.status === 'published'} onChange={handleInputChange} className="accent-blue-600" />
                    <span className="font-semibold text-blue-600 whitespace-nowrap">Publish</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="status" value="scheduled" checked={createForm.status === 'scheduled'} onChange={handleInputChange} className="accent-blue-600" />
                    <span className="whitespace-nowrap">Schedule</span>
                  </label>
                </div>
              </div>

              {createForm.status === 'published' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-bold text-[var(--admin-text-primary)]">
                      Publish Date & Time
                    </label>
                    <span className="text-[11px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded">
                      Backdating allowed
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      name="publish_date"
                      value={createForm.publish_date || ''}
                      onChange={handleInputChange}
                      className="admin-input w-full text-sm"
                    />
                    <input
                      type="time"
                      name="publish_time"
                      value={createForm.publish_time || ''}
                      onChange={handleInputChange}
                      className="admin-input w-full text-sm"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--admin-text-muted)] mt-1.5">
                    Pick any past/back date to post historical blogs, or leave empty for current time.
                  </p>
                </div>
              )}

              {createForm.status === 'scheduled' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-sm font-bold text-[var(--admin-text-primary)]">
                      Scheduled Date & Time <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] font-semibold text-blue-500 bg-blue-500/10 px-2 py-0.5 rounded">
                      Past dates publish immediately
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      name="scheduled_date"
                      value={createForm.scheduled_date || ''}
                      onChange={handleInputChange}
                      className="admin-input w-full text-sm"
                    />
                    {fieldErrors.scheduled_date && <span className="text-red-500 text-[13px] mt-1 block">{fieldErrors.scheduled_date}</span>}
                    <input
                      type="time"
                      name="scheduled_time"
                      value={createForm.scheduled_time || ''}
                      onChange={handleInputChange}
                      className="admin-input w-full text-sm"
                    />
                    {fieldErrors.scheduled_time && <span className="text-red-500 text-[13px] mt-1 block">{fieldErrors.scheduled_time}</span>}
                  </div>
                  <p className="text-[11px] text-[var(--admin-text-muted)] mt-1.5">
                    Select a future date to schedule, or a past date to publish immediately as backdated.
                  </p>
                </div>
              )}
            </div>
          </div>

        </div>
        {/* SEO SECTION */}
        <div className="space-y-6 lg:col-span-7 xl:col-span-8 order-3 min-w-0">
          <div className="admin-section space-y-4">
            <h3 className="text-base font-bold text-[var(--admin-text-primary)] border-b border-[var(--admin-border-subtle)] pb-4">
              SEO Settings
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Meta Title
                </label>
                <input
                  type="text"
                  name="meta_title"
                  value={createForm.meta_title}
                  onChange={handleInputChange}
                  placeholder="Enter meta title (max 60 characters)"
                  className="admin-input w-full text-sm"
                />
                <span className="text-[13px] text-[var(--admin-text-muted)] mt-1 block">
                  {createForm.meta_title?.length || 0}/60 characters
                </span>
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Meta Description
                </label>
                <textarea
                  name="meta_description"
                  value={createForm.meta_description}
                  onChange={handleInputChange}
                  rows={3}
                  placeholder="Enter meta description (max 160 characters)"
                  className="admin-textarea w-full resize-none text-sm"
                />
                <span className="text-[13px] text-[var(--admin-text-muted)] mt-1 block">
                  {createForm.meta_description?.length || 0}/160 characters
                </span>
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  Focus Keyword
                </label>
                <input
                  type="text"
                  name="focus_keyword"
                  value={createForm.focus_keyword}
                  onChange={handleInputChange}
                  placeholder="Enter focus keyword"
                  className="admin-input w-full text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                    Canonical URL (Optional)
                  </label>
                  <input
                    type="url"
                    name="canonical_url"
                    value={createForm.canonical_url}
                    onChange={handleInputChange}
                    placeholder="https://tarajglobal.com/blog/..."
                    className="admin-input w-full text-sm font-mono"
                  />
                  <span className="text-[12px] text-[var(--admin-text-muted)] mt-1 block">
                    Defaults to production blog URL
                  </span>
                </div>

                <div>
                  <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                    Search Engine Robots
                  </label>
                  <select
                    name="robots"
                    value={createForm.robots}
                    onChange={handleInputChange}
                    className="admin-select w-full text-sm"
                  >
                    <option value="index, follow">Index, Follow (Recommended)</option>
                    <option value="noindex, nofollow">Noindex, Nofollow (Do not index)</option>
                    <option value="index, nofollow">Index, Nofollow</option>
                    <option value="noindex, follow">Noindex, Follow</option>
                  </select>
                </div>
              </div>

              {/* Social / Open Graph & Twitter Cards */}
              <div className="p-4 rounded-xl bg-[var(--admin-bg-elevated)] border border-[var(--admin-border-subtle)] space-y-4">
                <h4 className="text-sm font-bold text-[var(--admin-text-primary)] uppercase tracking-wider">
                  Social Sharing & Open Graph Metadata
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--admin-text-secondary)] uppercase mb-1">
                      Open Graph Title (og:title)
                    </label>
                    <input
                      type="text"
                      name="og_title"
                      value={createForm.og_title}
                      onChange={handleInputChange}
                      placeholder="Defaults to SEO Title"
                      className="admin-input w-full text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--admin-text-secondary)] uppercase mb-1">
                      Twitter Card Title
                    </label>
                    <input
                      type="text"
                      name="twitter_title"
                      value={createForm.twitter_title}
                      onChange={handleInputChange}
                      placeholder="Defaults to OG Title"
                      className="admin-input w-full text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--admin-text-secondary)] uppercase mb-1">
                      Open Graph Description (og:description)
                    </label>
                    <textarea
                      name="og_description"
                      value={createForm.og_description}
                      onChange={handleInputChange}
                      rows={2}
                      placeholder="Defaults to SEO Description"
                      className="admin-textarea w-full text-sm resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--admin-text-secondary)] uppercase mb-1">
                      Twitter Card Description
                    </label>
                    <textarea
                      name="twitter_description"
                      value={createForm.twitter_description}
                      onChange={handleInputChange}
                      rows={2}
                      placeholder="Defaults to OG Description"
                      className="admin-textarea w-full text-sm resize-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[var(--admin-text-secondary)] uppercase mb-1">
                      Open Graph Image URL (og:image)
                    </label>
                    <input
                      type="url"
                      name="og_image"
                      value={createForm.og_image}
                      onChange={handleInputChange}
                      placeholder="Defaults to Featured Image"
                      className="admin-input w-full text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[var(--admin-text-secondary)] uppercase mb-1">
                      Twitter Card Image URL
                    </label>
                    <input
                      type="url"
                      name="twitter_image"
                      value={createForm.twitter_image}
                      onChange={handleInputChange}
                      placeholder="Defaults to OG Image"
                      className="admin-input w-full text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-[var(--admin-text-primary)] mb-1.5">
                  SEO Preview
                </label>
                <div className="p-4 rounded-xl bg-[var(--admin-bg-surface)] border-[var(--admin-border-base)] space-y-1 shadow-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-[var(--admin-bg-elevated)] flex items-center justify-center shrink-0">
                      <span className="text-blue-600 text-[12px] font-bold">G</span>
                    </div>
                    <div className="text-[12px] text-[var(--admin-text-secondary)] truncate">
                      https://tarajglobal.com › blog › {createForm.slug || 'your-blog-slug'}
                    </div>
                  </div>
                  <div className="text-[var(--admin-primary)] text-base font-semibold truncate hover:underline cursor-pointer">
                    {createForm.meta_title || createForm.title || 'Your Blog Title Will Appear Here'}
                  </div>
                  <div className="text-sm text-[var(--admin-text-secondary)] line-clamp-2">
                    {createForm.meta_description || createForm.excerpt || 'Your meta description will appear here. This is how your blog post will look in search engine results.'}
                  </div>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-[var(--admin-border-subtle)]">
                <h4 className="text-sm font-bold text-[var(--admin-text-primary)] mb-3 flex items-center gap-2"><Globe className="w-4 h-4" /> Google Search Preview</h4>
                <div className="p-4 bg-[var(--admin-bg-surface)] border-[var(--admin-border-base)] rounded-lg shadow-sm font-sans">
                  <div className="text-sm mb-1.5 flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-[var(--admin-bg-elevated)] dark:bg-slate-800 flex items-center justify-center text-[12px] font-bold text-slate-700 dark:text-slate-300">TG</div>
                    <div className="leading-tight">
                      <div className="text-sm text-[var(--admin-text-primary)]">Taraj Global</div>
                      <div className="text-[13px] text-[var(--admin-text-secondary)]">https://tarajglobal.com/blog/{createForm.slug || 'blog-slug'}</div>
                    </div>
                  </div>
                  <div className="text-[18px] text-[#1a0dab] dark:text-[#8ab4f8] hover:underline cursor-pointer mb-1 leading-tight line-clamp-1">
                    {createForm.meta_title || createForm.title || 'Blog Title'}
                  </div>
                  <div className="text-sm text-[#4d5156] dark:text-[#bdc1c6] line-clamp-2">
                    {createForm.meta_description || createForm.excerpt || 'Meta description appears here...'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* Interactive Table Editor Modal */}
      <TableEditorModal
        isOpen={showTableModal}
        onClose={() => setShowTableModal(false)}
        onInsertTable={(tableHtml) => {
          setCreateForm(prev => {
            const current = prev.content || ''
            if (!current.trim() || current === '<p><br></p>') {
              return { ...prev, content: tableHtml }
            }
            return { ...prev, content: current + tableHtml }
          })
        }}
        currentContent={createForm.content}
      />

      {/* Interactive Hyperlink Modal (#00A6FF) */}
      <LinkEditorModal
        isOpen={linkModalState.isOpen}
        onClose={() => setLinkModalState(prev => ({ ...prev, isOpen: false }))}
        onApply={handleApplyLink}
        onRemove={handleRemoveLink}
        initialText={linkModalState.initialText}
        initialUrl={linkModalState.initialUrl}
      />
    </div>
  )
}

export default CreateBlog
