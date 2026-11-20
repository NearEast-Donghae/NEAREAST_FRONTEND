import Image from "next/image"
import { ArrowRight, UserRound } from "lucide-react"
import { photos } from "@/lib/neareast-data"
import styles from "./cinematic-landing.module.css"

const landscape = photos.find((photo) => photo.id === "2907618")!

export function CinematicLanding({ onStart, onAccount }: { onStart: () => void; onAccount: () => void }) {
  return <main className={styles.landing}>
    <Image className={styles.photo} src={landscape.image!} alt="눈 덮인 동해 바닷가를 지나는 열차" fill sizes="100vw" preload />
    <header className={styles.masthead}>
      <span className={styles.mark} aria-hidden="true">N</span><span>동해 여행 기록</span>
      <span className={styles.edition} lang="en">FIELD JOURNAL &nbsp; / &nbsp; 01</span>
      <button type="button" className={styles.account} onClick={onAccount} aria-haspopup="dialog"><UserRound size={14} aria-hidden="true" /> 로그인 / 회원가입</button>
    </header>
    <div className={styles.copy}><h1>NEAREAST</h1><p>철도와 풍경 사이, 동해.</p></div>
    <button type="button" className={styles.start} onClick={onStart}>여행 시작하기 <ArrowRight size={18} strokeWidth={1.4} aria-hidden="true" /></button>
    <footer className={styles.credit}><span>설국열차 · {landscape.photographer} / {landscape.provider}</span><span lang="en">DONGHAE, KOREA</span></footer>
  </main>
}
