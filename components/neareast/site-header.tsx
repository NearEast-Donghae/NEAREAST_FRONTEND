"use client"

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import Image from "next/image"
import { Bookmark, Compass, MapPin, MessageCircle } from "lucide-react"
import type { SectionId } from "@/lib/neareast-data"
import { AccountButton } from "./account-button"

const navigation: { id: SectionId; label: string; icon: typeof Compass }[] = [
  { id: "explore", label: "사진 탐색", icon: Compass },
  { id: "map", label: "지도", icon: MapPin },
  { id: "planner", label: "Neary", icon: MessageCircle },
  { id: "saved", label: "보관함", icon: Bookmark },
]

type SiteHeaderProps = {
  active: SectionId
  selectedCount: number
  userNickname: string | null
  onNavigate: (section: SectionId) => void
  onAccount: () => void
  onLogout: () => void
  onOpenMyPage: () => void
}

type IndicatorPosition = { left: number; width: number } | null

/** 지금 탭 아래 밑줄의 위치 — 탭을 바꾸면 밑줄이 그 자리로 미끄러져 간다 */
function useActiveTabIndicator(active: SectionId) {
  const navRef = useRef<HTMLElement>(null)
  const [position, setPosition] = useState<IndicatorPosition>(null)
  // 처음 나타날 때는 왼쪽 끝에서 날아오지 않도록, 자리를 잡은 뒤부터 움직임을 켠다
  const [canAnimate, setCanAnimate] = useState(false)

  useLayoutEffect(() => {
    const measure = () => {
      const activeTab = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')
      setPosition(activeTab ? { left: activeTab.offsetLeft, width: activeTab.offsetWidth } : null)
    }

    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [active])

  useEffect(() => {
    if (position === null || canAnimate) return
    const frame = requestAnimationFrame(() => setCanAnimate(true))
    return () => cancelAnimationFrame(frame)
  }, [position, canAnimate])

  const indicatorStyle: CSSProperties = position === null
    ? { opacity: 0 }
    : { width: position.width, transform: `translateX(${position.left}px)` }

  return { navRef, indicatorStyle, canAnimate }
}

export function SiteHeader({ active, selectedCount, userNickname, onNavigate, onAccount, onLogout, onOpenMyPage }: SiteHeaderProps) {
  const { navRef, indicatorStyle, canAnimate } = useActiveTabIndicator(active)

  return (
    <>
      <header className="site-header">
        <button className="brand-lockup" onClick={() => onNavigate("explore")} aria-label="NEAREAST 홈">
          {/* logo/NEAREAST_logo.png를 어두운 헤더용으로 밝게 바꾸고 여백을 잘라낸 파일 (배경 투명) */}
          <Image className="brand-logo" src="/brand/neareast-logo-header.png" alt="" width={506} height={72} priority />
        </button>
        {/* 로고와 메뉴 사이를 벌리는 빈 칸. 머리글 격자의 가운데 열을 차지한다 */}
        <span aria-hidden="true" />
        <nav ref={navRef} className="desktop-nav" aria-label="주요 메뉴">
          {navigation.map(({ id, label }) => (
            <button key={id} className={`nav-link ${active === id ? "is-active" : ""}`} onClick={() => onNavigate(id)} aria-current={active === id ? "page" : undefined}>
              {label}{id === "planner" && selectedCount > 0 ? <span className="nav-count">{selectedCount}</span> : null}
            </button>
          ))}
          <span className={`nav-indicator ${canAnimate ? "is-animated" : ""}`} style={indicatorStyle} aria-hidden="true" />
        </nav>
        <AccountButton className="account-shortcut" userNickname={userNickname} onLogin={onAccount} onLogout={onLogout} onOpenMyPage={onOpenMyPage} />
      </header>
      <nav className="mobile-nav" aria-label="모바일 주요 메뉴">
        {navigation.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`mobile-nav-link ${active === id ? "is-active" : ""}`} onClick={() => onNavigate(id)} aria-current={active === id ? "page" : undefined}>
            <span className="mobile-icon-wrap"><Icon aria-hidden="true" />{id === "planner" && selectedCount > 0 ? <span className="mobile-count">{selectedCount}</span> : null}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </>
  )
}
