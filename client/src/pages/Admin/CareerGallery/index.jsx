import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import {
  Plus,
  Image as ImageIcon,
  Trash2,
  Loader2,
  X,
  UploadCloud,
  Images,
  Edit2,
  Sparkles,
  CheckCircle,
  AlertCircle,
  Folder,
  FolderPlus,
  ArrowLeft,
  ChevronRight,
  Star
} from 'lucide-react'
import { api } from '@api/index'
import SEO from '@components/common/SEO'
import EmptyState from '@components/admin/EmptyState'
import LoadingSkeleton from '@components/admin/LoadingSkeleton'
import ConfirmModal from '@components/admin/ConfirmModal'

const resolveTrailByPath = (tree, pathIds) => {
  const trail = []
  let list = Array.isArray(tree) ? tree : []
  for (const id of pathIds) {
    const found = list.find((item) => item.id === id)
    if (!found) break
    trail.push(found)
    list = Array.isArray(found.subfolders) ? found.subfolders : []
  }
  return trail
}

export default function CareerGalleryAdmin() {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [folderPathIds, setFolderPathIds] = useState([])

  // Create / Edit Folder Modal state
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [modalParentFolder, setModalParentFolder] = useState(null)

  // Quick photo upload input ref when inside a folder
  const quickUploadInputRef = useRef(null)
  const [quickUploading, setQuickUploading] = useState(false)

  // Edit Photo Modal state
  const [editingPhoto, setEditingPhoto] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [toastMessage, setToastMessage] = useState({ text: '', type: 'success' })
  const [deleteConfirm, setDeleteConfirm] = useState({ open: false, type: 'event', id: null, title: '' })

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage({ text: '', type: 'success' }), 4000)
  }

  // Form State for Folder Create / Edit
  const [formData, setFormData] = useState({
    title: '',
    category: '',
    tag: '',
    quarter: '',
    description: '',
    color: '#F97316',
    cover_image: ''
  })
  const [coverFile, setCoverFile] = useState(null)
  const [coverPreview, setCoverPreview] = useState('')
  const [selectedFiles, setSelectedFiles] = useState([])
  const [previewUrls, setPreviewUrls] = useState([])

  useEffect(() => {
    fetchEvents()
  }, [])

  const fetchEvents = async () => {
    try {
      setLoading(true)
      const res = await api.get('/career-gallery')
      if (res.data?.success) {
        setEvents(res.data.data || [])
      } else if (Array.isArray(res.data)) {
        setEvents(res.data)
      }
    } catch (error) {
      console.error('Error fetching gallery events:', error)
      showToast('Failed to load gallery folders', 'error')
    } finally {
      setLoading(false)
    }
  }

  const breadcrumbTrail = useMemo(
    () => resolveTrailByPath(events, folderPathIds),
    [events, folderPathIds]
  )

  const currentFolder =
    breadcrumbTrail.length > 0 ? breadcrumbTrail[breadcrumbTrail.length - 1] : null

  const displayedFolders = currentFolder ? (currentFolder.subfolders || []) : events
  const displayedPhotos = currentFolder ? (currentFolder.photos || []) : []

  const openFolder = (folder) => {
    setFolderPathIds((prev) => [...prev, folder.id])
  }

  const navigateToBreadcrumb = (index) => {
    if (index < 0) {
      setFolderPathIds([])
    } else {
      setFolderPathIds((prev) => prev.slice(0, index + 1))
    }
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleCoverFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (coverPreview && coverPreview.startsWith('blob:')) {
      URL.revokeObjectURL(coverPreview)
    }
    setCoverFile(file)
    setCoverPreview(URL.createObjectURL(file))
  }

  const clearCoverPhoto = () => {
    if (coverPreview && coverPreview.startsWith('blob:')) {
      URL.revokeObjectURL(coverPreview)
    }
    setCoverFile(null)
    setCoverPreview('')
    setFormData((prev) => ({ ...prev, cover_image: '' }))
  }

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    setSelectedFiles((prev) => [...prev, ...files])
    const newPreviews = files.map((file) => URL.createObjectURL(file))
    setPreviewUrls((prev) => [...prev, ...newPreviews])
  }

  const removeFile = (index) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index))
    setPreviewUrls((prev) => {
      const target = prev[index]
      if (target && target.startsWith('blob:')) URL.revokeObjectURL(target)
      return prev.filter((_, i) => i !== index)
    })
  }

  const openModal = (event = null, parentFolder = null) => {
    if (event) {
      setSelectedEvent(event)
      setModalParentFolder(null)
      setFormData({
        title: event.title || '',
        category: event.category || '',
        tag: event.tag || '',
        quarter: event.quarter || '',
        description: event.desc || event.description || '',
        color: event.color || '#F97316',
        cover_image: event.cover_image || ''
      })
      setCoverPreview(event.cover_image || '')
    } else {
      setSelectedEvent(null)
      setModalParentFolder(parentFolder)
      setFormData({
        title: '',
        category: parentFolder?.category || '',
        tag: parentFolder?.tag || '',
        quarter: parentFolder?.quarter || '',
        description: '',
        color: parentFolder?.color || '#F97316',
        cover_image: ''
      })
      setCoverPreview('')
    }
    setCoverFile(null)
    setSelectedFiles([])
    setPreviewUrls([])
    setIsModalOpen(true)
  }

  const closeModal = () => {
    if (coverPreview && coverPreview.startsWith('blob:')) {
      URL.revokeObjectURL(coverPreview)
    }
    previewUrls.forEach((u) => {
      if (u && u.startsWith('blob:')) URL.revokeObjectURL(u)
    })
    setIsModalOpen(false)
    setSelectedEvent(null)
    setModalParentFolder(null)
    setCoverFile(null)
    setCoverPreview('')
    setSelectedFiles([])
    setPreviewUrls([])
  }

  const uploadSingleCoverIfNeeded = async () => {
    if (!coverFile) return formData.cover_image || ''
    const fd = new FormData()
    fd.append('file', coverFile)
    const uploadRes = await api.post('/upload/single', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    const uploadedPath = uploadRes.data?.file?.path?.replace(/\\/g, '/')
    if (!uploadedPath) {
      throw new Error('Failed to upload cover photo')
    }
    return `/${uploadedPath}`
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.title?.trim()) {
      return showToast('Folder title is required', 'error')
    }

    try {
      setIsSubmitting(true)

      // 1. Upload Cover Photo if selected
      const resolvedCoverUrl = await uploadSingleCoverIfNeeded()
      const payload = {
        ...formData,
        cover_image: resolvedCoverUrl,
        ...(modalParentFolder ? { parent_id: modalParentFolder.id } : {})
      }

      // 2. Create Folder if new, else Update
      let eventId = selectedEvent?.id
      if (!selectedEvent) {
        const createRes = await api.post('/career-gallery', payload)
        eventId = createRes.data?.data?.id || createRes.data?.id
      } else {
        await api.put(`/career-gallery/${eventId}`, payload)
      }

      // 3. Upload Photos into this folder if any
      if (selectedFiles.length > 0 && eventId) {
        const formDataToUpload = new FormData()
        selectedFiles.forEach((file) => {
          formDataToUpload.append('files', file)
        })

        const uploadRes = await api.post('/upload/multiple', formDataToUpload, {
          headers: { 'Content-Type': 'multipart/form-data' }
        })

        if (uploadRes.data?.success) {
          const uploadedPaths = uploadRes.data.files.map((f) => f.path.replace(/\\/g, '/'))
          const photosToSave = uploadedPaths.map((p) => ({
            src: `/${p}`,
            title: '',
            caption: '',
            tag: formData.tag,
            date: formData.quarter
          }))

          await api.post(`/career-gallery/${eventId}/photos`, { photos: photosToSave })
        }
      }

      showToast(
        selectedEvent
          ? 'Folder updated successfully'
          : modalParentFolder
          ? 'Sub-folder created successfully'
          : 'Album folder created successfully',
        'success'
      )
      closeModal()
      await fetchEvents()
    } catch (error) {
      console.error('Submit error:', error)
      showToast(error.response?.data?.message || error.message || 'Failed to save folder', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleQuickPhotoUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (!files.length || !currentFolder) return
    try {
      setQuickUploading(true)
      const fd = new FormData()
      files.forEach((file) => fd.append('files', file))

      const uploadRes = await api.post('/upload/multiple', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })

      if (uploadRes.data?.success) {
        const photosToSave = uploadRes.data.files.map((f) => ({
          src: `/${f.path.replace(/\\/g, '/')}`,
          title: '',
          caption: '',
          tag: currentFolder.tag || '',
          date: currentFolder.quarter || ''
        }))
        await api.post(`/career-gallery/${currentFolder.id}/photos`, { photos: photosToSave })
        showToast(`${photosToSave.length} photo(s) added to "${currentFolder.title}"`, 'success')
        await fetchEvents()
      }
    } catch (error) {
      console.error('Quick upload error:', error)
      showToast(error.response?.data?.message || 'Failed to upload photos', 'error')
    } finally {
      setQuickUploading(false)
      if (quickUploadInputRef.current) quickUploadInputRef.current.value = ''
    }
  }

  const handleSetAsFolderCover = async (photo) => {
    if (!currentFolder || !photo?.src) return
    try {
      await api.patch(`/career-gallery/${currentFolder.id}/cover`, { cover_image: photo.src })
      showToast(`Cover photo updated for "${currentFolder.title}"`, 'success')
      await fetchEvents()
    } catch (error) {
      console.error('Set cover error:', error)
      showToast('Failed to set cover photo', 'error')
    }
  }

  const handleUpdatePhoto = async (e) => {
    e.preventDefault()
    try {
      setIsSubmitting(true)
      await api.put(`/career-gallery/photos/${editingPhoto.id}`, {
        title: editingPhoto.title,
        caption: editingPhoto.caption,
        tag: editingPhoto.tag
      })

      showToast('Photo updated successfully', 'success')
      setEditingPhoto(null)
      await fetchEvents()
    } catch (error) {
      console.error('Photo update error:', error)
      showToast('Failed to update photo', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const executeDelete = async () => {
    if (!deleteConfirm.id) return
    try {
      if (deleteConfirm.type === 'event') {
        await api.delete(`/career-gallery/${deleteConfirm.id}`)
        showToast('Folder and its contents deleted successfully', 'success')
        // If deleted folder is in current breadcrumb path, step back above it
        const idx = folderPathIds.indexOf(deleteConfirm.id)
        if (idx !== -1) {
          setFolderPathIds((prev) => prev.slice(0, idx))
        }
        await fetchEvents()
      } else if (deleteConfirm.type === 'photo') {
        await api.delete(`/career-gallery/photos/${deleteConfirm.id}`)
        showToast('Photo deleted successfully', 'success')
        await fetchEvents()
      }
      setDeleteConfirm({ open: false, type: 'event', id: null, title: '' })
    } catch (error) {
      console.error('Delete error:', error)
      showToast('Failed to delete item', 'error')
    }
  }

  return (
    <div className="admin-page-container relative min-h-screen bg-[#F8FAFC] dark:bg-[#07090E] overflow-hidden">
      <SEO title="Career Gallery | Admin Dashboard" noIndex />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">

        {/* Premium Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-6 bg-white/70 dark:bg-[#121622]/70 backdrop-blur-xl p-6 sm:p-8 rounded-[2rem] border border-slate-200/60 dark:border-white/10 shadow-xl shadow-slate-200/20 dark:shadow-none mt-6"
        >
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#F97316]/10 to-[#EA580C]/10 border border-[#F97316]/20 mb-3">
              <Sparkles size={14} className="text-[#F97316]" />
              <span className="text-xs font-mono font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#F97316] to-[#EA580C] uppercase tracking-widest">
                Culture &amp; Career Gallery
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
              {currentFolder ? currentFolder.title : <>Event <span className="font-light italic text-slate-400 dark:text-slate-500">Albums &amp; Folders</span></>}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1.5 font-medium max-w-2xl text-sm sm:text-base">
              {currentFolder
                ? 'Create sub-folders inside this album, set a cover photo for each folder, and upload photos inside any folder.'
                : 'Create event albums, organize nested sub-folders inside any album, and set custom cover photos for every folder.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {currentFolder && (
              <>
                <input
                  ref={quickUploadInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleQuickPhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => quickUploadInputRef.current?.click()}
                  disabled={quickUploading}
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl font-bold text-sm shadow-md hover:opacity-90 transition-all cursor-pointer"
                >
                  {quickUploading ? <Loader2 size={18} className="animate-spin" /> : <UploadCloud size={18} />}
                  <span>{quickUploading ? 'Uploading...' : 'Upload Photos Here'}</span>
                </button>
              </>
            )}

            <motion.button
              whileHover={{ scale: 1.03, translateY: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => openModal(null, currentFolder)}
              className="group relative inline-flex items-center gap-2.5 px-6 py-3.5 bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white rounded-2xl font-bold text-sm shadow-[0_0_30px_rgba(249,115,22,0.35)] hover:shadow-[0_0_45px_rgba(249,115,22,0.5)] transition-all duration-300 cursor-pointer"
            >
              {currentFolder ? <FolderPlus size={18} /> : <Plus size={18} />}
              <span>{currentFolder ? 'Create Sub-folder' : 'Create New Album'}</span>
            </motion.button>
          </div>
        </motion.div>

        {/* Breadcrumb Navigation Bar when inside any folder */}
        {currentFolder && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 bg-white/80 dark:bg-[#121622]/80 backdrop-blur-md px-4 sm:px-6 py-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10">
            <div className="flex items-center flex-wrap gap-1.5 text-sm font-semibold">
              <button
                type="button"
                onClick={() => navigateToBreadcrumb(breadcrumbTrail.length - 2)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-[#F97316]/10 hover:text-[#F97316] transition-colors mr-1 cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={() => navigateToBreadcrumb(-1)}
                className="px-2 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#F97316] transition-colors cursor-pointer"
              >
                All Albums
              </button>

              {breadcrumbTrail.map((crumb, idx) => {
                const isLast = idx === breadcrumbTrail.length - 1
                return (
                  <React.Fragment key={crumb.id}>
                    <ChevronRight size={14} className="text-slate-400 shrink-0" />
                    <button
                      type="button"
                      onClick={() => !isLast && navigateToBreadcrumb(idx)}
                      className={`px-2 py-1 rounded-lg truncate max-w-[200px] ${
                        isLast
                          ? 'text-[#F97316] font-bold cursor-default'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#F97316] cursor-pointer'
                      }`}
                    >
                      {crumb.title}
                    </button>
                  </React.Fragment>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openModal(currentFolder)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-[#F97316]/15 hover:text-[#F97316] text-xs font-bold transition-colors cursor-pointer"
              >
                <Edit2 size={13} />
                <span>Edit Folder &amp; Cover</span>
              </button>
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toastMessage.text && (
          <div
            className={`mb-6 flex items-center gap-3 px-4 py-3.5 rounded-xl border text-base font-medium transition-all ${
              toastMessage.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <CheckCircle className="w-5 h-5 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        )}

        {loading ? (
          <div className="mt-8">
            <LoadingSkeleton type="grid" count={4} />
          </div>
        ) : !currentFolder && displayedFolders.length === 0 ? (
          <EmptyState
            title="No Gallery Albums Found"
            description="Create your first album folder, add sub-folders inside it, and upload photos."
            actionLabel="Create Album"
            onAction={() => openModal()}
          />
        ) : (
          <div className="space-y-10 mt-6">

            {/* ── FOLDERS / SUB-FOLDERS GRID ── */}
            {(displayedFolders.length > 0 || currentFolder) && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Folder size={18} className="text-[#F97316]" />
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {currentFolder ? `Sub-folders in "${currentFolder.title}" (${displayedFolders.length})` : `Albums (${displayedFolders.length})`}
                    </h2>
                  </div>
                </div>

                {displayedFolders.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {displayedFolders.map((folder, index) => (
                      <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.04 }}
                        key={folder.id}
                        onClick={() => openFolder(folder)}
                        className="group flex flex-col bg-white/80 dark:bg-[#121622]/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 rounded-[1.75rem] overflow-hidden hover:border-[#F97316]/60 transition-all duration-300 hover:shadow-[0_18px_35px_-15px_rgba(249,115,22,0.2)] hover:-translate-y-1 cursor-pointer"
                      >
                        <div className="relative h-52 w-full bg-slate-100 dark:bg-[#07090E] overflow-hidden">
                          <img
                            src={folder.cover_image || folder.cover || '/pk2.jpeg'}
                            alt={folder.title}
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            onError={(e) => {
                              e.currentTarget.onerror = null
                              e.currentTarget.src = '/pk2.jpeg'
                            }}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                          {/* Top Left Folder Badge */}
                          <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
                            <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-white text-[11px] font-mono font-bold flex items-center gap-1.5 border border-white/15">
                              <Folder size={12} className="text-[#F97316]" />
                              <span>{folder.subfolderCount || 0} Folders</span>
                            </span>
                          </div>

                          {/* Top Right Actions */}
                          <div
                            className="absolute top-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-all duration-200 z-20"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => openModal(null, folder)}
                              className="p-2 rounded-xl bg-black/60 backdrop-blur-md text-white hover:bg-[#F97316] transition-colors shadow-lg cursor-pointer"
                              title="Add Sub-folder Inside"
                            >
                              <FolderPlus size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal(folder)}
                              className="p-2 rounded-xl bg-black/60 backdrop-blur-md text-white hover:bg-[#F97316] transition-colors shadow-lg cursor-pointer"
                              title="Edit Folder & Cover Photo"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirm({ open: true, type: 'event', id: folder.id, title: folder.title })}
                              className="p-2 rounded-xl bg-black/60 backdrop-blur-md text-white hover:bg-rose-500 transition-colors shadow-lg cursor-pointer"
                              title="Delete Folder"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          {/* Bottom Stats */}
                          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between z-10">
                            <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-white text-xs font-mono font-bold flex items-center gap-1.5 border border-white/15">
                              <ImageIcon size={13} className="text-[#F97316]" />
                              <span>{folder.photoCount || 0} Photos</span>
                            </span>
                            {folder.cover_image && (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/80 text-white text-[10px] font-bold uppercase tracking-wider">
                                Custom Cover
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-5 flex-1 flex flex-col justify-between">
                          <div>
                            <h3 className="font-extrabold text-lg text-slate-900 dark:text-white tracking-tight leading-snug mb-1 group-hover:text-[#F97316] transition-colors">
                              {folder.title}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                              {folder.desc || folder.description || 'Click to open folder, add sub-folders or upload photos.'}
                            </p>
                          </div>

                          <div className="pt-4 mt-4 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs font-bold text-[#F97316]">
                            <span>Open Folder</span>
                            <ChevronRight size={15} className="group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-6 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white/40 dark:bg-white/[0.02]">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F97316]/10 text-[#F97316] flex items-center justify-center">
                        <FolderPlus size={20} />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white text-sm">No sub-folders in "{currentFolder.title}" yet</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Create sub-folders inside this folder to organize photos by team, day, or activity.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openModal(null, currentFolder)}
                      className="px-4 py-2.5 rounded-xl bg-[#F97316] text-white text-xs font-bold hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
                    >
                      + Create Sub-folder
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── PHOTOS INSIDE CURRENT FOLDER ── */}
            {currentFolder && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Images size={18} className="text-[#F97316]" />
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                      Photos in "{currentFolder.title}" ({displayedPhotos.length})
                    </h2>
                  </div>
                </div>

                {displayedPhotos.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {displayedPhotos.map((photo, index) => {
                      const isCurrentCover = currentFolder.cover_image && currentFolder.cover_image === photo.src
                      return (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: Math.min(index * 0.02, 0.2) }}
                          key={photo.id || index}
                          className="group relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-black/40 shadow-sm hover:shadow-xl hover:border-[#F97316]/60 transition-all duration-300"
                        >
                          <img
                            src={photo.src}
                            alt={photo.title || `Photo ${index + 1}`}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.onerror = null
                              e.currentTarget.src = '/pk2.jpeg'
                            }}
                          />

                          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

                          {isCurrentCover && (
                            <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 shadow">
                              <Star size={10} className="fill-current" />
                              Cover
                            </span>
                          )}

                          <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-all duration-200 z-10">
                            <button
                              type="button"
                              onClick={() => handleSetAsFolderCover(photo)}
                              className={`p-2 backdrop-blur-md rounded-xl text-white shadow-lg transition-colors cursor-pointer ${
                                isCurrentCover ? 'bg-emerald-500' : 'bg-black/50 hover:bg-[#F97316]'
                              }`}
                              title="Set as Folder Cover Photo"
                            >
                              <Star size={13} className={isCurrentCover ? 'fill-current' : ''} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPhoto(photo)}
                              className="p-2 bg-black/50 backdrop-blur-md rounded-xl text-white hover:bg-[#F97316] shadow-lg transition-colors cursor-pointer"
                              title="Edit Details"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteConfirm({
                                  open: true,
                                  type: 'photo',
                                  id: photo.id,
                                  title: photo.title || `Photo #${index + 1}`
                                })
                              }
                              className="p-2 bg-black/50 backdrop-blur-md rounded-xl text-white hover:bg-rose-500 shadow-lg transition-colors cursor-pointer"
                              title="Delete Photo"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>

                          <div className="absolute bottom-0 left-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-all duration-200 z-10">
                            {photo.title && (
                              <h4 className="text-white text-xs font-bold truncate drop-shadow">{photo.title}</h4>
                            )}
                            {photo.caption && (
                              <p className="text-white/80 text-[10px] line-clamp-1 mt-0.5">{photo.caption}</p>
                            )}
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                ) : (
                  <EmptyState
                    title={`No Photos Directly in "${currentFolder.title}"`}
                    description="Upload photos directly into this folder or organize them inside sub-folders above."
                    actionLabel="Upload Photos Here"
                    onAction={() => quickUploadInputRef.current?.click()}
                  />
                )}
              </div>
            )}

          </div>
        )}

        {/* Create / Edit Folder Modal */}
        {isModalOpen && createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xl">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="w-full max-w-4xl bg-white/95 dark:bg-[#121622]/95 backdrop-blur-2xl rounded-[2rem] shadow-2xl shadow-black/50 border border-slate-200/50 dark:border-white/10 flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between p-6 sm:px-8 sm:py-5 border-b border-slate-200/50 dark:border-white/10 bg-white/50 dark:bg-black/20">
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                    {selectedEvent
                      ? `Edit Folder: ${selectedEvent.title}`
                      : modalParentFolder
                      ? `Create Sub-folder inside "${modalParentFolder.title}"`
                      : 'Create New Event Album'}
                  </h2>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    Set folder details, upload a custom cover photo, and optionally add photos right away.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  className="p-2.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <form id="event-form" onSubmit={handleSubmit} className="p-6 sm:px-8 sm:py-6 space-y-5 max-h-[72vh] overflow-y-auto custom-scrollbar">
                {/* Cover Photo Uploader */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10">
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Folder Cover Photo
                    </label>
                    {coverPreview && (
                      <button
                        type="button"
                        onClick={clearCoverPhoto}
                        className="text-xs font-bold text-rose-500 hover:underline cursor-pointer"
                      >
                        Remove Cover
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative w-full sm:w-44 h-28 rounded-xl overflow-hidden bg-slate-200 dark:bg-white/5 border border-slate-300 dark:border-white/10 shrink-0 flex items-center justify-center">
                      {coverPreview ? (
                        <img
                          src={coverPreview}
                          alt="Folder cover preview"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = '/pk2.jpeg'
                          }}
                        />
                      ) : (
                        <div className="text-center p-2 text-slate-400">
                          <ImageIcon size={24} className="mx-auto mb-1 opacity-60" />
                          <span className="text-[11px]">No custom cover</span>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-2.5">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F97316] text-white text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer shadow-sm">
                        <UploadCloud size={15} />
                        <span>{coverPreview ? 'Change Cover Photo' : 'Upload Cover Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleCoverFileSelect}
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        name="cover_image"
                        value={formData.cover_image}
                        onChange={(e) => {
                          setCoverFile(null)
                          setCoverPreview(e.target.value)
                          handleInputChange(e)
                        }}
                        placeholder="Or paste cover image URL (e.g. /uploads/images/...)"
                        className="w-full bg-white dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#F97316]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Folder Title *
                    </label>
                    <input
                      type="text"
                      name="title"
                      value={formData.title}
                      onChange={handleInputChange}
                      required
                      placeholder={modalParentFolder ? 'e.g. Stage Performances, Award Winners' : 'e.g. Annual Summit, Diwali'}
                      className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#F97316]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Category
                    </label>
                    <input
                      type="text"
                      name="category"
                      value={formData.category}
                      onChange={handleInputChange}
                      placeholder="e.g. RnR, Team Life, Festival"
                      className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#F97316]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Theme Accent Color
                    </label>
                    <div className="flex gap-3 items-center">
                      <div className="relative w-12 h-11 rounded-xl overflow-hidden shadow-sm border border-slate-200 dark:border-white/10 cursor-pointer">
                        <input
                          type="color"
                          name="color"
                          value={formData.color}
                          onChange={handleInputChange}
                          className="absolute inset-[-10px] w-20 h-20 cursor-pointer"
                        />
                      </div>
                      <input
                        type="text"
                        value={formData.color}
                        readOnly
                        className="flex-1 bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-2xl px-4 py-3 text-slate-900 dark:text-white font-mono uppercase focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Search Tag
                    </label>
                    <input
                      type="text"
                      name="tag"
                      value={formData.tag}
                      onChange={handleInputChange}
                      placeholder="e.g. Celebration, Leadership"
                      className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#F97316]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Quarter / Date
                    </label>
                    <input
                      type="text"
                      name="quarter"
                      value={formData.quarter}
                      onChange={handleInputChange}
                      placeholder="e.g. Q4 2026"
                      className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 font-mono focus:outline-none focus:border-[#F97316]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Description
                    </label>
                    <textarea
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      rows={2}
                      className="w-full bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#F97316]"
                      placeholder="Highlight the activities or memories in this folder..."
                    />
                  </div>
                </div>

                {/* Multi-Photo Upload Section */}
                <div className="pt-1">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Add Photos to This Folder (Optional)
                    </label>
                    <span className="text-xs font-mono text-[#F97316] font-bold bg-[#F97316]/10 px-2.5 py-0.5 rounded-md border border-[#F97316]/20">
                      {selectedFiles.length} selected
                    </span>
                  </div>

                  <div className="relative group overflow-hidden border-2 border-dashed border-slate-300 dark:border-white/20 hover:border-[#F97316] rounded-2xl p-6 transition-all bg-slate-50/50 dark:bg-white/5 text-center cursor-pointer">
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleFileSelect}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />
                    <UploadCloud className="w-8 h-8 text-[#F97316] mx-auto mb-2" />
                    <p className="text-slate-900 dark:text-white text-sm font-bold">Click or drop photos to upload into this folder</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">JPG, PNG, WEBP, GIF (Max 20MB each)</p>
                  </div>

                  {previewUrls.length > 0 && (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-3 mt-4">
                      {previewUrls.map((url, index) => (
                        <div key={index} className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 group">
                          <img src={url} alt={`Preview ${index}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => removeFile(index)}
                            className="absolute top-1.5 right-1.5 p-1.5 bg-rose-500 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity shadow cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </form>

              <div className="p-5 sm:px-8 border-t border-slate-200/50 dark:border-white/10 bg-slate-50/50 dark:bg-black/20 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-6 py-2.5 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="event-form"
                  disabled={isSubmitting}
                  className="px-7 py-2.5 rounded-xl font-bold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:opacity-95 shadow-lg transition-all flex items-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    <span>{selectedEvent ? 'Save Changes' : modalParentFolder ? 'Create Sub-folder' : 'Create Album'}</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>,
          document.body
        )}

        {/* Edit Single Photo Modal */}
        {editingPhoto && createPortal(
          <div className="admin-modal-backdrop" style={{ zIndex: 110 }}>
            <div className="admin-modal-content max-w-md">
              <div className="flex items-center justify-between p-5 border-b border-[var(--admin-border)]">
                <h3 className="text-base font-bold text-text-primary">Edit Photo Metadata</h3>
                <button onClick={() => setEditingPhoto(null)} className="admin-btn-icon">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-background dark:bg-black/10 border border-[var(--admin-border)]">
                  <img src={editingPhoto.src} alt="Editing preview" className="w-full h-full object-contain" />
                </div>

                <form id="photo-form" onSubmit={handleUpdatePhoto} className="space-y-3">
                  <div>
                    <label className="block text-sm font-semibold uppercase tracking-wider text-text-muted mb-1">
                      Photo Title
                    </label>
                    <input
                      type="text"
                      value={editingPhoto.title || ''}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, title: e.target.value })}
                      placeholder="e.g. Leadership Keynote"
                      className="admin-input text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold uppercase tracking-wider text-text-muted mb-1">
                      Caption
                    </label>
                    <textarea
                      value={editingPhoto.caption || ''}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, caption: e.target.value })}
                      rows={2}
                      placeholder="Brief description of the moment..."
                      className="admin-textarea text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold uppercase tracking-wider text-text-muted mb-1">
                      Tag
                    </label>
                    <input
                      type="text"
                      value={editingPhoto.tag || ''}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, tag: e.target.value })}
                      placeholder="e.g. Keynote, Awards"
                      className="admin-input text-sm"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-[var(--admin-border)]">
                    <button
                      type="button"
                      onClick={() => setEditingPhoto(null)}
                      className="admin-btn-secondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="admin-btn-primary flex items-center gap-2"
                    >
                      {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      Save Photo
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Delete Confirmation Modal */}
        {deleteConfirm.open && createPortal(
          <ConfirmModal
            isOpen={deleteConfirm.open}
            title={deleteConfirm.type === 'event' ? 'Delete Folder' : 'Delete Photo'}
            message={
              deleteConfirm.type === 'event'
                ? `Are you sure you want to delete "${deleteConfirm.title}" and all sub-folders/photos inside it? This action cannot be undone.`
                : `Are you sure you want to delete "${deleteConfirm.title}"? This action cannot be undone.`
            }
            confirmLabel="Delete"
            variant="danger"
            onConfirm={executeDelete}
            onCancel={() => setDeleteConfirm({ open: false, type: 'event', id: null, title: '' })}
          />,
          document.body
        )}
      </div>
    </div>
  )
}
