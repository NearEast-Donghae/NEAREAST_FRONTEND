import { ArrowRight, Lock } from "lucide-react";
import styles from "./login-required-view.module.css";

type LoginRequiredViewProps = {
  title: string;
  description: string;
  onLogin: () => void;
  onSignup: () => void;
};

/** 로그인한 사람만 쓸 수 있는 탭에서, 로그인 전에 대신 보여 주는 안내 화면 */
export function LoginRequiredView({ title, description, onLogin, onSignup }: LoginRequiredViewProps) {
  return (
    <main className={`page-shell ${styles.page}`}>
      <section className={styles.card} aria-labelledby="login-required-title">
        <span className={styles.icon} aria-hidden="true"><Lock size={20} /></span>
        <span className="eyebrow">NEAREAST / 회원 전용</span>
        <h1 id="login-required-title">{title}</h1>
        <p>{description}</p>
        <div className={styles.actions}>
          <button type="button" className="button-primary" onClick={onLogin} aria-haspopup="dialog">
            로그인 <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className="button-quiet" onClick={onSignup} aria-haspopup="dialog">
            가입하고 시작하기
          </button>
        </div>
      </section>
    </main>
  );
}
