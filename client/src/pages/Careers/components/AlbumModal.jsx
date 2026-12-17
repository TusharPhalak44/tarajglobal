import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  ChevronLeft,
  ChevronRight,
  Grid,
  ArrowLeft,
  Camera,
  Folder,
  Images
} from 'lucide-react'

const FALLBACK_CULTURE_PHOTOS = [
  '/pk2.jpeg',
  '/pk.jpeg',
  '/pk3.jpeg',
  '/pk4.jpeg',
  '/pk5.jpeg',
  '/pk6.jpeg'
]

const getSafeFallbackPhoto = (idx = 0) => {
  return FALLBACK_CULTURE_PHOTOS[Math.abs(idx) % FALLBACK_CULTURE_PHOTOS.length]
}

export const AlbumModal = ({ album, initialPhotoIndex = null, onClose }) => {
  const [folderStack, setFolderStack] = useState([])
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(initialPhotoIndex)
  const scrollContainerRef = useRef(null)
  const touchStartXRef = useRef(null)
  const lastWheelTimeRef = useRef(0)

  // Reset folder stack whenever root album changes
  useEffect(() => {
    if (album) {
      setFolderStack([album])
      setSelectedPhotoIndex(initialPhotoIndex)
    } else {
      setFolderStack([])
      setSelectedPhotoIndex(null)
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0
    }
  }, [album, initialPhotoIndex])

  const activeFolder =
    folderStack.length > 0 ? folderStack[folderStack.length - 1] : album

  const subfolders = Array.isArray(activeFolder?.subfolders)
    ? activeFolder.subfolders
    : []

  const directPhotos = Array.isArray(activeFolder?.photos)
    ? activeFolder.photos
    : []

  // Only synthesize a cover fallback photo if this folder has neither photos nor subfolders
  const photos =
    directPhotos.length > 0
      ? directPhotos
      : subfolders.length === 0 && activeFolder
      ? [
          {
            id: `${activeFolder.id || 'album'}-cover`,
            src: activeFolder.cover_image || activeFolder.cover || activeFolder.src || '/pk2.jpeg',
            title: activeFolder.title || 'Life at Taraj Global',
            caption: activeFolder.desc || activeFolder.description || 'Moments and memories at Taraj Global',
            tag: activeFolder.category || activeFolder.tag || 'Culture',
            date: activeFolder.quarter || ''
          }
        ]
      : []

  const openSubfolder = (sub) => {
    setSelectedPhotoIndex(null)
    setFolderStack((prev) => [...prev, sub])
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0
    }
  }

  const handleBack = () => {
    if (selectedPhotoIndex !== null) {
      if (initialPhotoIndex !== null && folderStack.length <= 1) {
        onClose()
      } else {
        setSelectedPhotoIndex(null)
      }
      return
    }
    if (folderStack.length > 1) {
      setFolderStack((prev) => prev.slice(0, -1))
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0
      }
    } else {
      onClose()
    }
  }

  const jumpToBreadcrumb = (index) => {
    setSelectedPhotoIndex(null)
    setFolderStack((prev) => prev.slice(0, index + 1))
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0
    }
  }

  const handleImageError = (e, index = 0) => {
    e.currentTarget.onerror = null
    const fallbackSrc = getSafeFallbackPhoto(index)
    if (e.currentTarget.src !== fallbackSrc) {
      e.currentTarget.src = fallbackSrc
    }
  }

  // Mouse wheel navigation in fullscreen lightbox
  const handleModalWheel = (e) => {
    if (selectedPhotoIndex !== null && photos.length > 1) {
      const now = Date.now()
      if (now - lastWheelTimeRef.current > 180) {
        lastWheelTimeRef.current = now
        if (e.deltaY > 15) {
          setSelectedPhotoIndex((prev) => (prev + 1) % photos.length)
        } else if (e.deltaY < -15) {
          setSelectedPhotoIndex((prev) => (prev - 1 + photos.length) % photos.length)
        }
      }
    }
  }

  // Touch swipe navigation on mobile in fullscreen viewer
  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null
  }

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null || photos.length <= 1) return
    const endX = e.changedTouches?.[0]?.clientX ?? null
    if (endX === null) return
    const diff = endX - touchStartXRef.current
    touchStartXRef.current = null
    if (Math.abs(diff) > 45) {
      if (diff < 0) {
        setSelectedPhotoIndex((prev) => (prev + 1) % photos.length)
      } else {
        setSelectedPhotoIndex((prev) => (prev - 1 + photos.length) % photos.length)
      }
    }
  }

  // Keyboard navigation
  useEffect(() => {
    if (!album) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleBack()
      }
      if (selectedPhotoIndex !== null && photos.length > 0) {
        if (e.key === 'ArrowRight') {
          setSelectedPhotoIndex((prev) => (prev + 1) % photos.length)
        }
        if (e.key === 'ArrowLeft') {
          setSelectedPhotoIndex((prev) => (prev - 1 + photos.length) % photos.length)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  // Prevent background body scrolling when modal is open
  useEffect(() => {
    if (!album) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow || 'unset'
    }
  }, [album])

  if (!album || !activeFolder) return null

  const currentPhoto =
    selectedPhotoIndex !== null ? photos[selectedPhotoIndex] : null

  return (
    <>
      <style>{`
        .hide-modal-scrollbar::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        .hide-modal-scrollbar {
          -ms-overflow-style: none !important;
          scrollbar-width: none !important;
        }
      `}</style>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-[999] bg-white dark:bg-[#0E1117] flex flex-col overflow-hidden text-slate-900 dark:text-white select-none"
        onWheel={handleModalWheel}
      >
        {/* ── GOOGLE PHOTOS STYLE TOP APP BAR ── */}
        <div className="shrink-0 z-20 px-3 sm:px-6 py-3 border-b border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-[#131720]/95 backdrop-blur-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="w-10 h-10 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors shrink-0 cursor-pointer"
              aria-label={folderStack.length > 1 ? 'Back to parent folder' : 'Close album'}
            >
              <ArrowLeft size={20} />
            </button>

            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                {activeFolder.title}
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 overflow-x-auto hide-modal-scrollbar">
                {folderStack.map((crumb, idx) => {
                  const isLast = idx === folderStack.length - 1
                  return (
                    <React.Fragment key={crumb.id || idx}>
                      {idx > 0 && <ChevronRight size={12} className="shrink-0 opacity-60" />}
                      <button
                        type="button"
                        onClick={() => !isLast && jumpToBreadcrumb(idx)}
                        className={`truncate max-w-[140px] ${
                          isLast
                            ? 'font-semibold text-[#00A6FF] cursor-default'
                            : 'hover:text-slate-900 dark:hover:text-white cursor-pointer'
                        }`}
                      >
                        {crumb.title}
                      </button>
                    </React.Fragment>
                  )
                })}
                <span className="opacity-50 mx-1">·</span>
                <span className="shrink-0">
                  {subfolders.length > 0
                    ? `${subfolders.length} ${subfolders.length === 1 ? 'folder' : 'folders'} · ${activeFolder.photoCount ?? photos.length} items`
                    : `${photos.length} ${photos.length === 1 ? 'item' : 'items'}`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label="Close gallery"
          >
            <X size={18} />
          </button>
        </div>

        {/* ── SCROLLABLE GOOGLE PHOTOS CONTENT ── */}
        <div
          ref={scrollContainerRef}
          tabIndex={0}
          className="flex-1 w-full overflow-y-auto overflow-x-hidden hide-modal-scrollbar focus:outline-none"
          style={{ WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}
        >
          <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">

            {/* Album / Folder Description if present */}
            {(activeFolder.desc || activeFolder.description) && (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                {activeFolder.desc || activeFolder.description}
              </p>
            )}

            {/* ── SUB-FOLDERS SECTION (GOOGLE PHOTOS ALBUM CARDS) ── */}
            {subfolders.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Folder size={16} className="text-[#00A6FF]" />
                  <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Folders ({subfolders.length})
                  </h3>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {subfolders.map((sub, sIdx) => {
                    const subCover = sub.cover_image || sub.cover || sub.src || getSafeFallbackPhoto(sIdx)
                    return (
                      <motion.button
                        key={sub.id || sIdx}
                        type="button"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: Math.min(sIdx * 0.03, 0.2) }}
                        onClick={() => openSubfolder(sub)}
                        className="group text-left cursor-pointer focus:outline-none"
                      >
                        <div className="relative aspect-square sm:aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 dark:border-white/10 shadow-sm group-hover:shadow-lg transition-all duration-300">
                          <img
                            src={subCover}
                            alt=""
                            aria-hidden="true"
                            className="absolute inset-0 w-full h-full object-cover blur-xl scale-110 opacity-55 pointer-events-none"
                            onError={(e) => { e.currentTarget.style.display = 'none' }}
                          />
                          <img
                            src={subCover}
                            alt={sub.title}
                            loading="lazy"
                            className="relative z-0 w-full h-full object-contain transition-transform duration-500 group-hover:scale-105"
                            onError={(e) => handleImageError(e, sIdx)}
                          />
                          {sub.subfolderCount > 0 && (
                            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white text-[10px] font-semibold flex items-center gap-1">
                              <Folder size={10} />
                              {sub.subfolderCount}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 px-0.5">
                          <h4 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate group-hover:text-[#00A6FF] transition-colors">
                            {sub.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {sub.subfolderCount > 0
                              ? `${sub.subfolderCount} folders · ${sub.photoCount || 0} items`
                              : `${sub.photoCount || 0} items`}
                          </p>
                        </div>
                      </motion.button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* ── PHOTOS GRID (GOOGLE PHOTOS MOBILE 3-COL / DESKTOP 5-COL SQUARE GRID) ── */}
            {photos.length > 0 && (
              <div>
                {subfolders.length > 0 && (
                  <div className="flex items-center gap-2 mb-3">
                    <Images size={16} className="text-[#00A6FF]" />
                    <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Photos ({photos.length})
                    </h3>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {photos.map((photo, idx) => (
                    <motion.div
                      key={photo.id || idx}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.015, 0.2) }}
                      onClick={() => setSelectedPhotoIndex(idx)}
                      className="group relative aspect-[4/3] w-full rounded-xl overflow-hidden cursor-pointer bg-slate-900 border border-slate-200/60 dark:border-white/10"
                    >
                      <img
                        src={photo.src || getSafeFallbackPhoto(idx)}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover blur-xl scale-110 opacity-50 pointer-events-none"
                        onError={(e) => { e.currentTarget.style.display = 'none' }}
                      />
                      <img
                        src={photo.src || getSafeFallbackPhoto(idx)}
                        alt={photo.title || `Photo ${idx + 1}`}
                        loading="lazy"
                        draggable={false}
                        className="relative z-0 w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.04] select-none"
                        onError={(e) => handleImageError(e, idx)}
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors pointer-events-none" />
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {/* Empty Folder State */}
            {subfolders.length === 0 && photos.length === 0 && (
              <div className="py-16 text-center text-slate-500 dark:text-slate-400">
                <Camera size={36} className="mx-auto mb-3 opacity-40" />
                <p className="text-sm font-medium">No photos in this folder yet.</p>
              </div>
            )}
          </div>
        </div>

        {/* ── GOOGLE PHOTOS FULLSCREEN LIGHTBOX VIEWER (TOUCH SWIPE + WHEEL + KEYS) ── */}
        <AnimatePresence>
          {currentPhoto && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[1000] bg-black text-white flex flex-col justify-between p-3 sm:p-5"
              onClick={handleBack}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {/* Top Viewer Bar */}
              <div
                className="flex items-center justify-between gap-4 z-20"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Back"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <span className="text-xs sm:text-sm font-medium text-white/80 truncate">
                    {selectedPhotoIndex + 1} / {photos.length}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {initialPhotoIndex === null && (
                    <button
                      type="button"
                      onClick={() => setSelectedPhotoIndex(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
                    >
                      <Grid size={13} />
                      <span className="hidden sm:inline">Grid</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleBack}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    aria-label="Close viewer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Center Photo Stage */}
              <div
                className="relative flex-1 flex items-center justify-center my-2 sm:my-4 overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {photos.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPhotoIndex((selectedPhotoIndex - 1 + photos.length) % photos.length)
                    }
                    className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 border border-white/20 text-white items-center justify-center transition-all cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft size={22} />
                  </button>
                )}

                <motion.div
                  key={currentPhoto.id || selectedPhotoIndex}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.2 }}
                  className="max-h-[70vh] max-w-full flex items-center justify-center"
                >
                  <img
                    src={currentPhoto.src || getSafeFallbackPhoto(selectedPhotoIndex)}
                    alt={currentPhoto.title || 'Album photo'}
                    draggable={false}
                    className="max-h-[70vh] max-w-full w-auto object-contain rounded-lg select-none"
                    onError={(e) => handleImageError(e, selectedPhotoIndex)}
                  />
                </motion.div>

                {photos.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedPhotoIndex((selectedPhotoIndex + 1) % photos.length)}
                    className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 border border-white/20 text-white items-center justify-center transition-all cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight size={22} />
                  </button>
                )}
              </div>

              {/* Bottom Caption & Filmstrip */}
              <div
                className="z-20 bg-white/10 backdrop-blur-md p-2.5 sm:p-3.5 rounded-2xl border border-white/10 max-w-4xl mx-auto w-full"
                onClick={(e) => e.stopPropagation()}
              >
                {(currentPhoto.title || currentPhoto.caption || currentPhoto.date) && (
                  <div className="flex items-center justify-between gap-3 mb-2 px-1">
                    <div className="min-w-0">
                      {currentPhoto.title && (
                        <h4 className="text-xs sm:text-sm font-semibold text-white truncate">
                          {currentPhoto.title}
                        </h4>
                      )}
                      {currentPhoto.caption && (
                        <p className="text-[11px] text-white/70 line-clamp-1">{currentPhoto.caption}</p>
                      )}
                    </div>
                    {currentPhoto.date && (
                      <span className="text-[11px] text-white/60 shrink-0">{currentPhoto.date}</span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 hide-modal-scrollbar">
                  {photos.map((thumb, tIdx) => {
                    const isActive = tIdx === selectedPhotoIndex
                    return (
                      <button
                        key={thumb.id || tIdx}
                        type="button"
                        onClick={() => setSelectedPhotoIndex(tIdx)}
                        className={`relative shrink-0 w-11 h-11 sm:w-13 sm:h-11 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                          isActive ? 'border-[#00A6FF] scale-105' : 'border-transparent opacity-50 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={thumb.src || getSafeFallbackPhoto(tIdx)}
                          alt={thumb.title || 'Thumbnail'}
                          draggable={false}
                          className="w-full h-full object-cover select-none"
                          onError={(e) => handleImageError(e, tIdx)}
                        />
                      </button>
                    )
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </>
  )
}
