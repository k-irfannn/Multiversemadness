import {createRoot} from 'react-dom/client'
import Webcam from './Webcam'

const motion = {current: [0,0,0]}
const gesture = {current: null}
const gaze = {current:null}
window.treeInput = {motion, gesture, gaze}
createRoot(document.querySelector('#tracking')).render(
  <Webcam gaze={gaze} motion={motion} gesture={gesture} setTracking={() => {}} tree />
)
