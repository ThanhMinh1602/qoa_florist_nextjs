'use client'

import { MotionConfig } from 'framer-motion'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { CardsProvider } from './context/CardsContext'
import { DialogProvider } from './context/DialogContext'
import { SwrProvider } from './lib/swr'
import App from './App'

export default function LegacyApplication() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <SwrProvider>
          <DialogProvider>
            <AuthProvider>
              <CardsProvider>
                <App />
              </CardsProvider>
            </AuthProvider>
          </DialogProvider>
        </SwrProvider>
      </BrowserRouter>
    </MotionConfig>
  )
}
