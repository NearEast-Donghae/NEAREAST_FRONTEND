import Image from "next/image"
import { ArrowRight } from "lucide-react"
import { photos } from "@/lib/neareast-data"
import { AccountButton } from "./account-button"
import styles from "./cinematic-landing.module.css"

const landscape = photos.find((photo) => photo.id === "2907618")!

type CinematicLandingProps = {
  userNickname: string | null
  // 로그인 여부를 확인하기 전에는 가입 버튼을 숨겨, 로그인한 사람에게 잠깐 보였다 사라지지 않게 한다
  canSignupStart: boolean
  onStart: () => void
  onSignupStart: () => void
  onAccount: () => void
  onLogout: () => void
  onOpenMyPage: () => void
}

export function CinematicLanding({ userNickname, canSignupStart, onStart, onSignupStart, onAccount, onLogout, onOpenMyPage }: CinematicLandingProps) {
  return <main className={styles.landing}>
    <Image className={styles.photo} src={landscape.image!} alt="눈 덮인 동해 바닷가를 지나는 열차" fill sizes="100vw" preload />
    <header className={styles.masthead}>
      <span className={styles.mark} aria-hidden="true">N</span><span>동해 여행 기록</span>
      <span className={styles.edition} lang="en">FIELD JOURNAL &nbsp; / &nbsp; 01</span>
      <AccountButton className={styles.account} userNickname={userNickname} onLogin={onAccount} onLogout={onLogout} onOpenMyPage={onOpenMyPage} />
    </header>
    <div className={styles.copy}><h1>NEAREAST</h1><p>철도와 풍경 사이, 동해.</p></div>
    <div className={styles.startActions}>
      <button type="button" className={styles.start} onClick={onStart}>
        사진 지도 둘러보기 <ArrowRight size={18} strokeWidth={1.4} aria-hidden="true" />
      </button>
      {canSignupStart && (
        <button type="button" className={`${styles.start} ${styles.signupStart}`} onClick={onSignupStart} aria-haspopup="dialog">
          가입하고 시작하기 <ArrowRight size={18} strokeWidth={1.4} aria-hidden="true" />
        </button>
      )}
    </div>
    <footer className={styles.credit}><span>설국열차 · {landscape.photographer} / {landscape.provider}</span><span lang="en">DONGHAE, KOREA</span></footer>
  </main>
}
