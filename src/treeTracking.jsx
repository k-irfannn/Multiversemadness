import {createRoot} from 'react-dom/client'
import Webcam from './Webcam'

const motion = {current: [0,0,0]}
const gesture = {current: null}
window.treeInput = {motion, gesture}
createRoot(document.querySelector('#tracking')).render(
  <Webcam motion={motion} gesture={gesture} setTracking={() => {}} tree />
)
