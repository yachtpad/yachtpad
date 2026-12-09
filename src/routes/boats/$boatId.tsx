import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FileView } from "@/components/file-view";
import { PayScreen } from "@/components/pay-screen";
import { RequireAccount } from "@/components/require-account";
import { Screen } from "@/components/ui";
import { Wizard } from "@/components/wizard";
import { useBoatsReady, useBroker } from "@/lib/store";

export const Route = createFileRoute("/boats/$boatId")({
  validateSearch: (search: Record<string, unknown>) => ({
    view: search.view === "file" ? ("file" as const) : ("walk" as const),
  }),
  component: BoatPage,
});

function BoatPage() {
  return (
    <RequireAccount>
      <BoatScreen />
    </RequireAccount>
  );
}

function BoatScreen() {
  const { boatId } = Route.useParams();
  const { view } = Route.useSearch();
  const navigate = useNavigate();
  const ready = useBoatsReady();
  const access = useBroker((state) => state.access);
  const own = useBroker((state) => state.boats.find((item) => item.id === boatId));
  const deskBoat = useBroker((state) => state.desk.flatMap((seat) => seat.boats).find((item) => item.id === boatId));
  const boat = own ?? deskBoat;
  const update = useBroker((state) => state.update);
  const remove = useBroker((state) => state.remove);

  function setView(next: "walk" | "file") {
    void navigate({ to: "/boats/$boatId", params: { boatId }, search: { view: next } });
  }

  if (!ready) {
    return (
      <Screen>
        <p className="text-lg text-muted">Opening this boat…</p>
      </Screen>
    );
  }

  if (access.blocked) return <PayScreen access={access} />;

  if (!boat) {
    return (
      <Screen>
        <h1 className="font-display text-4xl">This boat is not on this account.</h1>
        <p className="mt-3 text-lg text-muted">If you saved a file, bring it in from the boat list.</p>
        <Link to="/" className="mt-6 inline-flex min-h-12 items-center font-semibold text-tide">
          All boats
        </Link>
      </Screen>
    );
  }

  if (view === "file") {
    return (
      <Screen wide>
        <div className="no-print mb-4">
          <Link to="/" className="text-base font-semibold text-tide">
            All boats
          </Link>
        </div>
        <FileView
          boat={boat}
          onSteps={() => setView("walk")}
          onJump={(stepId) => {
            update(boat.id, (current) => ({ ...current, cursor: stepId }));
            setView("walk");
          }}
          onDelete={() => {
            remove(boat.id);
            void navigate({ to: "/" });
          }}
        />
      </Screen>
    );
  }

  return <Wizard boat={boat} onFile={() => setView("file")} />;
}
