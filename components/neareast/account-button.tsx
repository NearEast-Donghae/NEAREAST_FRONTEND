"use client";

import { useEffect, useRef, useState } from "react";
import { LogOut, Settings, UserRound } from "lucide-react";
import styles from "./account-button.module.css";

type AccountButtonProps = {
  className: string;
  userNickname: string | null;
  onLogin: () => void;
  onLogout: () => void;
  onOpenMyPage: () => void;
};

export function AccountButton({ className, userNickname, onLogin, onLogout, onOpenMyPage }: AccountButtonProps) {
  if (userNickname === null) {
    return (
      <button type="button" className={className} onClick={onLogin} aria-haspopup="dialog">
        <UserRound size={14} aria-hidden="true" /> 로그인
      </button>
    );
  }

  return (
    <ProfileMenu className={className} userNickname={userNickname} onLogout={onLogout} onOpenMyPage={onOpenMyPage} />
  );
}

type ProfileMenuProps = {
  className: string;
  userNickname: string;
  onLogout: () => void;
  onOpenMyPage: () => void;
};

function ProfileMenu({ className, userNickname, onLogout, onOpenMyPage }: ProfileMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    if (!isMenuOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      const isInsideMenu = menuRef.current?.contains(event.target as Node) ?? false;
      if (!isInsideMenu) setIsMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMenuOpen]);

  const closeMenuAndRun = (menuAction: () => void) => {
    setIsMenuOpen(false);
    menuAction();
  };

  return (
    <div ref={menuRef} className={styles.profile}>
      <button
        type="button"
        className={className}
        aria-label={`${userNickname} 님 프로필 메뉴`}
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
      >
        <span className={styles.avatar} aria-hidden="true">{userNickname.charAt(0)}</span>
        <span className={styles.nickname}>{userNickname}</span>
      </button>

      {isMenuOpen && (
        <div className={styles.menu} role="menu">
          <p className={styles.menuNickname}>{userNickname} 님</p>
          <button type="button" role="menuitem" className={styles.menuItem} onClick={() => closeMenuAndRun(onOpenMyPage)}>
            <Settings size={14} aria-hidden="true" /> 마이페이지
          </button>
          <button type="button" role="menuitem" className={styles.menuItem} onClick={() => closeMenuAndRun(onLogout)}>
            <LogOut size={14} aria-hidden="true" /> 로그아웃
          </button>
        </div>
      )}
    </div>
  );
}
