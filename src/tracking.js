import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js'
import gazeModel from './face_landmarker.task?url'
import handModel from "./hand.task?url"
import { FaceDetector, HandLandmarker, FaceLandmarker } from '@mediapipe/tasks-vision'
import loader from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?raw'
import wasm from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import model from './blaze.tflite?url'

// A blob URL lets MediaPipe load its script even when opened from disk.
export async function createDetector(mode) {
  const hand = mode === 'hand', gaze = mode === 'gaze'
  const url = URL.createObjectURL(new Blob([loader], {type:'text/javascript'}))
  let engine = wasm
  try {
    if (wasm.startsWith('data:application/gzip;')) {
      const compressed = await fetch(wasm)
      const binary = typeof DecompressionStream === 'function' && compressed.body
        ? await new Response(compressed.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        : gunzipSync(new Uint8Array(await compressed.arrayBuffer()))
      engine = URL.createObjectURL(new Blob([binary], {type:'application/wasm'}))
    }
    const response = await fetch(gaze ? gazeModel : hand ? handModel : model)
    if (!response.ok) throw new Error('Could not load the tracking model')
    const bytes = await response.arrayBuffer()
    const Detector = gaze ? FaceLandmarker : hand ? HandLandmarker : FaceDetector
    return await Detector.createFromOptions({
      wasmLoaderPath: url, wasmBinaryPath: engine
    }, {
      baseOptions: {modelAssetBuffer: new Uint8Array(bytes)},
      runningMode: 'VIDEO',
      ...(gaze ? {numFaces: 1, outputFacialTransformationMatrixes: true, minFaceDetectionConfidence: 0.6} : hand ? {numHands: 2, minHandDetectionConfidence: 0.7, minTrackingConfidence: 0.5, minHandPresenceConfidence: 0.6} : {minDetectionConfidence: 0.6})
    })
  } finally {
    URL.revokeObjectURL(url)
    if (engine !== wasm) URL.revokeObjectURL(engine)
  }
}
