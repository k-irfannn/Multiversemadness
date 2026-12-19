import { useEffect, useRef, useState } from 'react'
import { createEyeCalibration, createFixation, eyeSignal, targets, calibrationDots } from './gaze'
import './gaze.css'
import eyeTrackerLicense from './EyeTracker-LICENSE.txt?raw'
import { facePosition, offset, handPosition, trackHands, handOffset, bloomGesture } from './pose'

export default function Webcam({ gaze, gesture, motion, setTracking, tree = false }) {
  const active = useRef(null)
  const [status, setStatus] = useState('')
  const [mode, setMode] = useState(null)
  const [ready, setReady] = useState(false)

  const [target, setTarget] = useState(null)

  function recalibrate() {
    const session = active.current
    if (!session?.detector) return
    gaze.current = null
    session.fit = null
    gaze.ready = false
    session.calibrate = createEyeCalibration(innerWidth, innerHeight)
    session.track = createFixation()
    setTarget(0)
    setStatus('Keep your head still and look at each dot')
  }

  function readEyes(session, points, pose, now) {
    const point = eyeSignal(points, session.video.videoWidth, session.video.videoHeight, pose)
    const estimate = point && session.fit?.(point)
    if (!point || (session.fit && !estimate)) {
      gaze.current = null
      if (now - session.lastEyes > 450) {
        session.track = createFixation()
        setStatus('Face the camera with both eyes visible')
      }
      return
    }
    session.lastEyes = now
    if (!session.fit) {
      const result = session.calibrate(point, now)
      if (result.failed) {
        setTarget(null)
        setStatus('Calibration unclear · Select Recalibrate and follow the dots')
        return
      }
      if (!result.fit) {
        setTarget(result.index)
        setStatus(result.index < targets.length
          ? 'Keep still · Look at dot ' + (result.index+1) + ' of ' + targets.length
          : 'Checking accuracy · Look at dot ' + (result.index-targets.length+1) + ' of 4')
        return
      }
      session.fit = result.fit
      session.quality = result.mode + ' · Check error ' + Math.round(result.error) + ' px'
      gaze.ready = true
      session.startFocus = now + 650
      setTarget(null)
    }
    setStatus(session.quality + ' · Hold your gaze on a star for 1.2 seconds')
    if (now < session.startFocus) return
    gaze.current = session.track(estimate, now)
  }

  function stop(message = '') {
    const session = active.current
    active.current = null
    gaze.enabled = gaze.ready = false
    gesture.current = null
    gaze.current = null
    setTarget(null)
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
    const hand = next === 'hand', eyes = next === 'gaze'
    if (!navigator.mediaDevices?.getUserMedia) return stop('Open in Chrome on localhost or HTTPS to use the camera.')
    const video = document.createElement('video')
    video.playsInline = video.muted = true
    const session = { video }
    active.current = session
    gaze.enabled = eyes
    const live = () => active.current === session
    setMode(next)
    setStatus('Allow camera access to begin')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio:false, video:{ facingMode:'user', width:{ideal:eyes?1280:640}, height:{ideal:eyes?720:480}, frameRate:{ideal:eyes||hand?30:24} }
      })
      if (!live()) return stream.getTracks().forEach(track => track.stop())
      session.stream = stream
      stream.getVideoTracks()[0].onended = () => live() && stop('Camera disconnected')
      video.srcObject = stream
      setStatus('Starting local tracking…')
      const [, {createDetector}] = await Promise.all([video.play(), import('./tracking')])
      if (!live()) return
      const detector = await createDetector(next)
      if (!live()) return detector.close()
      session.detector = detector
      if (eyes) {
        session.lastEyes = performance.now()
        recalibrate()
      }
      let lastSeen = -Infinity, lastTime = -1
      // Process at most one fresh frame per interval, and skip hidden tabs.
      let lastDetection = -Infinity, cost = 0
      const minimum = eyes || hand ? 28 : 60
      function schedule() {
        if (video.requestVideoFrameCallback) session.frame = video.requestVideoFrameCallback(tick)
        else session.timer = setTimeout(tick, Math.max(minimum, cost*1.6 - (performance.now()-lastDetection)))
      }
      function tick() {
        if (!live()) return
        try {
          const now = performance.now()
          if (document.hidden || now - lastDetection < Math.max(minimum, cost*1.6)) return schedule()
          if (video.readyState >= 2 && video.currentTime !== lastTime) {
            lastDetection = now
            lastTime = video.currentTime
            const result = detector.detectForVideo(video, now)
            // Smooth inference cost so a single slow frame cannot halve the
            // sampling rate. Always leave time for camera and WebGL updates.
            cost += .22*(Math.min(62,performance.now()-now)-cost)
            if (eyes) {
              readEyes(session, result.faceLandmarks[0], result.facialTransformationMatrixes?.[0]?.data, now)
              schedule()
              return
            }
            const hands = hand ? trackHands(session, result.landmarks.map(points =>
              handPosition(points, video.videoWidth, video.videoHeight)), now) : []
            const command = bloomGesture(session, hands, now)
            const box = !hand && result.detections[0]?.boundingBox
            if (hands.length === 2) {
              lastSeen = now
              session.center = null
              motion.current = [0,0,0]
              setTracking(true)
              setReady(false)
              if (command) gesture.current = command
              if (tree) setStatus('Pinch both hands to shrink · Spread both to regrow')
              else setStatus(command === 'bud' ? 'Bud · Spread both pinches to bloom'
                : command === 'bloom' ? 'Bloom · Pinch both hands to close'
                : 'Two hands · Pinch both for a bud · Spread both to bloom')
            } else if (box || hands.length === 1) {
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
          if (!eyes && now - lastSeen > (hand ? 480 : 750)) {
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

  return <>
  <pre hidden>{eyeTrackerLicense}</pre>
  <aside>
    <span role="status">{status}</span>
    {ready && <button onClick={() => {active.current.center = null}}>Recenter</button>}
    {['head','hand','gaze'].map(kind => (
      <button key={kind} aria-pressed={mode === kind}
        title={kind==='gaze' ? 'Follow ten calibration dots and four accuracy checks, then look at a star to focus. Camera processing stays in this browser.' : 'Uses your camera locally. No audio or recording.'}
        onClick={() => mode === kind ? stop() : start(kind)}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {kind === 'head' ? <path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M8 10a4 4 0 1 0 8 0 4 4 0 1 0-8 0M6 19q6-8 12 0"/>
            : kind === 'gaze' ? <><path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3.4"/></>
            : <path d="M7 13V5a1.6 1.6 0 0 1 3.2 0v6-8a1.6 1.6 0 0 1 3.2 0v8-6a1.6 1.6 0 0 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v7a7 7 0 0 1-7 7q-4 0-6-3l-4-6q-1-3 2-2L7 13"/>}
        </svg>
        {kind === 'head' ? 'Head tracking' : kind === 'hand' ? 'Hand tracking' : 'Gaze focus'}
      </button>
    ))}
    {mode === 'gaze' && active.current?.detector && <button onClick={recalibrate}>Recalibrate</button>}
    {mode && <button onClick={() => stop()}>Camera off</button>}
  </aside>
  {target !== null && <div className="calibration" aria-hidden="true">
    <div key={target} className="eyeTarget" style={{left:calibrationDots[target].x*100+'%',top:calibrationDots[target].y*100+'%'}} />
  </div>}
  </>
}
