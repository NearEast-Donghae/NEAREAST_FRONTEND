import type { AuthUser } from "@/lib/api/auth-api";
import { NearieChat } from "./nearie-chat";
import styles from "./nearie.module.css";

type PlannerViewProps = {
  currentUser: AuthUser | null;
  onRequestLogin: () => void;
  onOpenSaved: () => void;
};

export function PlannerView({ currentUser, onRequestLogin, onOpenSaved }: PlannerViewProps) {
  return (
    <main className={`page-shell ${styles.layout}`}>
      <NearieChat currentUser={currentUser} onRequestLogin={onRequestLogin} onOpenSaved={onOpenSaved} />
    </main>
  );
}
