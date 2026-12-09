import { Radar } from 'lucide-react'
import { useEffect, useState } from 'react'

import { CaptureCatcher } from './components/Capture'
import { JobDialog } from './components/Job'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/Toast'
import { Button } from './components/ui'
import { AppProvider, useApp } from './lib/app'
import { I18nProvider, useI18n } from './lib/i18n'
import { useLocation, useQueryParam } from './lib/router'
import type { Job } from './lib/types'
import { Dashboard } from './pages/Dashboard'
import { JobsPage } from './pages/JobsPage'
import { MonitoringPage } from './pages/MonitoringPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { SettingsPage } from './pages/SettingsPage'
import { SourcesPage } from './pages/SourcesPage'

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas">
      <div className="loader-pulse flex flex-col items-center gap-3 text-muted">
        <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-navy text-white dark:text-[#0b1220]">
          <Radar size={22} />
        </span>
        <span className="text-sm">GovJob Radar MK</span>
      </div>
    </div>
  )
}

function Routes() {
  const { state } = useApp()
  const { t } = useI18n()
  const { path } = useLocation()
  const jobParam = useQueryParam('job')
  const [selected, setSelected] = useState<Job | null>(null)

  // Deep link from a notification (?job=<id>) or a saved entry.
  useEffect(() => {
    if (!jobParam || !state.ready) return
    const found = state.jobs.find((job) => job.id === jobParam)
    if (found) setSelected(found)
  }, [jobParam, state.ready, state.jobs])

  useEffect(() => {
    if (selected && !state.jobs.some((job) => job.id === selected.id)) setSelected(null)
  }, [selected, state.jobs])

  if (!state.ready) return <Loading />

  let page: React.ReactNode
  switch (path) {
    case '/jobs':
      page = <JobsPage mode="all" onOpen={setSelected} />
      break
    case '/public':
      page = <JobsPage mode="public" onOpen={setSelected} />
      break
    case '/internal':
      page = <JobsPage mode="internal" onOpen={setSelected} />
      break
    case '/saved':
      page = <JobsPage mode="saved" onOpen={setSelected} />
      break
    case '/expiring':
      page = <JobsPage mode="expiring" onOpen={setSelected} />
      break
    case '/institutions':
      page = <SourcesPage />
      break
    case '/monitoring':
      page = <MonitoringPage />
      break
    case '/notifications':
      page = <NotificationsPage />
      break
    case '/settings':
      page = <SettingsPage />
      break
    case '/':
      page = <Dashboard onOpen={setSelected} />
      break
    default:
      page = (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface px-6 py-16 text-center">
          <p className="font-display text-xl font-semibold text-ink">404</p>
          <p className="mt-1 text-sm text-muted">{t('search.noResults')}</p>
          <a href="/" className="mt-4">
            <Button variant="primary">{t('nav.dashboard')}</Button>
          </a>
        </div>
      )
  }

  return (
    <Layout>
      {page}
      <JobDialog job={selected} onClose={() => setSelected(null)} />
      <CaptureCatcher />
    </Layout>
  )
}

export function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AppProvider>
          <Routes />
        </AppProvider>
      </ToastProvider>
    </I18nProvider>
  )
}
