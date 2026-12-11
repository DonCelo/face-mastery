import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import App from './App'

type Layout = 'split' | 'pip' | 'teacher' | 'atlas'
export default function Studio() {
  const [layout, setLayout] = useState<Layout>('split')
  const [camera, setCamera] = useState(false)
  const [mic, setMic] = useState(true)
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState('')
  const [draw, setDraw] = useState(false)
  const [ink, setInk] = useState('#e8bb64')
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const capture = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const board = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (recorder.current?.state === 'recording') recorder.current.stop()
      stream.current?.getTracks().forEach(t => t.stop())
      capture.current?.getTracks().forEach(t => t.stop())
    }
  }, [])
  async function toggleCamera() {
    if (stream.current) {
      stream.current.getTracks().forEach(t => t.stop())
      stream.current = null
      if (video.current) video.current.srcObject = null
      setCamera(false)
      return
    }
    try {
      setError('')
      const s = await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1920},height:{ideal:1080}},audio:true})
      if (!alive.current) { s.getTracks().forEach(t=>t.stop()); return }
      stream.current = s
      s.getAudioTracks().forEach(t=>{t.enabled=mic})
      if(video.current) video.current.srcObject=s
      setCamera(true)
    } catch(e) { setError('Camera/microphone: '+String(e)) }
  }
  function toggleMic() {
    stream.current?.getAudioTracks().forEach(t=>{t.enabled=!mic})
    setMic(!mic)
  }
  async function startRecording() {
    if(recording || capture.current) return
    if(!stream.current) {setError('Enable your camera and microphone first.');return}
    let display: MediaStream | null = null
    try {
      setError('')
      display=await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}},audio:false})
      if (display.getVideoTracks()[0]?.getSettings().displaySurface !== 'browser') { throw new Error('Select the studio browser tab only.'); }
      capture.current=display
      const combined=new MediaStream([...display.getVideoTracks(),...stream.current.getAudioTracks()])
      const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))
      const rec=new MediaRecorder(combined,mime?{mimeType:mime}:undefined)
      recorder.current=rec
      const chunks: Blob[]=[]
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      rec.onstop=()=>{
        display?.getTracks().forEach(t=>t.stop())
        capture.current=null
        recorder.current=null
        if(alive.current)setRecording(false)
        if(!chunks.length)return
        const blob=new Blob(chunks,{type:rec.mimeType})
        const url=URL.createObjectURL(blob)
        const a=document.createElement('a')
        a.href=url
        a.download='mastery-face-'+new Date().toISOString().replace(/[:.]/g,'-')+(rec.mimeType.includes('mp4')?'.mp4':'.webm')
        a.click()
        setTimeout(()=>URL.revokeObjectURL(url),30000)
      }
      rec.onerror=()=>{setError('Recording error.');if(rec.state!=='inactive')rec.stop()}
      display.getVideoTracks()[0]?.addEventListener('ended',()=>{if(rec.state!=='inactive')rec.stop()})
      rec.start(1000)
      setRecording(true)
    } catch(e) {
      display?.getTracks().forEach(t=>t.stop())
      capture.current=null
      recorder.current=null
      setError('Recording: '+String(e))
    }
  }
  function point(e:ReactPointerEvent<HTMLCanvasElement>) {
    const c=e.currentTarget, r=c.getBoundingClientRect()
    return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height] as const
  }
  const btn='rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-40'
  return <main className="flex h-full min-h-0 flex-col bg-[#0b1422] text-slate-100">
    <header className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
      <div className="mr-auto"><h1 className="font-semibold tracking-widest text-[#d7b77c]">MASTERY FACE</h1><p className="text-xs text-slate-400">Virtual Teaching Studio · Round-Block SMAS-Pexia</p></div>
      <a className={btn} href={new URL("./", document.baseURI).href}>Atlas home</a>
      <button className={btn} disabled={recording} onClick={toggleCamera}>{camera?'Camera off':'Camera on'}</button>
      <button className={btn} onClick={toggleMic}>{mic?'Mute mic':'Unmute mic'}</button>
      <select aria-label="Presentation layout" className={btn+' bg-[#142338]'} value={layout} onChange={e=>setLayout(e.target.value as Layout)}>
        <option value="split">Professor + Anatomy</option><option value="pip">Anatomy + PiP</option><option value="teacher">Professor only</option><option value="atlas">Anatomy only</option>
      </select>
      <button className={btn+' bg-red-900'} onClick={()=>recording?recorder.current?.stop():void startRecording()}>{recording?'■ Stop & save':'● Record'}</button>
    </header>
    {error&&<p role="alert" className="bg-red-950 p-2 text-sm">{error}</p>}
    <section className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className={layout==='teacher'?'hidden':'relative min-w-0 flex-1 overflow-hidden'} style={{isolation:'isolate',transform:'translateZ(0)'}}>
        <App />
        <canvas ref={board} width={1920} height={1080} aria-label="Drawing overlay" className={'absolute inset-0 z-40 h-full w-full '+(draw?'touch-none cursor-crosshair':'pointer-events-none')}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drawing.current=true;const ctx=e.currentTarget.getContext('2d');if(ctx){ctx.beginPath();ctx.moveTo(...point(e));ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.lineCap='round'}}}
          onPointerMove={e=>{if(!drawing.current)return;const ctx=e.currentTarget.getContext('2d');if(ctx){ctx.lineTo(...point(e));ctx.stroke()}}}
          onPointerUp={()=>{drawing.current=false}} onPointerCancel={()=>{drawing.current=false}} />
      </div>
      <aside className={'flex flex-col justify-center overflow-hidden bg-[#142338] '+(layout==='atlas'?'hidden':layout==='teacher'?'w-full':layout==='pip'?'absolute right-4 bottom-24 z-50 w-1/4 rounded-xl border border-white/20':'w-[28%] border-l border-white/10')}>
        <video ref={video} autoPlay muted playsInline className={'max-h-full w-full object-contain '+(!camera?'hidden':'')}/>
        {!camera&&<div className="p-6 text-center text-slate-400">Enable camera to appear here</div>}
        <p className="p-3 text-center text-sm text-[#d7b77c]">Prof. Dr. Marcelo Assis</p>
      </aside>
    </section>
    <footer className="flex flex-wrap items-center gap-2 border-t border-white/10 p-2">
      <button className={btn} onClick={()=>setDraw(!draw)}>{draw?'Return to anatomy':'Draw'}</button>
      <input type="color" aria-label="Drawing color" value={ink} onChange={e=>setInk(e.target.value)}/>
      <button className={btn} onClick={()=>board.current?.getContext('2d')?.clearRect(0,0,1920,1080)}>Clear drawings</button>
      <button className={btn} onClick={()=>window.open(new URL('?teleprompter=1', window.location.href).href,'mastery-notes','popup,width=650,height=450')}>Private teleprompter window</button>
      <span className="text-xs text-slate-400">Record: select this browser tab, not the entire screen. Educational prototype.</span>
    </footer>
  </main>
}
export function Teleprompter() {
  const [text,setText]=useState('')
  const [size,setSize]=useState(32)
  return <main className="flex h-full flex-col gap-3 bg-[#0b1422] p-4"><h1 className="text-[#d7b77c]">Private teleprompter · do not share this window</h1><label>Font size <input type="range" min="20" max="72" value={size} onChange={e=>setSize(Number(e.target.value))}/></label><textarea className="flex-1 resize-none rounded border border-white/20 p-4" style={{fontSize:size}} value={text} onChange={e=>setText(e.target.value)} placeholder="Paste your lesson script here…"/></main>
}
