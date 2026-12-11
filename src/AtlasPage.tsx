import { Link } from 'react-router'
import App from './App'

/** "/" : the original atlas, unchanged, with an entry point to the studio */
export default function AtlasPage() {
  return (
    <>
      <App />
      <Link to="/studio/dashboard" className="fixed right-4 bottom-7 z-40 rounded-lg border border-[#D7B77C]/40 bg-[#0B1422] px-3 py-2 text-xs text-[#D7B77C] hover:bg-[#142338]">Mastery Face Studio</Link>
    </>
  )
}
