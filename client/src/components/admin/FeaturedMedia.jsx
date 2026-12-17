import React, { useState, useRef, useEffect } from 'react'
import { Upload, X, FileText, Image as ImageIcon, Video, File, Link, ChevronDown } from 'lucide-react'
import { adminAPI } from '@api'
import { mediaUrl, handleImageFallback, FALLBACK_IMAGE } from '@utils/media'

const FeaturedMedia = ({ value, onChange, onUploadingChange, disabled = false }) => {
  const [activeTab, setActiveTab] = useState('upload')
  const [mediaType, setMediaType] = useState('image') // image, video, pdf
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(value || '')
  const [fileName, setFileName] = useState('')
  const [fileSize, setFileSize] = useState('')
  const [isGifFile, setIsGifFile] = useState(false)
  const fileInputRef = useRef(null)
  const objectUrlRef = useRef(null)

  const revokeObjectPreview = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }

  useEffect(() => {
    return () => revokeObjectPreview()
  }, [])

  useEffect(() => {
    if (!uploading) {
      setPreviewUrl(value || '')
      setIsGifFile(isGifUrl(value))
    }
    if (value) {
      setMediaType(getMediaTypeFromUrl(value))
      if (!fileName && typeof value === 'string') {
        const cleanPath = value.split('?')[0].split('#')[0]
        const parts = cleanPath.split('/')
        setFileName(parts[parts.length - 1] || 'Featured Media')
      }
    }
  }, [value])

  const isGifUrl = (url) => {
    if (!url || typeof url !== 'string') return false
    if (/^data:image\/gif/i.test(url)) return true
    const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase()
    return cleanUrl.endsWith('.gif')
  }

  const getMediaTypeFromUrl = (url) => {
    if (!url || typeof url !== 'string') return 'image'
    if (/^data:image\//i.test(url)) return 'image'
    if (/^data:video\//i.test(url)) return 'video'
    if (/^data:application\/pdf/i.test(url)) return 'pdf'
    const cleanUrl = url.split('?')[0].split('#')[0]
    const extension = cleanUrl.split('.').pop().toLowerCase()
    if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(extension)) return 'image'
    if (['mp4', 'webm', 'mov'].includes(extension)) return 'video'
    if (extension === 'pdf') return 'pdf'
    return 'image'
  }

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
  }

  const getAcceptedTypes = () => {
    switch (mediaType) {
      case 'image':
        return 'image/jpeg,image/jpg,image/png,image/webp,image/gif,image/svg+xml,.gif'
      case 'video':
        return 'video/mp4,video/webm,video/quicktime'
      case 'pdf':
        return 'application/pdf'
      default:
        return ''
    }
  }

  const processSelectedFile = async (file) => {
    if (!file) return

    // Validate file type based on selected media type (check both MIME type and extension)
    const allowedTypes = {
      image: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/x-gif', 'image/svg+xml'],
      video: ['video/mp4', 'video/webm', 'video/quicktime'],
      pdf: ['application/pdf']
    }
    const allowedExtensions = {
      image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'],
      video: ['mp4', 'webm', 'mov'],
      pdf: ['pdf']
    }

    const fileMime = (file.type || '').toLowerCase()
    const fileExt = (file.name || '').split('.').pop().toLowerCase()
    const isAllowed = allowedTypes[mediaType].includes(fileMime) || allowedExtensions[mediaType].includes(fileExt)

    if (!isAllowed) {
      const typeNames = {
        image: 'JPG, PNG, WEBP, GIF, SVG',
        video: 'MP4, WEBM, MOV',
        pdf: 'PDF'
      }
      alert(`Invalid file type for ${mediaType}. Allowed: ${typeNames[mediaType]}`)
      return
    }

    // Validate file size (50MB)
    if (file.size > 50 * 1024 * 1024) {
      alert('File size exceeds 50MB limit')
      return
    }

    setFileName(file.name)
    setFileSize(formatFileSize(file.size))
    const isGif = fileMime === 'image/gif' || fileMime === 'image/x-gif' || fileExt === 'gif'
    setIsGifFile(isGif)

    // Create instant local object URL preview (preserves GIF animation without FileReader lag)
    revokeObjectPreview()
    if (mediaType === 'image' || mediaType === 'video') {
      const localPreview = URL.createObjectURL(file)
      objectUrlRef.current = localPreview
      setPreviewUrl(localPreview)
    }

    // Upload file
    setUploading(true)
    onUploadingChange?.(true)
    setUploadProgress(0)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await adminAPI.uploadMedia(formData, {
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total)
            setUploadProgress(progress)
          }
        }
      })

      const uploadedUrl = response.data.data.url
      revokeObjectPreview()
      setPreviewUrl(uploadedUrl)
      setIsGifFile(isGif || isGifUrl(uploadedUrl))
      onChange(uploadedUrl)
    } catch (error) {
      console.error('Upload failed:', error)
      const errorMsg = error.response?.data?.message || 'Failed to upload file. Please try again.'
      alert(errorMsg)
      revokeObjectPreview()
      setPreviewUrl(value || '')
      setFileName('')
      setFileSize('')
      setIsGifFile(isGifUrl(value))
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    } finally {
      setUploading(false)
      onUploadingChange?.(false)
      setUploadProgress(0)
    }
  }

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0]
    await processSelectedFile(file)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!disabled && !uploading) {
      setIsDragging(true)
    }
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (disabled || uploading) return
    const file = e.dataTransfer?.files?.[0]
    await processSelectedFile(file)
  }

  const handleUrlChange = (e) => {
    const url = e.target.value
    revokeObjectPreview()
    setPreviewUrl(url)
    setIsGifFile(isGifUrl(url))
    onChange(url)
  }

  const handleMediaTypeChange = (newType) => {
    revokeObjectPreview()
    setMediaType(newType)
    setPreviewUrl('')
    setFileName('')
    setFileSize('')
    setIsGifFile(false)
    onChange('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleRemove = () => {
    revokeObjectPreview()
    setPreviewUrl('')
    setFileName('')
    setFileSize('')
    setIsGifFile(false)
    onChange('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const renderPreview = () => {
    if (!previewUrl) return null

    if (mediaType === 'image') {
      const srcUrl = /^(data:|blob:)/i.test(previewUrl) ? previewUrl : mediaUrl(previewUrl)
      return (
        <div className="relative rounded-lg overflow-hidden bg-background">
          <img
            src={srcUrl}
            alt="Preview"
            className="w-full h-48 object-contain rounded-lg bg-background"
            onError={(e) => handleImageFallback(e, FALLBACK_IMAGE)}
          />
          {(isGifFile || isGifUrl(previewUrl)) && (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase bg-black/75 text-white border border-white/20">
              GIF
            </span>
          )}
        </div>
      )
    }

    if (mediaType === 'video') {
      const srcUrl = /^(data:|blob:)/i.test(previewUrl) ? previewUrl : mediaUrl(previewUrl)
      return (
        <video
          src={srcUrl}
          controls
          className="w-full h-48 rounded-lg bg-background"
        />
      )
    }

    if (mediaType === 'pdf') {
      const srcUrl = /^(data:|blob:)/i.test(previewUrl) ? previewUrl : mediaUrl(previewUrl)
      return (
        <div className="w-full h-48 flex items-center justify-center rounded-lg bg-background border border-border">
          <div className="text-center">
            <File className="w-12 h-12 text-text-muted mx-auto mb-2" />
            <p className="text-base text-text-secondary">PDF Document</p>
            <a href={srcUrl} target="_blank" rel="noopener noreferrer" className="text-primary text-base hover:underline">
              Open PDF
            </a>
          </div>
        </div>
      )
    }

    return null
  }

  return (
    <div className="space-y-4">
      {/* Media Type Selector */}
      <div className="flex items-center gap-3 mb-4 w-full">
        <label className="text-sm font-bold text-[var(--admin-text-primary)] whitespace-nowrap">Media Type:</label>
        <div className="relative flex-1">
          <select
            value={mediaType}
            onChange={(e) => handleMediaTypeChange(e.target.value)}
            className="appearance-none w-full bg-background border border-border rounded-lg px-4 py-2 pr-10 text-sm text-text-primary focus:outline-none focus:border-primary cursor-pointer"
            disabled={disabled || uploading}
          >
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="pdf">PDF</option>
          </select>
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2 mb-4 w-full">
        <button
          type="button"
          onClick={() => setActiveTab('upload')}
          className={`flex justify-center items-center gap-2 px-2 py-2.5 text-sm sm:text-base rounded-lg transition-colors ${activeTab === 'upload'
            ? 'bg-primary text-white shadow-sm'
            : 'bg-surface border border-border text-text-primary hover:bg-surface/80 hover:border-primary/50'
            }`}
          disabled={disabled}
        >
          <Upload className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Upload</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('url')}
          className={`flex justify-center items-center gap-2 px-2 py-2.5 text-sm sm:text-base rounded-lg transition-colors ${activeTab === 'url'
            ? 'bg-primary text-white shadow-sm'
            : 'bg-surface border border-border text-text-primary hover:bg-surface/80 hover:border-primary/50'
            }`}
          disabled={disabled}
        >
          <Link className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">URL</span>
        </button>
      </div>

      {/* Upload Tab */}
      {activeTab === 'upload' && (
        <div className="space-y-4">
          {!previewUrl ? (
            <div
              onClick={() => !disabled && !uploading && fileInputRef.current?.click()}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                isDragging ? 'border-primary bg-primary/5' : 'border-border'
              } ${disabled || uploading ? 'opacity-50 cursor-not-allowed' : 'hover:border-primary'}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={getAcceptedTypes()}
                onChange={handleFileSelect}
                className="hidden"
                disabled={disabled || uploading}
              />
              <Upload className="w-12 h-12 text-text-muted mx-auto mb-4" />
              <p className="text-text-primary font-medium mb-2">
                Upload {mediaType === 'image' ? 'Image / GIF' : mediaType === 'video' ? 'Video' : 'PDF'}
              </p>
              <p className="text-text-secondary text-base mb-4">
                Drag & Drop or Browse
              </p>
              <p className="text-text-muted text-sm">
                {mediaType === 'image' ? 'JPG, PNG, WEBP, GIF, SVG' : mediaType === 'video' ? 'MP4, WEBM, MOV' : 'PDF'} (Max 50MB)
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {renderPreview()}
              <div className="flex items-center justify-between p-3 bg-surface rounded-lg border border-border">
                <div>
                  <p className="text-base font-medium text-text-primary">{fileName || 'Uploaded file'}</p>
                  {fileSize && <p className="text-sm text-text-muted">{fileSize}</p>}
                </div>
                <button
                  type="button"
                  onClick={handleRemove}
                  className="p-2 text-error hover:bg-error/10 rounded-lg transition-colors"
                  disabled={disabled}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {uploading && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-base">
                <span className="text-text-secondary">Uploading...</span>
                <span className="text-text-primary">{uploadProgress}%</span>
              </div>
              <div className="w-full bg-background rounded-full h-2">
                <div
                  className="bg-primary h-2 rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* URL Tab */}
      {activeTab === 'url' && (
        <div className="space-y-4">
          <div className="relative">
            <Link className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
            <input
              type="text"
              value={previewUrl}
              onChange={handleUrlChange}
              placeholder={
                mediaType === 'pdf'
                  ? 'https://example.com/document.pdf'
                  : mediaType === 'video'
                  ? 'https://example.com/video.mp4'
                  : 'https://example.com/banner.gif or /uploads/media/banner.gif'
              }
              className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-text-primary focus:outline-none focus:border-primary"
              disabled={disabled}
            />
          </div>

          {previewUrl && (
            <div className="space-y-4">
              {renderPreview()}
              <button
                type="button"
                onClick={handleRemove}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-surface border border-border rounded-lg text-text-accent hover:bg-surface/80 transition-colors"
                disabled={disabled}
              >
                <X className="w-4 h-4" />
                Remove URL
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default FeaturedMedia
