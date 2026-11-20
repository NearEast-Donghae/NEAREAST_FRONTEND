import { NearieChat } from "./nearie-chat";
import type { TripPlan } from "@/lib/neareast-trip";
import s from "./nearie.module.css";

type Props = {
  trip: TripPlan;
  setTrip: (trip: TripPlan) => void;
  onSave: () => void;
  saved: boolean;
  preferred: string[];
};

export function PlannerView({ trip, setTrip, onSave, saved, preferred }: Props) {
  return (
    <main className={`page-shell ${s.layout}`}>
      <NearieChat trip={trip} apply={setTrip} preferred={preferred} onSave={onSave} saved={saved} />
    </main>
  );
}
