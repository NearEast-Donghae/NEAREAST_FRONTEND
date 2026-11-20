"use client"

import { Bookmark, Compass, MapPin, MessageCircle, UserRound } from "lucide-react"
import type { SectionId } from "@/lib/neareast-data"

const navigation: { id: SectionId; label: string; icon: typeof Compass }[] = [
  { id: "explore", label: "사진 탐색", icon: Compass },
  { id: "map", label: "지도", icon: MapPin },
  { id: "planner", label: "Neary", icon: MessageCircle },
  { id: "saved", label: "보관함", icon: Bookmark },
]

type SiteHeaderProps = {
  nickname?: string
  active: SectionId
  selectedCount: number
  onNavigate: (section: SectionId) => void
  onAccount: () => void
}

export function SiteHeader({ active, selectedCount, onNavigate, onAccount, nickname }: SiteHeaderProps) {
  return (
    <>
      <header className="site-header">
        <button className="brand-lockup" onClick={() => onNavigate("explore")} aria-label="NEAREAST 홈">
          <span className="brand-mark" aria-hidden="true">N</span>
          <span className="brand-word">NEAR<span>EAST</span></span>
        </button>
        <p className="header-note">사진에서 시작하는 동해 여행</p>
        <nav className="desktop-nav" aria-label="주요 메뉴">
          {navigation.map(({ id, label }) => (
            <button key={id} className={`nav-link ${active === id ? "is-active" : ""}`} onClick={() => onNavigate(id)} aria-current={active === id ? "page" : undefined}>
              {label}{id === "planner" && selectedCount > 0 ? <span className="nav-count">{selectedCount}</span> : null}
            </button>
          ))}
        </nav>
        <button className="account-shortcut" onClick={onAccount} aria-haspopup="dialog">
          <UserRound aria-hidden="true" /> <span>{nickname ?? "로그인 / 회원가입"}</span>
        </button>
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
