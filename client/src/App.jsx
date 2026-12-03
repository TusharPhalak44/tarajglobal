import { BrowserRouter } from 'react-router-dom'
import AppRoutes from './routes/AppRoutes'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { RecoveryProvider } from './context/RecoveryContext'
import { CookieProvider } from './components/cookies/CookieContext'
import CookieBanner from './components/cookies/CookieBanner'
import CookieModal from './components/cookies/CookieModal'
import { SmoothScrollProvider } from './components/animations/SmoothScrollProvider'
import ScrollToTop from './components/common/ScrollToTop'
import PageTracker from './components/analytics/PageTracker'
import RouteErrorBoundary from './components/common/RouteErrorBoundary'

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CookieProvider>
          <BrowserRouter future={{ v7_relativeSplatPath: true }}>
            <ScrollToTop />
            <PageTracker />
            <SmoothScrollProvider>
              <RecoveryProvider>
                <RouteErrorBoundary>
                  <AppRoutes />
                </RouteErrorBoundary>
              </RecoveryProvider>
              <CookieBanner />
              <CookieModal />
            </SmoothScrollProvider>
          </BrowserRouter>
        </CookieProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
