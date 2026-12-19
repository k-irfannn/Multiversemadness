import { useEffect, useRef, useState } from 'react'
import { createDetector } from './tracking'
import { facePosition, offset, handPosition, handOffset, bloomGesture } from './pose'

export default function Webcam({ gesture, motion, setTracking, tree = false }) {
  const active = useRef(null)
  const [status, setStatus] = useState('')
  const [mode, setMode] = useState(null)
  const [ready, setReady] = useState(false)

  function stop(message = '') {
    const session = active.current
    active.current = null
    gesture.current = null
    if (session) {
      clearTimeout(session.timer)
      if (session.frame != null) session.video.cancelVideoFrameCallback(session.frame)
      session.stream?.getTracks().forEach(track => track.stop())
      session.video.srcObject = null
      session.detector?.close()
    }
    motion.current = [0,0,0]
    setTracking(false)
    setReady(false)
    setMode(null)
    setStatus(message)
  }

  useEffect(() => {
    const reset = () => stop()
    window.addEventListener('pagehide', reset)
    return () => {
      window.removeEventListener('pagehide', reset)
      reset()
    }
  }, [])

  async function start(next) {
    if (active.current) stop()
    const hand = next === 'hand'
    if (!navigator.mediaDevices?.getUserMedia) return stop('Open in Chrome on localhost or HTTPS to use the camera.')
    const video = document.createElement('video')
    video.playsInline = video.muted = true
    const session = { video }
    active.current = session
    const live = () => active.current === session
    setMode(next)
    setStatus('Allow camera access to begin')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio:false, video:{ facingMode:'user', width:{ideal:640}, height:{ideal:480}, frameRate:{ideal:24} }
      })
      if (!live()) return stream.getTracks().forEach(track => track.stop())
      session.stream = stream
      stream.getVideoTracks()[0].onended = () => live() && stop('Camera disconnected')
      video.srcObject = stream
      setStatus('Starting local tracking…')
      await video.play()
      if (!live()) return
      const detector = await createDetector(hand)
      if (!live()) return detector.close()
      session.detector = detector
      let lastSeen = -Infinity, lastTime = -1
      // Process at most one fresh frame per interval, and skip hidden tabs.
      let lastDetection = -Infinity
      function schedule() {
        if (video.requestVideoFrameCallback) session.frame = video.requestVideoFrameCallback(tick)
        else session.timer = setTimeout(tick, 65)
      }
      function tick() {
        if (!live()) return
        try {
          const now = performance.now()
          if (document.hidden || now - lastDetection < 60) return schedule()
          if (video.readyState >= 2 && video.currentTime !== lastTime) {
            lastDetection = now
            lastTime = video.currentTime
            const result = detector.detectForVideo(video, now)
            const hands = hand ? result.landmarks.map(points =>
              handPosition(points, video.videoWidth, video.videoHeight)) : []
            const command = bloomGesture(session, hands, now)
            const box = !hand && result.detections[0]?.boundingBox
            if (hands.length === 2) {
              session.lastPair = lastSeen = now
              session.center = null
              motion.current = [0,0,0]
              setTracking(true)
              setReady(false)
              if (command) gesture.current = command
              if (tree) setStatus('Pinch both hands to shrink · Spread both to regrow')
              else setStatus(command === 'bud' ? 'Bud · Spread both pinches to bloom'
                : command === 'bloom' ? 'Bloom · Pinch both hands to close'
                : 'Two hands · Pinch both for a bud · Spread both to bloom')
            } else if (box || (hands.length === 1 && now - (session.lastPair ?? -Infinity) > 400)) {
              const point = hand ? hands[0] : facePosition(box,video.videoWidth,video.videoHeight)
              session.center ??= point
              motion.current = (hand ? handOffset : offset)(session.center,point)
              lastSeen = now
              setReady(true)
              setTracking(true)
              if (tree && hand) setStatus('Move palm to steer · Pinch to zoom in · Two hands to grow')
              else setStatus(hand ? 'Pinch to zoom in · Spread to zoom out · Show both hands to bloom' : 'Move your head to look around · Lean in to zoom')
            }
          }
          if (now - lastSeen > 750) {
            motion.current = [0,0,0]
            setStatus(hand ? 'Show one palm with thumb and index slightly apart' : 'Face the camera to track')
            setReady(false)
          }
          schedule()
        } catch (error) {
          console.error(error)
          stop('Tracking stopped · Try again')
        }
      }
      tick()
    } catch (error) {
      if (!live()) return
      console.error(error)
      stop(error.name === 'NotAllowedError' ? 'Camera blocked · Allow access in browser settings'
        : error.name === 'NotFoundError' ? 'No webcam found' : 'Camera unavailable · Try Chrome or close other camera apps')
    }
  }

  return <aside>
    <span role="status">{status}</span>
    {ready && <button onClick={() => {active.current.center = null}}>Recenter</button>}
    {['head','hand'].map(kind => (
      <button key={kind} aria-pressed={mode === kind}
        title="Uses your camera locally. No audio or recording."
        onClick={() => mode === kind ? stop() : start(kind)}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {kind === 'head' ? <path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M8 10a4 4 0 1 0 8 0 4 4 0 1 0-8 0M6 19q6-8 12 0"/>
            : <path d="M7 13V5a1.6 1.6 0 0 1 3.2 0v6-8a1.6 1.6 0 0 1 3.2 0v8-6a1.6 1.6 0 0 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v7a7 7 0 0 1-7 7q-4 0-6-3l-4-6q-1-3 2-2L7 13"/>}
        </svg>
        {kind === 'head' ? 'Head tracking' : 'Hand tracking'}
      </button>
    ))}
    {mode && <button onClick={() => stop()}>Camera off</button>}
  </aside>
}
