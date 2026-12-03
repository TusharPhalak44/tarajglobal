import React from 'react'
import { useLocation } from 'react-router-dom'

class ErrorBoundaryInner extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, prevResetKey: props.resetKey }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.prevResetKey) {
      return {
        hasError: false,
        error: null,
        prevResetKey: props.resetKey,
      }
    }
    return null
  }

  componentDidCatch(error, errorInfo) {
    console.error('[RouteErrorBoundary] Uncaught UI error:', error, errorInfo)
  }

  handleReload = () => {
    window.location.reload()
  }

  handleGoHome = () => {
    window.location.assign('/')
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-text-primary px-6 py-16">
          <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#0A0F1A]/90 p-8 text-center shadow-2xl">
            <h1 className="text-xl font-bold text-white mb-2">
              Unable to load this view
            </h1>
            <p className="text-sm text-slate-300 mb-6 leading-relaxed">
              A navigation or asset loading error occurred. Reloading will restore the latest version of this page.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#FF6D00] text-white text-sm font-semibold hover:bg-[#e86200] transition-colors cursor-pointer"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/15 bg-white/5 text-white text-sm font-semibold hover:bg-white/10 transition-colors cursor-pointer"
              >
                Go to Home
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export function RouteErrorBoundary({ children }) {
  const location = useLocation()
  return (
    <ErrorBoundaryInner resetKey={`${location.pathname}${location.search}${location.hash}`}>
      {children}
    </ErrorBoundaryInner>
  )
}

export default RouteErrorBoundary
