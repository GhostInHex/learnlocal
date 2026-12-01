import { useEffect, useState } from 'react'
import {
  ArrowClockwise,
  CheckCircle, WarningCircle,
  Copy,
  WifiHigh,
} from '@phosphor-icons/react'
import Spinner from '../../components/Spinner'
import {
  getNetworkStatus, refreshNetworkStatus, getNetworkQrData, getNetworkQrUrl,
} from '../../api/client'

export default function ConnectView({ isMobile = false }) {
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [qrVersion, setQrVersion] = useState(() => Date.now())
  const [qrSrc, setQrSrc] = useState('')

  async function load({ refresh = false, quiet = false } = {}) {
    if (!quiet) {
      setError('')
      refresh ? setRefreshing(true) : setLoading(true)
    }
    try {
      const data = refresh ? await refreshNetworkStatus() : await getNetworkStatus()
      setStatus(data)
      const nextQrVersion = Date.now()
      setQrVersion(nextQrVersion)
      try {
        const qr = await getNetworkQrData(nextQrVersion)
        setQrSrc(qr.data_url)
      } catch (_) {
        setQrSrc(getNetworkQrUrl(nextQrVersion))
      }
    } catch (err) {
      if (!quiet) setError(err.message || 'We could not load the connection details.')
    } finally {
      if (!quiet) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }

  useEffect(() => {
    let active = true
    const safeLoad = async (options) => {
      if (!active) return
      await load(options)
    }
    safeLoad()
    const id = setInterval(() => safeLoad({ quiet: true }), 5000)
    return () => {
      active = false
      clearInterval(id)
    }
  }, [])

  const fallbackUrl = status?.connect_url || status?.server_url || 'http://192.168.137.1:8000'
  const url = fallbackUrl.endsWith('/') ? fallbackUrl : `${fallbackUrl}/`
  const mdnsUrl = status?.mdns_url || `http://learnlocal.local:${status?.port || 8000}/`
  const connectionUrls = Array.from(new Set([url, mdnsUrl].filter(Boolean)))
  // HTTPS URL for microphone-dependent features (Live Class personal mode, teacher broadcast)
  const httpsUrl = url.replace(/^http:/, 'https:').replace(/:(\d+)\//, ':8443/')
  const portalActive = !!status?.captive_portal_active
  const connectedCount = Number(status?.network_client_count ?? status?.student_count ?? 0)
  const studentLabel = connectedCount === 1 ? 'student' : 'students'
  const qrSize = isMobile ? 'min(244px, 72vw)' : 'min(292px, 38vh)'

  async function copyUrl(value) {
    try {
      await navigator.clipboard?.writeText(value)
      setCopied(value)
      setTimeout(() => setCopied(''), 1800)
    } catch (_) {}
  }

  return (
    <main className="td-connect-page" style={{ padding: isMobile ? '16px' : '24px 22px', placeItems: isMobile ? 'start stretch' : 'center' }}>
      <section className="td-connect-inner">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center', flexWrap: 'wrap' }}>
          <span style={{ width: 42, height: 42, borderRadius: 'var(--radius-frame)', background: 'var(--accent-soft)', color: 'var(--color-primary)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            <WifiHigh size={23} weight="duotone" />
          </span>
          <h1 className="td-connect-title">Get Students Connected to LearnLocal</h1>
        </div>

        {error && (
          <div style={{ width: '100%', border: '1px solid var(--danger)', color: 'var(--danger)', borderRadius: 'var(--radius-frame)', padding: 12, background: 'var(--color-surface)' }}>
            {error}
          </div>
        )}

        <div style={{ width: '100%', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(300px, 360px) minmax(360px, 1fr)', gap: isMobile ? 16 : 28, alignItems: 'center', justifyContent: 'center' }}>

          <div style={{ display: 'grid', gap: 14, justifyItems: 'center', alignContent: 'center', minWidth: 0 }}>
            <div className="td-qr-frame" style={{ width: qrSize, height: qrSize }}>
              {loading ? <Spinner /> : <img src={qrSrc || getNetworkQrUrl(qrVersion)} alt="LearnLocal connection QR code" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />}
            </div>
            <div style={{ fontSize: '0.86rem', color: 'var(--color-text-muted)' }}>Point a phone or tablet camera at this code to join</div>

            <div style={{ width: '100%', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface)', padding: 14, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: portalActive ? 'var(--color-success)' : 'var(--warn-text)', fontWeight: 500, lineHeight: 1.35 }}>
                {portalActive ? <CheckCircle size={20} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} /> : <WarningCircle size={20} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} />}
                <span>
                  {portalActive
                    ? 'Auto-connect is on - LearnLocal opens by itself when students join the WiFi'
                    : 'Auto-connect needs admin rights - restart LearnLocal as administrator to switch it on'}
                </span>
              </div>
              <div style={{ paddingLeft: 30, color: 'var(--color-text-muted)', fontSize: '0.9rem', lineHeight: 1.4 }}>
                {connectedCount} {studentLabel} connected to the LearnLocal network
              </div>
            </div>

            <button type="button" onClick={() => load({ refresh: true })} disabled={refreshing} className="td-cta-btn" style={{ minHeight: 44, justifyContent: 'center', minWidth: 180, opacity: refreshing ? 0.72 : 1 }}>
              {refreshing ? <Spinner size={14} color="var(--text-inverse)" /> : <ArrowClockwise size={15} />}
              {refreshing ? 'Checking...' : 'Check connection again'}
            </button>
          </div>

          <div style={{ width: '100%', display: 'grid', gap: 14, alignContent: 'center', minWidth: 0 }}>
            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 12, color: 'var(--color-text-muted)', fontSize: '0.82rem', fontWeight: 500 }}>
              <span style={{ height: 1, background: 'var(--color-border)' }} />
              <span>or type the address yourself</span>
              <span style={{ height: 1, background: 'var(--color-border)' }} />
            </div>

            <div style={{ width: '100%', display: 'grid', gap: 10 }}>
              {connectionUrls.map((value) => (
                <div key={value} style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1fr) auto', alignItems: 'center', gap: 8, width: '100%' }}>
                  <code className="td-url-code" style={{ fontSize: isMobile ? '1rem' : '1.22rem' }}>
                    {value}
                  </code>
                  <button type="button" onClick={() => copyUrl(value)} className="td-refresh-btn" style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Copy size={15} />
                    {copied === value ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>

            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem', lineHeight: 1.5 }}>
              Start with the numeric address - it keeps students signed in reliably. The learnlocal.local address is a handy alternative, though it may not load on some iPhone, iPad, or hotspot networks.
            </div>

            <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 1.65, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
              <li>Join the same WiFi network as your teacher (or the "LearnLocal" hotspot) on your device</li>
              <li>Scan the QR code above, or enter the address in your browser</li>
              <li>Sign in with your account, or create one if you are new</li>
              <li>Tap "Add to Home Screen" to save the LearnLocal app</li>
            </ol>
          </div>
        </div>
      </section>
    </main>
  )
}
