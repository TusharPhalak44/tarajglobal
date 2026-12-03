import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import PremiumNavbar from '@components/layout/PremiumNavbar'
import Footer from '@components/layout/Footer'
import Breadcrumb from '@components/layout/Breadcrumb'
// import ChatBot from '@components/chatbot/ChatBot' // Temporarily disabled
import { ScrollProgress } from '@components/animations'
import { NextFix, RecoveryTracker } from '@components/recovery/Recovery'

const RouteFallback = () => (
  <div className="w-full min-h-[70vh] flex flex-col items-center justify-center bg-background">
    <div className="w-10 h-10 border-4 border-border border-t-[#00A6FF] rounded-full animate-spin mb-3" />
    <div className="text-text-secondary text-xs font-medium tracking-widest uppercase">Loading...</div>
  </div>
)

function MainLayout() {
  const { pathname } = useLocation()
  // Show NextFix section ("Your Revenue Roadmap is Fully Engineered") only on the main services page (/services)
  const showNextFix = pathname === '/services' || pathname === '/services/'

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ScrollProgress />
      <PremiumNavbar />
      <RecoveryTracker />
      <main className="flex-1">
        <Breadcrumb />
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
        {showNextFix && <NextFix />}
      </main>
      <Footer />
      {/* ChatBot temporarily disabled */}
      {/* <ChatBot /> */}
    </div>
  )
}

export default MainLayout
